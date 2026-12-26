-- 048_seller_ref_links.sql
-- Link de indicação + código do vendedor no checkout (decisão 07/dez).
--
-- Cada vendedor (terceirizado ou operador da equipe) ganha um código curto
-- (sellers.ref_code, ex. KALINE) e um link compartilhável /v/KALINE. A compra
-- feita pelo site com esse código entra com bookings.seller_id preenchido e a
-- comissão é registrada no 1º check-in pelo fluxo que já existe — o vendedor
-- aproveita o preço de tabela sem precisar lançar venda manual no /vendedor.
--
-- Pontos de atenção:
--   * Código inválido NUNCA bloqueia a venda: o RPC só ignora (atribuição é
--     best-effort; o front valida o campo antes pra pegar erro de digitação).
--   * confirm_booking_payment_v2 passa a gravar amount_paid_cents = total
--     quando a reserva tem vendedor: a fórmula da comissão é
--     min(sinal, total − neto devido) e venda do site é paga integral — sem
--     isso o payout de venda por link sairia R$ 0. Reservas sem vendedor
--     seguem exatamente como antes.
--   * create_booking_pending ganhou p_seller_code (DROP+CREATE pra não criar
--     overload ambíguo; callers antigos de 7 args seguem válidos). ATENÇÃO:
--     a migration 046 dos cupons de desconto (PR #161, nunca aplicada) também
--     reescreve essa função — precisa de rebase sobre esta versão antes de
--     ser aplicada (o DROP de lá referencia a assinatura antiga e vai falhar,
--     de propósito).

-- 1) Código de indicação ------------------------------------------------------

alter table public.sellers
  add column ref_code text unique
    check (ref_code ~ '^[A-Z0-9][A-Z0-9-]{1,19}$');

comment on column public.sellers.ref_code is
  'Código de indicação do vendedor (link /v/<code> e campo do checkout).';

-- Gerador: primeiro nome em maiúsculas sem acento; colisão ganha -2, -3…
create or replace function public.generate_seller_ref_code(p_name text)
returns text
language plpgsql
set search_path to 'public'
as $$
declare
  v_base text;
  v_candidate text;
  v_n int := 1;
begin
  v_base := upper(regexp_replace(
    translate(
      split_part(trim(coalesce(p_name, '')), ' ', 1),
      'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç',
      'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc'
    ),
    '[^A-Za-z0-9]', '', 'g'
  ));
  if v_base is null or length(v_base) < 2 then
    v_base := 'VENDEDOR';
  end if;
  v_base := left(v_base, 16);
  v_candidate := v_base;
  while exists (select 1 from sellers where ref_code = v_candidate) loop
    v_n := v_n + 1;
    v_candidate := v_base || '-' || v_n;
  end loop;
  return v_candidate;
end;
$$;

-- Todo vendedor novo nasce com código (qualquer caminho de insert).
create or replace function public.tg_sellers_default_ref_code()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if new.ref_code is null then
    new.ref_code := generate_seller_ref_code(new.full_name);
  end if;
  return new;
end;
$$;

create trigger tg_sellers_default_ref_code
  before insert on public.sellers
  for each row execute function public.tg_sellers_default_ref_code();

-- Backfill dos vendedores existentes.
do $$
declare r record;
begin
  for r in select id, full_name from public.sellers where ref_code is null order by created_at loop
    update public.sellers
       set ref_code = public.generate_seller_ref_code(r.full_name)
     where id = r.id;
  end loop;
end;
$$;

-- 2) create_booking_pending ganha p_seller_code ------------------------------

drop function public.create_booking_pending(uuid, text, text, text, text, jsonb, text);

