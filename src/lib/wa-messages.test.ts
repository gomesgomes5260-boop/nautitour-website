import { describe, expect, it } from 'vitest';
import {
  waBookingCancelled,
  waNamesPendingBlock,
  waPaymentConfirmed,
  waPierChanged,
  waRefundProcessed,
  waReminder,
  waScheduleCancelled,
  waScheduleChanged,
  waSellerBookingConfirmed,
  waSellerBookingPix,
} from './wa-messages';

describe('wa-messages', () => {
  it('toda mensagem carrega o código e o link essencial', () => {
    const pix = waSellerBookingPix({
      firstName: 'Ana',
      code: 'NTT-ABC123',
      payUrl: 'https://x/p/NTT-ABC123',
    });
    expect(pix).toContain('NTT-ABC123');
    expect(pix).toContain('https://x/p/NTT-ABC123');

    const conf = waSellerBookingConfirmed({
      firstName: 'Ana',
      code: 'NTT-ABC123',
      ticketUrl: 'https://x/ticket/NTT-ABC123',
    });
    expect(conf).toContain('https://x/ticket/NTT-ABC123');

    expect(waNamesPendingBlock({ namesUrl: 'https://x/t/n' })).toContain('https://x/t/n');

    const paid = waPaymentConfirmed({
      firstName: 'Ana',
      code: 'NTT-ABC123',
      when: 'sáb, 02/01, 09:30',
      pierLine: '📍 Embarque: Rua das Pedras',
      ticketUrl: 'https://x/ticket/NTT-ABC123',
    });
    expect(paid).toContain('NTT-ABC123');
    expect(paid).toContain('Rua das Pedras');

    expect(
      waReminder({
        firstName: 'Ana',
        tourName: 'Escuna',
        when: 'amanhã 09:30',
        pierLine: null,
        ticketUrl: 'https://x/t',
      })
    ).toContain('https://x/t');

    expect(
      waBookingCancelled({
        firstName: 'Ana',
        code: 'NTT-ABC123',
        tourName: 'Escuna',
        whenSuffix: '',
        hadPaid: true,
      })
    ).toMatch(/estorn/);

    expect(
      waRefundProcessed({
        firstName: 'Ana',
        code: 'NTT-ABC123',
        tourName: 'Escuna',
        amount: 'R$ 70,00',
        partial: false,
      })
    ).toContain('R$ 70,00');

    expect(
      waPierChanged({
        code: 'NTT-ABC123',
        tourName: 'Escuna',
        whenSuffix: '',
        pierName: 'Porto Veleiro',
        address: null,
        mapsUrl: 'https://maps/x',
      })
    ).toContain('Porto Veleiro');

    const sch = waScheduleChanged({
      code: 'NTT-ABC123',
      tourName: 'Escuna',
      oldWhen: 'sáb 09:30',
      newWhen: 'sáb 12:00',
      ticketUrl: 'https://x/t',
    });
    expect(sch).toContain('sáb 12:00');

    expect(
      waScheduleCancelled({
        code: 'NTT-ABC123',
        tourName: 'Escuna',
        whenSuffix: '',
        reason: 'mau tempo',
        contactLabel: 'nossa equipe',
        waUrl: 'https://wa.me/55',
      })
    ).toContain('mau tempo');
  });

  it('greet: false pula a saudação/apresentação e mantém o essencial', () => {
    const SAUDACAO = /Olá|Oi,|tudo bem|tudo certo|Nautitour\* 🚤|Nautitour\* ⛵|quem fala/;

    for (let i = 0; i < 20; i++) {
      const pix = waSellerBookingPix({
        firstName: 'Ana',
        code: 'NTT-ABC123',
        payUrl: 'https://x/p/NTT-ABC123',
        greet: false,
      });
      expect(pix).not.toMatch(SAUDACAO);
      expect(pix).toContain('https://x/p/NTT-ABC123');

      const conf = waSellerBookingConfirmed({
        firstName: 'Ana',
        code: 'NTT-ABC123',
        ticketUrl: 'https://x/ticket/NTT-ABC123',
        greet: false,
      });
      expect(conf).not.toMatch(SAUDACAO);
      expect(conf).toContain('https://x/ticket/NTT-ABC123');

      const rem = waReminder({
        firstName: 'Ana',
        tourName: 'Escuna',
        when: 'amanhã 09:30',
        pierLine: null,
        ticketUrl: 'https://x/t',
        greet: false,
      });
      expect(rem).not.toMatch(SAUDACAO);
      expect(rem).toContain('https://x/t');
      expect(rem).toContain('amanhã');

      const canc = waBookingCancelled({
        firstName: 'Ana',
        code: 'NTT-ABC123',
        tourName: 'Escuna',
        whenSuffix: '',
        hadPaid: false,
        greet: false,
      });
      expect(canc).not.toMatch(/Olá|Oi,|tudo bem|tudo certo/);
      expect(canc).toContain('NTT-ABC123');

      const ref = waRefundProcessed({
        firstName: 'Ana',
        code: 'NTT-ABC123',
        tourName: 'Escuna',
        amount: 'R$ 70,00',
        partial: false,
        greet: false,
      });
      expect(ref).not.toMatch(/Olá|Oi,|tudo bem|tudo certo/);
      expect(ref).toContain('R$ 70,00');
    }
  });

  it('avisos (píer/horário/saída) saúdam com nome e emoji; greet: false vai direto', () => {
    const pier = waPierChanged({
      code: 'NTT-ABC123',
      tourName: 'Escuna',
      whenSuffix: '',
      pierName: 'Porto Veleiro',
      address: null,
      mapsUrl: null,
      firstName: 'Ana Luísa Silva',
    });
    expect(pier).toMatch(/Ana/);
    expect(pier).toContain('👋');
    expect(pier.split('\n')).toContain(''); // linha em branco entre as partes

    const sch = waScheduleChanged({
      code: 'NTT-ABC123',
      tourName: 'Escuna',
      oldWhen: 'qui, 31/12, 11:30',
      newWhen: 'qui, 31/12, 12:00',
      ticketUrl: 'https://x/t',
      firstName: 'Ana',
    });
    expect(sch).toMatch(/Ana/);
    expect(sch).toContain('👋');

    const canc = waScheduleCancelled({
      code: 'NTT-ABC123',
      tourName: 'Escuna',
      whenSuffix: '',
      reason: 'mau tempo',
      contactLabel: 'nossa equipe',
      waUrl: 'https://wa.me/55',
      firstName: 'Ana',
    });
    expect(canc).toMatch(/Ana/);
    expect(canc).toContain('👋');

    for (const direto of [
      waPierChanged({
        code: 'NTT-ABC123',
        tourName: 'Escuna',
        whenSuffix: '',
        pierName: 'Porto Veleiro',
        address: null,
        mapsUrl: null,
        firstName: 'Ana',
        greet: false,
      }),
      waScheduleChanged({
        code: 'NTT-ABC123',
        tourName: 'Escuna',
        oldWhen: 'a',
        newWhen: 'b',
        ticketUrl: 'https://x/t',
        firstName: 'Ana',
        greet: false,
      }),
      waScheduleCancelled({
        code: 'NTT-ABC123',
        tourName: 'Escuna',
        whenSuffix: '',
        reason: '',
        contactLabel: 'nossa equipe',
        waUrl: 'https://wa.me/55',
        firstName: 'Ana',
        greet: false,
      }),
    ]) {
      expect(direto).not.toContain('👋');
      expect(direto).not.toMatch(/Olá|Oi,/);
      expect(direto).toContain('NTT-ABC123');
    }
  });

  it('variações: chamadas repetidas produzem textos diferentes', () => {
    const outs = new Set(
      Array.from({ length: 40 }, () =>
        waPaymentConfirmed({
          firstName: 'Ana',
          code: 'NTT-ABC123',
          when: 'sáb 09:30',
          pierLine: null,
          ticketUrl: 'https://x/t',
        })
      )
    );
    expect(outs.size).toBeGreaterThan(1);
  });
});
