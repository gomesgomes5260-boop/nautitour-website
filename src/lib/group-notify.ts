// Aviso de reserva no GRUPO de WhatsApp dos operadores (pedido do dono,
// 29/dez — montado DESLIGADO até ele liberar).
//
// Liga/desliga: env OPENWA_GROUP_ID = chatId do grupo no OpenWA (formato
// `1234567890-123456@g.us`). SEM a env, tudo aqui é no-op silencioso —
// nada é enviado a ninguém. Também exige OPENWA_URL/OPENWA_KEY.
//
// Quando enviar (horário de São Paulo, decidido pelos CALLERS):
//   * cron 8h (/api/cron/group-digest): reservas com passeio HOJE;
//   * gatilho imediato: compra no dia pro MESMO dia, na confirmação do
//     pagamento (ou criação confirmada do vendedor) — notifyIfTripIsToday.
//
// Idempotência: claim atômico em bookings.group_notified_at — compra do
// dia paga antes das 8h não duplica (o cron pula quem já tem a marca).

import { createAdminClient } from '@/lib/supabase/admin';
import { sendWhatsAppToChat } from '@/lib/openwa';
import { paymentSummary } from '@/lib/payment-summary';

export function groupChatId(): string | null {
  const id = process.env.OPENWA_GROUP_ID?.trim();
  if (!id) return null;
  return id.includes('@') ? id : `${id}@g.us`;
}

/** "R$ 280" (sem centavos quando inteiro) ou "R$ 280,50". */
export function fmtBRL(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const rest = Math.abs(cents % 100);
  const base = `R$ ${whole.toLocaleString('pt-BR')}`;
  return rest === 0 ? base : `${base},${String(rest).padStart(2, '0')}`;
}

/** "9h30" / "12h" no fuso de Búzios (UTC-3 fixo). */
export function fmtHour(departureAtIso: string): string {
  const d = new Date(new Date(departureAtIso).getTime() - 3 * 3600_000);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}

export function buildGroupMessage(b: {
  customerName: string;
  departureAt: string;
  fullCount: number;
  childCount: number;
  freeCount: number;
  totalCents: number;
  paidCents: number;
  dueCents: number;
  bookingCode: string;
  sellerName: string | null;
}): string {
  const pax = b.fullCount + b.childCount + b.freeCount;
  const parts: string[] = [];
  if (b.fullCount > 0) parts.push(`${b.fullCount} inteira${b.fullCount === 1 ? '' : 's'}`);
  if (b.childCount > 0) parts.push(`${b.childCount} meia${b.childCount === 1 ? '' : 's'}`);
  if (b.freeCount > 0) parts.push(`${b.freeCount} grátis`);

  // Formato aprovado pelo dono (29/dez, com os ajustes dele): sem emoji,
  // sem data — PAX antes do horário, linha em branco antes do total e o
  // código da reserva sem a palavra "Reserva".
  return (
    `*${b.customerName}*\n` +
    `${pax} PAX (${parts.join(', ')})\n` +
    `Horário: ${fmtHour(b.departureAt)}\n` +
    `\n` +
    `Total ${fmtBRL(b.totalCents)} | Sinal ${fmtBRL(b.paidCents)} | Resta ${fmtBRL(b.dueCents)}\n` +
    `${b.bookingCode} | Vendedor: ${b.sellerName ?? 'Site'}`
  );
}

/**
 * Envia a mensagem da reserva pro grupo (uma por reserva). Retorna:
 *   'sent'    — enviada agora;
 *   'skipped' — feature desligada, já notificada, ou status não elegível;
 *   'failed'  — tentou e não conseguiu (claim devolvido pro cron re-tentar).
 */
