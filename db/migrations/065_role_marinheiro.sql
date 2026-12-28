-- 065: role MARINHEIRO (sailor) — só-scanner (28/dez).
--
-- O marinheiro faz o embarque escaneando o QR, e NADA mais: não é staff.
-- Modelo: entra na tabela `admins` com role = 'sailor', mas is_admin()
-- passa a EXCLUÍ-LO — todo gate de admin (RLS, RPCs, painel) continua
-- valendo só pra owner/operator. O único poder do marinheiro é o check-in
-- (admin_check_in_booking ganha a exceção explícita).
--
-- Criação de marinheiros: aba Usuários do hub (PR 3).

-- is_admin: qualquer linha em admins MENOS sailor.
create or replace function public.is_admin(p_user_id uuid)
returns boolean
language sql
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.admins
    where user_id = p_user_id and role is distinct from 'sailor'
  );
$$;

-- is_sailor: helper novo.
create or replace function public.is_sailor(p_user_id uuid)
returns boolean
language sql
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.admins
    where user_id = p_user_id and role = 'sailor'
  );
$$;

-- Check-in aceita admin OU marinheiro (resto do corpo igual à v2 da 054).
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
  if not is_admin(v_auth_uid) and not is_sailor(v_auth_uid) then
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
