// Formas de pagamento da baixa manual de comissão (seller_payouts.paid_method).
// Sem 'server-only': o client component do botão de baixa usa os labels.

export const PAYOUT_METHODS = [
  'pix',
  'dinheiro',
  'cartao',
  'transferencia',
  'outro',
] as const;

export type PayoutMethod = (typeof PAYOUT_METHODS)[number];

export const PAYOUT_METHOD_LABEL: Record<PayoutMethod, string> = {
  pix: 'PIX',
  dinheiro: 'Dinheiro',
  cartao: 'Cartão',
  transferencia: 'Transferência',
  outro: 'Outro',
};

export function isPayoutMethod(v: unknown): v is PayoutMethod {
  return typeof v === 'string' && (PAYOUT_METHODS as readonly string[]).includes(v);
}
