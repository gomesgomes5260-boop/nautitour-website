-- 052 — Pagamento misto na venda do vendedor (decisão do dono, 21/dez):
-- o cliente pode pagar parte NA MÃO do vendedor e o resto via PIX/link.
--
-- Regras:
--  * O que o vendedor segura na mão é limitado à COMISSÃO dele
--    (earns = total − neto×inteiras − floor(neto/2)×meias).
--  * Vendedor AUTORIZADO pelo operador (sellers.can_owe) pode segurar acima
--    da comissão — o excedente vira DÍVIDA com a loja (seller_debts),
--    registrada no 1º check-in e acertada manualmente em /admin/comissoes.
--  * O PIX/link passa a cobrar só o RESTANTE (total − na mão).
--
-- Acerto no check-in (só pra vendas com cobrança pelo site — cash_in_hand
-- NOT NULL; a venda manual clássica continua com min(sinal, earns)):
--    payout = max(0, earns − na_mão)   → seller_payouts
--    dívida = max(0, na_mão − earns)   → seller_debts

-- 1) Flag de autorização pra ficar devendo
alter table public.sellers
  add column if not exists can_owe boolean not null default false;

-- 1b) Aceite do Termo do Vendedor (pedido do dono, 21/dez): no cadastro por
--     convite o vendedor concorda que não há vínculo empregatício, que a
--     tributação da comissão é responsabilidade dele etc. Guardamos quando
--     e qual versão ele aceitou.
alter table public.sellers
  add column if not exists terms_accepted_at timestamptz,
  add column if not exists terms_version text;

-- 2) Quanto o vendedor segurou na mão nesta venda (NULL = venda manual
--    clássica, fórmula antiga; 0 = venda 100% online)
alter table public.bookings
  add column if not exists cash_in_hand_cents integer
  check (cash_in_hand_cents is null or cash_in_hand_cents >= 0);

-- 3) Dívidas do vendedor com a loja
create table if not exists public.seller_debts (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id),
  seller_id uuid not null references public.sellers(id),
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'pending' check (status in ('pending','settled')),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  settled_by uuid,
  notes text
);

alter table public.seller_debts enable row level security;

drop policy if exists seller_debts_admin_all on public.seller_debts;
create policy seller_debts_admin_all on public.seller_debts
  for all using (public.is_admin((select auth.uid())));

drop policy if exists seller_debts_seller_select on public.seller_debts;
create policy seller_debts_seller_select on public.seller_debts
  for select using (
    seller_id = (select public.seller_id_for((select auth.uid())))
  );

-- 4) Claim atômico da dívida (espelho do claim_seller_payout)
create or replace function public.claim_seller_debt(
  p_booking_id uuid,
  p_seller_id uuid,
  p_amount_cents integer
) returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_inserted uuid;
begin
  if not is_admin(auth.uid()) then
    raise exception 'not an admin';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'invalid amount';
  end if;
  insert into seller_debts (booking_id, seller_id, amount_cents, status)
  values (p_booking_id, p_seller_id, p_amount_cents, 'pending')
  on conflict (booking_id) do nothing
  returning id into v_inserted;
  return v_inserted is not null;
end;
$$;

revoke execute on function public.claim_seller_debt(uuid, uuid, integer) from anon;

-- 5) Acerto manual da dívida
create or replace function public.settle_seller_debt(
  p_debt_id uuid
) returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_updated uuid;
begin
  if not is_admin(auth.uid()) then
    raise exception 'not an admin';
  end if;
  update seller_debts
    set status = 'settled', settled_at = now(), settled_by = auth.uid()
    where id = p_debt_id and status = 'pending'
    returning id into v_updated;
  return v_updated is not null;
end;
$$;

revoke execute on function public.settle_seller_debt(uuid) from anon;

-- 6) seller_create_booking: modo 'pix' aceita valor recebido NA MÃO
--    (p_amount_paid_cents) — a reserva nasce pending_payment e o PIX cobra
--    só o restante. Valida o teto da comissão (can_owe libera acima).
drop function if exists public.seller_create_booking(
  uuid, text, text, text, jsonb, integer, text, boolean, text, text, text, text
);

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
  v_unit_price int;
  v_total int;
  v_email text;
  v_is_pix boolean;
  v_neto_owed int;
  v_earns int;
begin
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
    coalesce(sum(case when coalesce((p->>'is_child')::boolean, false) then 0 else 1 end), 0)
  into v_child_count, v_full_count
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

  if v_is_pix then
    -- Pagamento misto: o que o vendedor segura NA MÃO é limitado à comissão
    -- dele, a menos que o operador o tenha autorizado a ficar devendo
    -- (sellers.can_owe) — aí o excedente vira dívida no 1º check-in.
    if p_amount_paid_cents > 0 then
      v_neto_owed := v_seller.neto_value_cents * v_full_count
                   + (v_seller.neto_value_cents / 2) * v_child_count;
      v_earns := greatest(0, v_total - v_neto_owed);
      if p_amount_paid_cents > v_earns and not coalesce(v_seller.can_owe, false) then
        raise exception 'cash exceeds commission';
      end if;
      if p_amount_paid_cents >= v_total then
        raise exception 'nothing left to charge online';
      end if;
    end if;
  end if;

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
    case when v_is_pix then p_amount_paid_cents else null end,
    p_needs_pickup, nullif(p_pickup_address, ''), nullif(p_pickup_room, '')
  ) returning id, bookings.booking_code into v_booking_id, v_booking_code;

  insert into booking_passengers (booking_id, full_name, document, birth_date, is_child)
  select
    v_booking_id,
    coalesce(nullif(p->>'full_name', ''), p_customer_name),
    nullif(p->>'document', ''),
    nullif(p->>'birth_date', '')::date,
    coalesce((p->>'is_child')::boolean, false)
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
      'cash_in_hand_cents', case when v_is_pix then p_amount_paid_cents else null end,
      'manual_payment_method', case when v_is_pix and p_amount_paid_cents = 0 then null else p_manual_payment_method end
    )
  );

  return query select v_booking_id, v_booking_code, v_total;
end;
$$;

revoke execute on function public.seller_create_booking(
  uuid, text, text, text, jsonb, integer, text, boolean, text, text, text, text
) from anon;
