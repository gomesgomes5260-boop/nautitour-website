-- 050 — Hub do Vendedor: neto padrão da loja, link de cadastro (convite
-- multiuso) e modo de cobrança PIX na venda do vendedor.
--
-- 1) seller_settings: linha única com o neto padrão da loja. Vendedor que
--    se cadastra pelo link de convite entra TRAVADO nesse valor.
-- 2) seller_invites: convite multiuso com validade de 30 dias. A área do
--    operador renova automaticamente quando expira; revogar gera um novo.
-- 3) update_default_neto: altera o padrão e opcionalmente propaga para os
--    vendedores (nenhum / só quem está no valor antigo "tabelados" / todos).
-- 4) seller_create_booking ganha p_charge_mode:
--      'manual' (default) — comportamento atual: confirmada na hora, sinal
--                           informado pelo vendedor.
--      'pix'             — reserva nasce pending_payment com hold de 2h
--                           (expires_at); o PIX é gerado via Pagar.me pelo
--                           app (QR/copia-e-cola) ou pela página pública
--                           /pagar/[code] enviada ao cliente. O cron
--                           expire_pending_bookings + trigger tg_bookings_seats
--                           já devolvem as vagas se ninguém pagar.
-- 5) RLS seller_payouts: cada vendedor vê SÓ os próprios payouts (removido
--    o braço que deixava agência ver os payouts dos vendedores dela —
--    decisão do dono: "cada seller só vê o que for referente a ele mesmo").

-- ---------------------------------------------------------------------------
-- 1) Neto padrão da loja
-- ---------------------------------------------------------------------------
create table if not exists public.seller_settings (
  id boolean primary key default true check (id),
  default_neto_cents integer not null default 10000 check (default_neto_cents >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

insert into public.seller_settings (id) values (true)
on conflict (id) do nothing;

alter table public.seller_settings enable row level security;

drop policy if exists seller_settings_admin_select on public.seller_settings;
create policy seller_settings_admin_select on public.seller_settings
  for select using (public.is_admin((select auth.uid())));

-- ---------------------------------------------------------------------------
-- 2) Convite de cadastro (multiuso, 30 dias, renovação automática)
-- ---------------------------------------------------------------------------
create table if not exists public.seller_invites (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(),
  created_by uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  revoked_at timestamptz,
  uses integer not null default 0
);

alter table public.seller_invites enable row level security;

drop policy if exists seller_invites_admin_select on public.seller_invites;
create policy seller_invites_admin_select on public.seller_invites
  for select using (public.is_admin((select auth.uid())));

-- ---------------------------------------------------------------------------
-- 3) Alterar neto padrão com propagação opcional
--    p_mode: 'nenhum' | 'tabelados' | 'todos'
--    Retorna quantos vendedores tiveram o neto atualizado.
-- ---------------------------------------------------------------------------
create or replace function public.update_default_neto(
  p_neto_cents integer,
  p_mode text default 'nenhum'
) returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_old integer;
  v_changed integer := 0;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'not allowed';
  end if;
  if p_neto_cents is null or p_neto_cents < 0 then
    raise exception 'invalid neto';
  end if;
  if p_mode not in ('nenhum', 'tabelados', 'todos') then
    raise exception 'invalid mode';
  end if;

  select default_neto_cents into v_old
    from seller_settings where id = true for update;

  update seller_settings
    set default_neto_cents = p_neto_cents,
        updated_at = now(),
        updated_by = auth.uid()
    where id = true;

  if p_mode = 'tabelados' then
    update sellers
      set neto_value_cents = p_neto_cents, updated_at = now()
      where neto_value_cents = v_old;
    get diagnostics v_changed = row_count;
  elsif p_mode = 'todos' then
    update sellers
      set neto_value_cents = p_neto_cents, updated_at = now();
    get diagnostics v_changed = row_count;
  end if;

  return v_changed;
end;
$$;

revoke execute on function public.update_default_neto(integer, text) from anon;

-- ---------------------------------------------------------------------------
-- 4) seller_create_booking com p_charge_mode ('manual' | 'pix')
-- ---------------------------------------------------------------------------
drop function if exists public.seller_create_booking(
  uuid, text, text, text, jsonb, integer, text, boolean, text, text, text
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
begin
  v_seller_id := seller_id_for(v_auth_uid);
  if v_seller_id is null then
    raise exception 'not a seller';
  end if;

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
  if not v_is_pix then
    if p_manual_payment_method is null
       or p_manual_payment_method not in ('pix', 'cash', 'credit_card', 'debit_card') then
      raise exception 'invalid payment method';
    end if;
    if p_amount_paid_cents is null or p_amount_paid_cents < 0 then
      raise exception 'invalid amount_paid_cents';
    end if;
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

  if not v_is_pix and p_amount_paid_cents > v_total then
    raise exception 'amount_paid exceeds booking total';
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
    needs_pickup, pickup_address, pickup_room
  ) values (
    v_customer_id, v_tour.id, v_schedule.id,
    v_passenger_count, v_total,
    case when v_is_pix then 'pending_payment'::booking_status else 'confirmed'::booking_status end,
    p_notes,
    case when v_is_pix then now() + interval '2 hours' else null end,
    v_seller_id,
    case when v_is_pix then 0 else p_amount_paid_cents end,
    case when v_is_pix then null else p_manual_payment_method end,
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
      'amount_paid_cents', case when v_is_pix then 0 else p_amount_paid_cents end,
      'manual_payment_method', case when v_is_pix then null else p_manual_payment_method end
    )
  );

  return query select v_booking_id, v_booking_code, v_total;
end;
$$;

revoke execute on function public.seller_create_booking(
  uuid, text, text, text, jsonb, integer, text, boolean, text, text, text, text
) from anon;

-- ---------------------------------------------------------------------------
-- 5) RLS seller_payouts: vendedor vê só os próprios payouts
-- ---------------------------------------------------------------------------
drop policy if exists seller_payouts_seller_select on public.seller_payouts;
create policy seller_payouts_seller_select on public.seller_payouts
  for select using (
    seller_id = (select seller_id_for((select auth.uid())))
  );