export async function notifyBookingToGroup(
  bookingId: string
): Promise<'sent' | 'skipped' | 'failed'> {
  const group = groupChatId();
  if (!group) return 'skipped';

  const admin = createAdminClient();

  const { data } = await admin
    .from('bookings')
    .select(
      `
      id, booking_code, status, total_cents, amount_paid_cents,
      customer:customers ( full_name ),
      schedule:tour_schedules ( departure_at ),
      seller:sellers ( full_name ),
      passengers:booking_passengers ( is_child, is_free ),
      payments:payments ( amount_cents, status )
      `
    )
    .eq('id', bookingId)
    .maybeSingle();
  if (!data) return 'skipped';

  type Row = {
    id: string;
    booking_code: string;
    status: string;
    total_cents: number;
    amount_paid_cents: number;
    customer: { full_name: string | null } | { full_name: string | null }[] | null;
    schedule: { departure_at: string } | { departure_at: string }[] | null;
    seller: { full_name: string } | { full_name: string }[] | null;
    passengers: { is_child: boolean; is_free: boolean }[] | null;
    payments: { amount_cents: number; status: string }[] | null;
  };
  const b = data as unknown as Row;
  if (!['confirmed', 'completed'].includes(b.status)) return 'skipped';

  const first = <T,>(v: T | T[] | null): T | null =>
    Array.isArray(v) ? (v[0] ?? null) : v;
  const schedule = first(b.schedule);
  if (!schedule) return 'skipped';

  // Claim atômico: só UM caminho (cron 8h ou gatilho imediato) envia.
  const { data: claimed } = await admin
    .from('bookings')
    .update({ group_notified_at: new Date().toISOString() })
    .eq('id', b.id)
    .is('group_notified_at', null)
    .select('id');
  if (!claimed || claimed.length === 0) return 'skipped';

  const passengers = b.passengers ?? [];
  const freeCount = passengers.filter((p) => p.is_free).length;
  const childCount = passengers.filter((p) => p.is_child && !p.is_free).length;
  const fullCount = passengers.length - childCount - freeCount;
  const pay = paymentSummary({
    totalCents: b.total_cents,
    amountPaidCents: b.amount_paid_cents,
    payments: b.payments,
  });

  const msg = buildGroupMessage({
    customerName: first(b.customer)?.full_name?.trim() || '(sem nome)',
    departureAt: schedule.departure_at,
    fullCount,
    childCount,
    freeCount,
    totalCents: b.total_cents,
    paidCents: pay.paidCents,
    dueCents: pay.dueCents,
    bookingCode: b.booking_code,
    sellerName: first(b.seller)?.full_name ?? null,
  });

  const sent = await sendWhatsAppToChat(group, msg);
  if (!sent) {
    // Devolve o claim pro cron das 8h tentar de novo (builder não lança —
    // erro vem no retorno e aqui é best-effort).
    await admin.from('bookings').update({ group_notified_at: null }).eq('id', b.id);
    console.error('[group-notify] send failed', b.booking_code);
    return 'failed';
  }
  return 'sent';
}

/**
 * Gatilho imediato (regra do dono): compra no dia pro MESMO dia cai no
 * grupo direto quando paga/confirma. Pra outro dia, não faz nada — o cron
 * das 8h daquele dia cuida. Best-effort: nunca lança.
 */
export async function notifyIfTripIsToday(bookingId: string): Promise<void> {
  try {
    if (!groupChatId()) return;
    const admin = createAdminClient();
    const { data } = await admin
      .from('bookings')
      .select('id, schedule:tour_schedules ( departure_at )')
      .eq('id', bookingId)
      .maybeSingle();
    const schedule = Array.isArray(data?.schedule) ? data?.schedule[0] : data?.schedule;
    if (!schedule?.departure_at) return;
    // "Hoje" no fuso de Búzios (UTC-3 fixo).
    const spDay = (iso: string | number) =>
      new Date(new Date(iso).getTime() - 3 * 3600_000).toISOString().slice(0, 10);
    if (spDay(schedule.departure_at) !== spDay(Date.now())) return;
    await notifyBookingToGroup(bookingId);
  } catch (e) {
    console.error('[group-notify] notifyIfTripIsToday', e);
  }
}
