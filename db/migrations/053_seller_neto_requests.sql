-- 053: Aprovações de mudança de valor neto (pedido do dono, 21/dez)
--
-- Regra: todo vendedor entra com o neto padrão (seller_settings). O neto de
-- um vendedor só muda por SOLICITAÇÃO de um operador (admins.role='operator')
-- APROVADA pelo admin (admins.role='owner'). O owner também pode mudar
-- direto no editor (a mudança dele JÁ É a autorização).
--
-- A solicitação registra quem pediu, pra qual vendedor e de qual valor para
-- qual valor — exigência explícita do dono.

create table if not exists public.seller_neto_requests (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  requested_by uuid not null,
  -- nome legível capturado na hora (metadata/email do operador)
  requested_by_name text not null,
  current_neto_cents integer not null check (current_neto_cents >= 0),
  requested_neto_cents integer not null check (requested_neto_cents >= 0),
  reason text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid,
  decided_by_name text,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now()
);

-- No máximo UMA solicitação pendente por vendedor (a nova substitui via app).
create unique index if not exists seller_neto_requests_pending_uniq
  on public.seller_neto_requests (seller_id)
  where status = 'pending';

create index if not exists seller_neto_requests_status_idx
  on public.seller_neto_requests (status, created_at desc);

alter table public.seller_neto_requests enable row level security;

-- Só staff do admin enxerga/gerencia (as actions usam service role com gate
-- de owner/operator no app; a RLS é defesa extra contra client user-scoped).
drop policy if exists seller_neto_requests_admin_all on public.seller_neto_requests;
create policy seller_neto_requests_admin_all
  on public.seller_neto_requests
  for all
  using (public.is_admin((select auth.uid())))
  with check (public.is_admin((select auth.uid())));
