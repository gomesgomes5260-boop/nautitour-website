// Resumo de pagamento de uma reserva pro painel admin.
//
// Uma reserva pode ter dinheiro recebido por DOIS caminhos:
//   * `amount_paid_cents` — valor recebido na mão pelo vendedor (sinal),
//     com `manual_payment_method` dizendo como (pix, dinheiro, cartão...);
//   * `payments` com status 'paid' — cobranças via Pagar.me (checkout do
//     site ou link PIX /p/CODE do restante da venda do vendedor).
//
// O painel precisa enxergar os dois somados pra sinalizar "parcialmente
// paga: R$ X pago · faltam R$ Y" em vez de parecer que nada foi pago.

export type PaymentState = 'none' | 'partial' | 'full';

export type PaymentSummary = {
  paidCents: number;
  dueCents: number;
  state: PaymentState;
};

export function paymentSummary(b: {
  totalCents: number;
  amountPaidCents?: number | null;
  payments?: Array<{ amount_cents: number; status: string }> | null;
}): PaymentSummary {
  const gatewayCents = (b.payments ?? [])
    .filter((p) => p.status === 'paid')
    .reduce((acc, p) => acc + p.amount_cents, 0);
  const paidCents = Math.max(0, b.amountPaidCents ?? 0) + gatewayCents;
  const dueCents = Math.max(0, b.totalCents - paidCents);
  const state: PaymentState =
    paidCents <= 0 ? 'none' : dueCents > 0 ? 'partial' : 'full';
  return { paidCents, dueCents, state };
}

/** Status de reserva em que faz sentido mostrar "pago/falta" (dívida viva). */
export function paymentSummaryApplies(bookingStatus: string): boolean {
  return ['pending_payment', 'confirmed', 'completed'].includes(bookingStatus);
}
