-- 047_payout_paid_method.sql
-- Forma de pagamento na baixa manual da comissão (decisão 07/dez).
--
-- O pagamento da comissão nem sempre sai por PIX (às vezes dinheiro no
-- caixa, cartão, transferência). A baixa em /admin/comissoes agora registra
-- COMO foi pago. NULL = payout ainda não pago (pending/failed/skipped).
-- Backfill: tudo que já estava 'sent' foi pago por PIX (único meio até aqui).

alter table public.seller_payouts
  add column paid_method text
    check (paid_method in ('pix', 'dinheiro', 'cartao', 'transferencia', 'outro'));

comment on column public.seller_payouts.paid_method is
  'Forma de pagamento da baixa manual da comissão; NULL enquanto não paga.';

update public.seller_payouts
   set paid_method = 'pix'
 where status = 'sent'
   and paid_method is null;