create function public.create_booking_pending(
  p_schedule_id uuid,
  p_email text,
  p_full_name text,
  p_phone text,
  p_cpf text default null::text,
  p_passengers jsonb default '[]'::jsonb,
  p_notes text default null::text,
  p_seller_code text default null::text
)
returns table(booking_id uuid, booking_code text, total_cents integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_auth_uid uuid := auth.uid();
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
  v_expires_at timestamptz;
  v_seller_id uuid;
begin
  if p_email is null or p_email = '' or length(p_email) > 254 then
    raise exception 'email is required (max 254 chars)';
  end if;
  if p_full_name is null or p_full_name = '' or length(p_full_name) > 200 then
    raise exception 'full_name is required (max 200 chars)';
  end if;
  if p_phone is not null and length(p_phone) > 32 then
    raise exception 'phone too long (max 32 chars)';
  end if;
  if p_cpf is not null and length(p_cpf) > 32 then
    raise exception 'cpf too long (max 32 chars)';
  end if;
  if p_notes is not null and length(p_notes) > 1000 then
    raise exception 'notes too long (max 1000 chars)';
  end if;

  v_passenger_count := jsonb_array_length(p_passengers);
  if v_passenger_count <= 0 then
    raise exception 'at least one passenger required';
  end if;
  if v_passenger_count > 200 then
    raise exception 'too many passengers (max 200)';
  end if;

  -- Conta meias e inteiras a partir do JSON. Default is_child=false.
  select
    coalesce(sum(case when coalesce((p->>'is_child')::boolean, false) then 1 else 0 end), 0),
    coalesce(sum(case when coalesce((p->>'is_child')::boolean, false) then 0 else 1 end), 0)
  into v_child_count, v_full_count
  from jsonb_array_elements(p_passengers) as p;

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
    -- Scheduled: meia = floor(preço/2). Mantém integer cents.
    v_total := v_unit_price * v_full_count + (v_unit_price / 2) * v_child_count;
  end if;

  -- Atribuição de vendedor pelo código de indicação (link /v/<code> ou campo
  -- do checkout). Best-effort: código inválido/inativo é ignorado — a
  -- atribuição nunca bloqueia a venda.
  if p_seller_code is not null and trim(p_seller_code) <> '' then
    select id into v_seller_id
      from sellers
     where ref_code = upper(trim(p_seller_code))
       and active;
  end if;

  if v_auth_uid is not null then
    select id into v_customer_id from customers where auth_user_id = v_auth_uid;
    if v_customer_id is null then
      raise exception 'authenticated user has no customer record';
    end if;
    update customers
      set full_name = coalesce(p_full_name, full_name),
          phone = coalesce(p_phone, phone),
          cpf = coalesce(p_cpf, cpf),
          updated_at = now()
      where id = v_customer_id;
  else
    insert into customers (email, full_name, phone, cpf, is_guest)
      values (lower(p_email), p_full_name, p_phone, p_cpf, true)
      on conflict (email) do update
        set full_name = coalesce(excluded.full_name, customers.full_name),
            phone = coalesce(excluded.phone, customers.phone),
            cpf = coalesce(excluded.cpf, customers.cpf),
            updated_at = now()
      returning id into v_customer_id;
  end if;

  v_expires_at := case when v_tour.tour_type = 'scheduled'
                       then now() + interval '10 minutes'
                       else null end;

  insert into bookings (
    customer_id, tour_id, tour_schedule_id,
    passenger_count, total_cents, status, notes, expires_at, seller_id
  ) values (
    v_customer_id, v_tour.id, v_schedule.id,
    v_passenger_count, v_total, 'pending_payment', p_notes, v_expires_at, v_seller_id
  ) returning id, bookings.booking_code into v_booking_id, v_booking_code;

  insert into booking_passengers (booking_id, full_name, document, birth_date, is_child)
  select
    v_booking_id,
    coalesce(nullif(p->>'full_name', ''), p_full_name),
    nullif(p->>'document', ''),
    nullif(p->>'birth_date', '')::date,
    coalesce((p->>'is_child')::boolean, false)
  from jsonb_array_elements(p_passengers) as p;

  if v_tour.tour_type = 'scheduled' then
    update tour_schedules
      set seats_taken = seats_taken + v_passenger_count,
          status = case when seats_taken + v_passenger_count >= capacity
                        then 'sold_out'::schedule_status else status end
      where id = v_schedule.id;
  elsif v_tour.tour_type = 'private' then
    update tour_schedules
      set seats_taken = capacity,
          status = 'sold_out'
      where id = v_schedule.id;
  end if;

  return query select v_booking_id, v_booking_code, v_total;
end;
$function$;

-- 3) Pagamento online integral conta como "sinal" quando tem vendedor --------
-- A comissão (registrada no 1º check-in) é min(amount_paid, total − neto
-- devido). Venda do site é paga 100% no Pagar.me, então a reserva com
-- vendedor grava amount_paid_cents = total na confirmação. Sem vendedor,
-- comportamento idêntico ao anterior.

create or replace function public.confirm_booking_payment_v2(
  p_booking_id uuid,
  p_pagarme_order_id text,
  p_pagarme_charge_id text,
  p_payment_method payment_method,
  p_amount_cents integer,
  p_paid_at timestamp with time zone,
  p_raw_response jsonb
)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_status booking_status;
  v_total integer;
  v_did_send boolean;
begin
  if p_pagarme_charge_id is null or p_pagarme_charge_id = '' then
    raise exception 'pagarme_charge_id is required';
  end if;

  select status, total_cents into v_status, v_total
    from bookings where id = p_booking_id for update;
  if v_status is null then
    raise exception 'booking not found: %', p_booking_id;
  end if;

  if p_amount_cents is null or p_amount_cents <> v_total then
    raise exception 'payment amount mismatch: got %, expected %',
      p_amount_cents, v_total;
  end if;

  insert into payments (
    booking_id, pagarme_order_id, pagarme_charge_id,
    payment_method, amount_cents, status, paid_at, raw_response
  ) values (
    p_booking_id, p_pagarme_order_id, p_pagarme_charge_id,
    p_payment_method, p_amount_cents, 'paid', p_paid_at, p_raw_response
  )
  on conflict (pagarme_charge_id) where (pagarme_charge_id is not null) do update
    set status = 'paid',
        paid_at = excluded.paid_at,
        raw_response = excluded.raw_response,
        updated_at = now();

  -- Atomic single-shot: só a primeira chamada com booking pending_payment vence.
  -- Chamadas posteriores (retry de webhook, etc.) recebem 0 linhas e v_did_send=null.
  update bookings
     set status = 'confirmed',
         confirmation_email_sent_at = now(),
         amount_paid_cents = case when seller_id is not null
                                  then total_cents
                                  else amount_paid_cents end
     where id = p_booking_id
       and status = 'pending_payment'
       and confirmation_email_sent_at is null
     returning true into v_did_send;

  return coalesce(v_did_send, false);
end;
$function$;
