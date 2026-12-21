-- 054: Voucher por quantidade + nomes depois + trava do sinal (pedido 21/dez)
--
-- 1) O operador/vendedor pode lançar a reserva só com as QUANTIDADES
--    (inteiras/meias), sem digitar os nomes: os passageiros nascem como
--    placeholder (is_placeholder=true, nome 'A informar') e o CLIENTE
--    completa os nomes pelo link /ticket/[code]/nomes no celular dele
--    (enviado por WhatsApp — futuramente automático via OpenWA).
-- 2) O check-in (QR) só libera quando TODOS os nomes estiverem preenchidos:
--    admin_check_in_booking passa a recusar com 'passenger names incomplete'.
-- 3) Vendedor normal é OBRIGADO a receber uma parte em mãos (sinal > 0) em
--    TODA venda, limitada à comissão dele (salvo sellers.can_owe), e o
--    restante vai por PIX agora, link de pagamento ou na loja. A parte em
--    mãos é gravada em cash_in_hand_cents também no modo manual → o acerto
--    do check-in usa a fórmula do pagamento misto (payout = comissão − mãos;
--    excedente autorizado vira dívida). Equipe (tabela admins) mantém a
--    flexibilidade antiga: pode lançar sem sinal e sem teto no modo manual
--    (fórmula clássica, cash_in_hand NULL).

alter table public.booking_passengers
  add column if not exists is_placeholder boolean not null default false;

create index if not exists booking_passengers_placeholder_idx
  on public.booking_passengers (booking_id)
  where is_placeholder;

-- ============================================================
-- seller_create_booking v4
-- (v3 na 052; mudanças: nomes vazios viram placeholder; sinal obrigatório
--  no modo manual pra quem não é da equipe; evento registra pending_names)
-- ============================================================
create or replace function public.seller_create_booking(
  p_schedule_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text default null,
  p_passengers jsonb default '[]'::jsonb,
  p_amount_paid_cents integer default 0,
  p_manual_payment_method text default 'pix',
  p_needs_pickup boolean default false,
  p_pickup_address text default null,
  p_pickup_room text default null,
  p_notes text default null,
  p_charge_mode text default 'manual'
) returns table(booking_id uuid, booking_code text, total_cents integer)
language plpgsql
security definer
set search_path to 'public'
as $$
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

  select
    coalesce(sum(case when coalesce((p->>'is_child')::boolean, false) then 1 else 0 end), 0),
    coalesce(sum(case when coalesce((p->>'is_child')::boolean, false) then 0 else 1 end), 0),
    coalesce(sum(case when nullif(p->>'full_name', '') is null then 1 else 0 end), 0)
  into v_child_count, v_full_count, v_pending_names
  from jsonb_array_elements(p_passengers) as p;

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
    case when v_is_pix then now() + interval '2 hours' else null end,
    v_seller_id,
    p_amount_paid_cents,
    case when v_is_pix and p_amount_paid_cents = 0 then null else p_manual_payment_method end,
    v_cash_in_hand,
    p_needs_pickup, nullif(p_pickup_address, ''), nullif(p_pickup_room, '')
  ) returning id, bookings.booking_code into v_booking_id, v_booking_code;

  -- Nome vazio = voucher por quantidade: nasce como PLACEHOLDER e o cliente
  -- completa pelo link do ticket. O check-in bloqueia enquanto houver
  -- placeholder (admin_check_in_booking v2 abaixo).
  insert into booking_passengers (booking_id, full_name, document, birth_date, is_child, is_placeholder)
  select
    v_booking_id,
    coalesce(nullif(p->>'full_name', ''), 'A informar'),
    nullif(p->>'document', ''),
    nullif(p->>'birth_date', '')::date,
    coalesce((p->>'is_child')::boolean, false),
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
      'pending_names', v_pending_names
    )
  );

  return query select v_booking_id, v_booking_code, v_total;
end;
$$;

-- ============================================================
-- admin_check_in_booking v2 — bloqueia embarque com nomes pendentes
-- ============================================================
create or replace function public.admin_check_in_booking(p_booking_code text)
returns table(first_checkin boolean, booking_id uuid)
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_auth_uid uuid := auth.uid();
  v_booking bookings%rowtype;
begin
  if not is_admin(v_auth_uid) then
    raise exception 'not an admin';
  end if;

  select * into v_booking from bookings where bookings.booking_code = p_booking_code for update;
  if not found then
    raise exception 'booking not found';
  end if;

  if v_booking.status = 'pending_payment' then
    raise exception 'booking not paid';
  end if;
  if v_booking.status in ('cancelled', 'refunded') then
    raise exception 'booking cancelled';
  end if;
  if v_booking.status = 'completed' then
    return query select false, v_booking.id;
    return;
  end if;

  -- Voucher por quantidade (054): só embarca com TODOS os nomes
  -- preenchidos pelo cliente.
  if exists (
    select 1 from booking_passengers bp
    where bp.booking_id = v_booking.id and bp.is_placeholder
  ) then
    raise exception 'passenger names incomplete';
  end if;

  update bookings
    set status = 'completed',
        checked_in_at = now(),
        checked_in_by = v_auth_uid,
        updated_at = now()
    where id = v_booking.id;

  insert into booking_events (booking_id, kind, actor_user_id, payload)
  values (v_booking.id, 'checked_in', v_auth_uid, jsonb_build_object('booking_code', p_booking_code));

  return query select true, v_booking.id;
end;
$$;
