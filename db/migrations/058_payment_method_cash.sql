-- 058: método de pagamento 'cash' (dinheiro na loja) no enum payment_method.
--
-- Contexto: o admin ganhou a ação "Registrar pagamento na loja" no detalhe
-- da reserva (restante de venda de vendedor pago em dinheiro/pix/cartão na
-- loja). O registro vira uma linha PAGA em `payments` (sem ids do Pagar.me,
-- raw_response marca {manual: true, channel: 'loja', recorded_by: <uuid>}),
-- que o resumo de pagamento do painel (src/lib/payment-summary.ts) já soma.
--
-- NUNCA aumentar bookings.amount_paid_cents pra isso: aquele campo é o
-- SINAL recebido pelo vendedor e entra na fórmula de comissão
-- (seller-payout-calc) — somar o restante ali inflaria a comissão.
--
-- Aplicada via MCP em 23/dez/2026 (migration `payment_method_cash`).

alter type payment_method add value if not exists 'cash';
