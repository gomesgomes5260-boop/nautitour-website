-- 056: espelho das conversas do WhatsApp da loja (webhook do OpenWA).
-- Aplicada via MCP em 22/dez/2026 (apply_migration wa_messages_mirror).
--
-- Contexto: o canal "whatsapp" do Claude (Duet) organiza as conversas do
-- número da loja (5522992467880) lendo esta tabela pelo conector Supabase.
-- O OpenWA (VPS Hostinger) posta cada mensagem — recebida e enviada — no
-- webhook do site (/api/webhooks/openwa), que grava aqui via service role.
--
-- Leitura: admins (RLS is_admin). Escrita: só service role (sem policies).
-- Retenção: purge diário (pg_cron 07:15 UTC) após 90 dias, PRESERVANDO as
-- conversas de cliente com passeio futuro pendente/confirmado (pedido do
-- dono, 22/dez) — match pelo sufixo de 8 dígitos do telefone.

create table if not exists public.wa_messages (
  id uuid primary key default gen_random_uuid(),
  wa_message_id text not null unique,
  chat_id text not null,            -- ex.: 5522999999999@c.us
  from_me boolean not null default false,
  body text,
  message_type text,
  wa_timestamp timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists wa_messages_chat_ts_idx
  on public.wa_messages (chat_id, wa_timestamp desc);
create index if not exists wa_messages_ts_idx
  on public.wa_messages (wa_timestamp);

alter table public.wa_messages enable row level security;

drop policy if exists wa_messages_admin_select on public.wa_messages;
create policy wa_messages_admin_select on public.wa_messages
  for select to authenticated
  using (public.is_admin((select auth.uid())));
-- sem policies de escrita: INSERT/UPDATE/DELETE só via service role.

create or replace function public.wa_purge_old_messages()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer;
begin
  delete from public.wa_messages m
   where m.wa_timestamp < now() - interval '90 days'
     and not exists (
       -- cliente com passeio FUTURO pendente/confirmado: conversa preservada
       select 1
         from public.customers c
         join public.bookings b on b.customer_id = c.id
         join public.tour_schedules s on s.id = b.tour_schedule_id
        where b.status in ('pending_payment','confirmed')
          and s.departure_at > now()
          and length(regexp_replace(coalesce(c.phone,''), '\D', '', 'g')) >= 8
          and replace(m.chat_id, '@c.us', '')
              like '%' || right(regexp_replace(c.phone, '\D', '', 'g'), 8)
     );
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke execute on function public.wa_purge_old_messages() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'wa-purge-daily';
  perform cron.schedule('wa-purge-daily', '15 7 * * *', 'select public.wa_purge_old_messages()');
end
$$;
