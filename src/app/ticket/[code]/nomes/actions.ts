'use server';

import { headers } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { bookingLimiter, getClientIp } from '@/lib/rate-limit';

const CODE_RE = /^[A-Z0-9-]{4,24}$/;

export type CompleteNamesInput = {
  code: string;
  names: Array<{ id: string; fullName: string }>;
};

/**
 * Completa os nomes dos passageiros placeholder ("A informar") de uma
 * reserva. Endpoint PÚBLICO — a credencial é o booking_code (mesmo modelo
 * de /ticket/[code]), por isso:
 *   - rate limit por IP;
 *   - só passageiros que AINDA são placeholder aceitam nome por aqui
 *     (nunca sobrescreve um nome já preenchido);
 *   - reserva cancelada/reembolsada ou já embarcada recusa.
 */
export async function completePassengerNamesAction(
  input: CompleteNamesInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ip = getClientIp(await headers());
  const limit = await bookingLimiter.limit(`names:${ip}`);
  if (!limit.success) {
    return {
      ok: false,
      error: 'Muitas tentativas em sequência. Aguarde um momento.',
    };
  }

  const code = (input.code ?? '').trim().toUpperCase();
  if (!CODE_RE.test(code)) return { ok: false, error: 'Código inválido' };
  if (!Array.isArray(input.names) || input.names.length === 0) {
    return { ok: false, error: 'Nenhum nome enviado' };
  }

  const admin = createAdminClient();
  const { data: booking } = await admin
    .from('bookings')
    .select('id, status')
    .eq('booking_code', code)
    .maybeSingle();

  if (!booking) return { ok: false, error: 'Reserva não encontrada' };
  if (booking.status === 'cancelled' || booking.status === 'refunded') {
    return { ok: false, error: 'Reserva cancelada' };
  }
  if (booking.status === 'completed') {
    return { ok: false, error: 'Reserva já embarcada' };
  }

  const { data: placeholders } = await admin
    .from('booking_passengers')
    .select('id, is_placeholder')
    .eq('booking_id', booking.id)
    .eq('is_placeholder', true);
  const allowed = new Set((placeholders ?? []).map((p) => p.id));

  // Valida tudo ANTES de escrever qualquer linha — ou salva todos os nomes
  // ou nenhum (evita reserva meio-preenchida por payload malformado).
  const updates: Array<{ id: string; fullName: string }> = [];
  for (const n of input.names) {
    if (!n || typeof n.id !== 'string' || !allowed.has(n.id)) {
      return { ok: false, error: 'Passageiro inválido' };
    }
    const fullName = (n.fullName ?? '').trim();
    if (fullName.length < 3 || fullName.length > 120) {
      return {
        ok: false,
        error: 'Nome inválido — use o nome completo (mínimo 3 letras).',
      };
    }
    updates.push({ id: n.id, fullName });
  }

  for (const u of updates) {
    const { error } = await admin
      .from('booking_passengers')
      .update({ full_name: u.fullName, is_placeholder: false })
      .eq('id', u.id)
      .eq('booking_id', booking.id)
      .eq('is_placeholder', true);
    if (error) {
      console.error('[completePassengerNamesAction] update error', error);
      return {
        ok: false,
        error: 'Não foi possível salvar os nomes. Tente novamente.',
      };
    }
  }

  // Log em booking_events — falha de log nunca desfaz os nomes salvos.
  try {
    const { error: evErr } = await admin.from('booking_events').insert({
      booking_id: booking.id,
      kind: 'passengers_completed',
      payload: { count: updates.length },
    });
    if (evErr) {
      console.error('[completePassengerNamesAction] event log error', evErr);
    }
  } catch (e) {
    console.error('[completePassengerNamesAction] event log error', e);
  }

  return { ok: true };
}
