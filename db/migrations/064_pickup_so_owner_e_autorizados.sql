-- 064: pickup/transfer só pro OWNER e pra quem foi autorizado (28/dez).
--
-- Antes (055): "equipe sempre pode" — qualquer admin/operador registrava
-- pedido de pega nas pousadas. Regra nova ditada pelo dono: só o admin
-- (owner) e vendedores/operadores AUTORIZADOS (sellers.can_request_pickup)
-- podem registrar; operador não autorizado fica de fora igual a vendedor
-- comum (o checkbox nem aparece no form — a trava aqui é a de servidor).
--
-- Única mudança em relação à definição anterior: o IF do pickup.
-- O resto do corpo é idêntico ao que estava em produção (base 055 + 058).

create or replace function public.seller_create_booking(
  p_schedule_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text default null::text,
  p_passengers jsonb default '[]'::jsonb,
  p_amount_paid_cents integer default 0,
  p_manual_payment_method text default 'pix'::text,
  p_needs_pickup boolean default false,
  p_pickup_address text default null::text,
  p_pickup_room text default null::text,
  p_notes text default null::text,
  p_charge_mode text default 'manual'::text
)
returns table(booking_id uuid, booking_code text, total_cents integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_auth_uid uuid := auth.uid();
  v_is_staff boolean;
  v_seller_id uuid;
  v_seller sellers%rowtype;
  v_schedule tour_schedules%rowtype;
  v_tour tours%rowtype;
  v_customer_id uuid;
  v_booking_id uuid;
  v_booking_code text;
  v_passenger_count int;
  v_child_count int;
  v_free_count int;
  v_full_count int;
  v_pending_names int;
  v_unit_price int;
  v_total int;
  v_email text;
  v_is_pix boolean;
  v_neto_owed int;
  v_earns int;
  v_cash_in_hand int;
begin
  v_is_staff := is_admin(v_auth_uid);
  v_seller_id := seller_id_for(v_auth_uid);
  if v_seller_id is null then
    raise exception 'not a seller';
  end if;
  select * into v_seller from sellers where id = v_seller_id;

  if p_charge_mode is null or p_charge_mode not in ('manual', 'pix') then
    raise exception 'invalid charge mode';
  end if;
  v_is_pix := p_charge_mode = 'pix';

  if p_customer_name is null or p_customer_name = '' or length(p_customer_name) > 200 then
    raise exception 'customer_name is required (max 200 chars)';
  end if;
  if p_customer_phone is null or p_customer_phone = '' or length(p_customer_phone) > 32 then
    raise exception 'customer_phone is required (max 32 chars)';
  end if;
  if p_customer_email is not null and (length(p_customer_email) > 254 or position('@' in p_customer_email) = 0) then
    raise exception 'invalid customer_email';
  end if;
  if p_notes is not null and length(p_notes) > 1000 then
    raise exception 'notes too long (max 1000 chars)';
  end if;
  if p_manual_payment_method is null
     or p_manual_payment_method not in ('pix', 'cash', 'credit_card', 'debit_card') then
    raise exception 'invalid payment method';
  end if;
  if p_amount_paid_cents is null or p_amount_paid_cents < 0 then
    raise exception 'invalid amount_paid_cents';
  end if;

  -- Regra 21/dez: vendedor normal é OBRIGADO a receber uma parte em mãos
  -- (sinal) em TODA venda — ele não pode deixar tudo "a pagar na loja" nem
  -- mandar o total pro PIX sem segurar a parte dele. Equipe (admins) pode.
  if not v_is_staff and p_amount_paid_cents = 0 then
    raise exception 'deposit required';
  end if;

  -- Pega nas pousadas (regra 28/dez): SÓ o owner e quem foi autorizado
  -- (sellers.can_request_pickup) — operador NÃO autorizado também fica fora.
  if p_needs_pickup
     and not coalesce(v_seller.can_request_pickup, false)
     and not exists (
       select 1 from admins a where a.user_id = v_auth_uid and a.role = 'owner'
     ) then
    raise exception 'pickup not allowed';
  end if;

  if p_needs_pickup and (p_pickup_address is null or p_pickup_address = '') then
    raise exception 'pickup_address required when needs_pickup';
  end if;

  v_passenger_count := jsonb_array_length(p_passengers);
  if v_passenger_count <= 0 then
    raise exception 'at least one passenger required';
  end if;
  if v_passenger_count > 200 then
    raise exception 'too many passengers (max 200)';
  end if;

  -- Free (até 5 anos) não paga e não entra no neto; meia (6-10 anos) paga
  -- metade. is_free tem precedência sobre is_child.
  select
    coalesce(sum(case when coalesce((p->>'is_free')::boolean, false) then 1 else 0 end), 0),
    coalesce(sum(case when not coalesce((p->>'is_free')::boolean, false)
                       and coalesce((p->>'is_child')::boolean, false) then 1 else 0 end), 0),
    coalesce(sum(case when nullif(p->>'full_name', '') is null then 1 else 0 end), 0)
  into v_free_count, v_child_count, v_pending_names
  from jsonb_array_elements(p_passengers) as p;
  v_full_count := v_passenger_count - v_child_count - v_free_count;

  if v_full_count + v_child_count = 0 then
    raise exception 'at least one paying passenger required';
  end if;

  -- Mesmo lock do create_booking_pending: FOR UPDATE serializa contra o
  -- checkout público e evita oversell.
  select * into v_schedule from tour_schedules where id = p_schedule_id for update;
  if not found then
    raise exception 'schedule not found';
  end if;
  if v_schedule.status = 'cancelled' then
    raise exception 'schedule is cancelled';
  end if;
  if v_schedule.status = 'sold_out' then
    raise exception 'schedule is sold_out';
  end if;

  select * into v_tour from tours where id = v_schedule.tour_id;

  if v_tour.tour_type not in ('scheduled', 'private') then
    raise exception 'unsupported tour type';
  end if;
  if v_passenger_count > v_schedule.capacity then
    raise exception 'too many passengers (max %)', v_schedule.capacity;
  end if;
  if v_tour.tour_type = 'scheduled' and
     v_schedule.seats_taken + v_passenger_count > v_schedule.capacity then
    raise exception 'not enough seats available (% requested, % available)',
      v_passenger_count, v_schedule.capacity - v_schedule.seats_taken;
  end if;

  v_unit_price := coalesce(v_schedule.price_cents, v_tour.base_price_cents);
  if v_unit_price is null then
    raise exception 'tour has no price configured';
  end if;
  if v_tour.tour_type = 'private' then
    -- Private: preço de slot fixo, ignora composição inteira/meia.
    v_total := v_unit_price;
  else
    v_total := v_unit_price * v_full_count + (v_unit_price / 2) * v_child_count;
  end if;

  if p_amount_paid_cents > v_total then
    raise exception 'amount_paid exceeds booking total';
  end if;

  -- Teto da parte em mãos = comissão do vendedor (salvo can_owe, que deixa o
  -- excedente virar dívida no 1º check-in). Vale pros modos PIX (todo mundo)
  -- e também pro modo manual quando quem lança é vendedor normal; equipe no
  -- modo manual segue sem teto (fórmula clássica).
  if p_amount_paid_cents > 0 and (v_is_pix or not v_is_staff) then
    v_neto_owed := v_seller.neto_value_cents * v_full_count
                 + (v_seller.neto_value_cents / 2) * v_child_count;
    v_earns := greatest(0, v_total - v_neto_owed);
    if p_amount_paid_cents > v_earns and not coalesce(v_seller.can_owe, false) then
      raise exception 'cash exceeds commission';
    end if;
  end if;
  if v_is_pix and p_amount_paid_cents >= v_total then
    raise exception 'nothing left to charge online';
  end if;

  -- Parte que o VENDEDOR segura (base do acerto no check-in). NULL só na
  -- venda manual da equipe, que mantém a fórmula clássica min(sinal, earns).
  v_cash_in_hand := case
    when v_is_pix then p_amount_paid_cents
    when not v_is_staff then p_amount_paid_cents
    else null
  end;

  -- Cliente pode não ter email (venda no píer). Placeholder em .invalid
  -- (RFC 2606) — inentregável por definição; fluxos de email pulam esse
  -- domínio.
  if p_customer_email is not null and p_customer_email <> '' then
    v_email := lower(p_customer_email);
    insert into customers (email, full_name, phone, is_guest)
      values (v_email, p_customer_name, p_customer_phone, true)
      on conflict (email) do update
        set full_name = coalesce(excluded.full_name, customers.full_name),
            phone = coalesce(excluded.phone, customers.phone),
            updated_at = now()
      returning id into v_customer_id;
  else
    v_email := 'sem-email+' || replace(gen_random_uuid()::text, '-', '') || '@no-email.invalid';
    insert into customers (email, full_name, phone, is_guest)
      values (v_email, p_customer_name, p_customer_phone, true)
      returning id into v_customer_id;
  end if;

  insert into bookings (
    customer_id, tour_id, tour_schedule_id,
    passenger_count, total_cents, status, notes, expires_at,
    seller_id, amount_paid_cents, manual_payment_method,
    cash_in_hand_cents,
    needs_pickup, pickup_address, pickup_room
  ) values (
    v_customer_id, v_tour.id, v_schedule.id,
    v_passenger_count, v_total,
    case when v_is_pix then 'pending_payment'::booking_status else 'confirmed'::booking_status end,
    p_notes,
    case
      when not v_is_pix then null
      -- Passeio HOJE (fuso de Búzios): segura a vaga só 30 min; senão, 1h.
      when (v_schedule.departure_at at time zone 'America/Sao_Paulo')::date
           = (now() at time zone 'America/Sao_Paulo')::date
        then now() + interval '30 minutes'
      else now() + interval '1 hour'
    end,
    v_seller_id,
    p_amount_paid_cents,
    case when v_is_pix and p_amount_paid_cents = 0 then null else p_manual_payment_method end,
    v_cash_in_hand,
    p_needs_pickup, nullif(p_pickup_address, ''), nullif(p_pickup_room, '')
  ) returning id, bookings.booking_code into v_booking_id, v_booking_code;

  -- Nome vazio = voucher por quantidade: nasce como PLACEHOLDER e o cliente
  -- completa pelo link do ticket. O check-in bloqueia enquanto houver
  -- placeholder (admin_check_in_booking v2).
  insert into booking_passengers (booking_id, full_name, document, birth_date, is_child, is_free, is_placeholder)
  select
    v_booking_id,
    coalesce(nullif(p->>'full_name', ''), 'A informar'),
    nullif(p->>'document', ''),
    nullif(p->>'birth_date', '')::date,
    not coalesce((p->>'is_free')::boolean, false) and coalesce((p->>'is_child')::boolean, false),
    coalesce((p->>'is_free')::boolean, false),
    nullif(p->>'full_name', '') is null
  from jsonb_array_elements(p_passengers) as p;

  if v_tour.tour_type = 'private' then
    -- Barco inteiro reservado: slot sai de circulação.
    update tour_schedules
      set seats_taken = capacity,
          status = 'sold_out'
      where id = v_schedule.id;
  else
    update tour_schedules
      set seats_taken = seats_taken + v_passenger_count,
          status = case when seats_taken + v_passenger_count >= capacity
                        then 'sold_out'::schedule_status else status end
      where id = v_schedule.id;
  end if;

  insert into booking_events (booking_id, kind, actor_user_id, payload)
  values (
    v_booking_id, 'seller_created', v_auth_uid,
    jsonb_build_object(
      'seller_id', v_seller_id,
      'charge_mode', p_charge_mode,
      'amount_paid_cents', p_amount_paid_cents,
      'cash_in_hand_cents', v_cash_in_hand,
      'manual_payment_method', case when v_is_pix and p_amount_paid_cents = 0 then null else p_manual_payment_method end,
      'pending_names', v_pending_names,
      'full_count', v_full_count,
      'child_count', v_child_count,
      'free_count', v_free_count
    )
  );

  return query select v_booking_id, v_booking_code, v_total;
end;
$function$;
