import { describe, expect, it } from 'vitest';
import { paymentSummary, paymentSummaryApplies } from './payment-summary';

describe('paymentSummary', () => {
  it('sinal na mão parcial: pago + falta', () => {
    const s = paymentSummary({
      totalCents: 12000,
      amountPaidCents: 6000,
      payments: [],
    });
    expect(s).toEqual({ paidCents: 6000, dueCents: 6000, state: 'partial' });
  });

  it('sinal + restante no Pagar.me = integral', () => {
    const s = paymentSummary({
      totalCents: 12000,
      amountPaidCents: 6000,
      payments: [
        { amount_cents: 6000, status: 'paid' },
        { amount_cents: 6000, status: 'failed' }, // tentativa recusada não conta
      ],
    });
    expect(s).toEqual({ paidCents: 12000, dueCents: 0, state: 'full' });
  });

  it('checkout normal do site (só Pagar.me) = integral', () => {
    const s = paymentSummary({
      totalCents: 7000,
      amountPaidCents: 0,
      payments: [{ amount_cents: 7000, status: 'paid' }],
    });
    expect(s.state).toBe('full');
  });

  it('nada pago', () => {
    const s = paymentSummary({ totalCents: 7000, amountPaidCents: null, payments: null });
    expect(s).toEqual({ paidCents: 0, dueCents: 7000, state: 'none' });
  });

  it('pago acima do total não gera falta negativa', () => {
    const s = paymentSummary({
      totalCents: 7000,
      amountPaidCents: 7000,
      payments: [{ amount_cents: 500, status: 'paid' }],
    });
    expect(s.dueCents).toBe(0);
    expect(s.state).toBe('full');
  });

  it('applies: só status com dívida viva', () => {
    expect(paymentSummaryApplies('confirmed')).toBe(true);
    expect(paymentSummaryApplies('pending_payment')).toBe(true);
    expect(paymentSummaryApplies('completed')).toBe(true);
    expect(paymentSummaryApplies('cancelled')).toBe(false);
    expect(paymentSummaryApplies('refunded')).toBe(false);
  });
});
