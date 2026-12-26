/**
 * Fórmula de comissão do vendedor (Opção A, portada do painel antigo —
 * convertida de Float BRL pra centavos inteiros):
 *
 *   netoOwed    = neto_value_cents × inteiras + floor(neto/2) × meias
 *   sellerEarns = max(0, total − netoOwed)
 *   payout      = min(sinalPago, sellerEarns)
 *
 * O payout nunca excede o que a empresa já tem em mãos (o sinal): o resto
 * da comissão o vendedor já reteve na venda presencial.
 *
 * Puro e sem 'server-only' pra ser testável no Vitest.
 */
export function calcSellerPayoutCents(input: {
  netoValueCents: number;
  fullCount: number;
  childCount: number;
  totalCents: number;
  amountPaidCents: number;
}): number {
  const netoOwed =
    input.netoValueCents * input.fullCount +
    Math.floor(input.netoValueCents / 2) * input.childCount;
  const sellerEarns = Math.max(0, input.totalCents - netoOwed);
  return Math.min(input.amountPaidCents, sellerEarns);
}

/**
 * Acerto das vendas com cobrança pelo site (migration 052 — pagamento
 * misto): o vendedor segurou `cashInHandCents` na mão e o restante entrou
 * via Pagar.me direto pra loja.
 *
 *   earns  = max(0, total − netoOwed)          (comissão cheia)
 *   payout = max(0, earns − na_mão)            (loja ainda deve ao vendedor)
 *   debt   = max(0, na_mão − earns)            (vendedor deve à loja — só
 *                                               acontece com sellers.can_owe)
 */
export function calcSellerSettlementCents(input: {
  netoValueCents: number;
  fullCount: number;
  childCount: number;
  totalCents: number;
  cashInHandCents: number;
}): { payoutCents: number; debtCents: number } {
  const netoOwed =
    input.netoValueCents * input.fullCount +
    Math.floor(input.netoValueCents / 2) * input.childCount;
  const sellerEarns = Math.max(0, input.totalCents - netoOwed);
  return {
    payoutCents: Math.max(0, sellerEarns - input.cashInHandCents),
    debtCents: Math.max(0, input.cashInHandCents - sellerEarns),
  };
}
