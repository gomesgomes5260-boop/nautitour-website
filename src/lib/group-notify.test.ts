import { describe, expect, it } from 'vitest';
import { buildGroupMessage, fmtBRL, fmtHour } from './group-notify';

describe('fmtBRL', () => {
  it('sem centavos quando inteiro', () => {
    expect(fmtBRL(28000)).toBe('R$ 280');
    expect(fmtBRL(0)).toBe('R$ 0');
  });
  it('com centavos quando quebrado', () => {
    expect(fmtBRL(28050)).toBe('R$ 280,50');
    expect(fmtBRL(105)).toBe('R$ 1,05');
  });
  it('milhar no padrão pt-BR', () => {
    expect(fmtBRL(150000)).toBe('R$ 1.500');
  });
});

describe('fmtHour', () => {
  it('9h30 no fuso de Búzios (UTC-3)', () => {
    // 12:30 UTC = 9:30 SP
    expect(fmtHour('2026-12-29T12:30:00.000Z')).toBe('9h30');
  });
  it('hora cheia vira "12h"', () => {
    expect(fmtHour('2026-12-29T15:00:00.000Z')).toBe('12h');
  });
});

describe('buildGroupMessage', () => {
  it('formato aprovado: sem emoji, sem data, uma reserva por mensagem', () => {
    const msg = buildGroupMessage({
      customerName: 'Ana Souza Lima',
      departureAt: '2026-12-29T12:30:00.000Z',
      fullCount: 3,
      childCount: 2,
      freeCount: 1,
      totalCents: 28000,
      paidCents: 14000,
      dueCents: 14000,
      bookingCode: 'NTT-ABC123',
      sellerName: 'Gabriel',
    });
    expect(msg).toBe(
      '*Ana Souza Lima*\n' +
        '6 PAX (3 inteiras, 2 meias, 1 grátis)\n' +
        'Horário: 9h30\n' +
        '\n' +
        'Total R$ 280 | Sinal R$ 140 | Resta R$ 140\n' +
        'NTT-ABC123 | Vendedor: Gabriel'
    );
  });

  it('compra pura do site fica "Vendedor: Site" e some com categorias zeradas', () => {
    const msg = buildGroupMessage({
      customerName: 'João Pedro',
      departureAt: '2026-12-29T14:30:00.000Z',
      fullCount: 2,
      childCount: 0,
      freeCount: 0,
      totalCents: 14000,
      paidCents: 14000,
      dueCents: 0,
      bookingCode: 'NTT-XYZ999',
      sellerName: null,
    });
    expect(msg).toContain('2 PAX (2 inteiras)');
    expect(msg).toContain('Horário: 11h30');
    expect(msg).toContain('Total R$ 140 | Sinal R$ 140 | Resta R$ 0');
    expect(msg).toContain('Vendedor: Site');
    expect(msg).not.toMatch(/meia|grátis/);
  });
});
