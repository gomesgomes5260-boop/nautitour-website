import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { groupChatId, notifyBookingToGroup } from '@/lib/group-notify';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Digest das 8h (São Paulo = 11:00 UTC, Vercel Cron): manda no grupo de
 * WhatsApp dos operadores UMA mensagem por reserva com passeio HOJE.
 * Compra do dia pro mesmo dia já cai na hora do pagamento (gatilho em
 * group-notify) — o claim em group_notified_at evita duplicar.
 *
 * DESLIGADO sem a env OPENWA_GROUP_ID (decisão do dono 29/dez: montar
 * desligado até ele liberar).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'CRON_SECRET not configured' }, { status: 503 });
  }
  const auth = req.headers.get('authorization');
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  if (!groupChatId()) {
    return NextResponse.json({ ok: true, disabled: true, sent: 0 });
  }

  // "Hoje" no fuso de Búzios (UTC-3 fixo): meia-noite SP = 03:00 UTC.
  const spNow = new Date(Date.now() - 3 * 3600_000);
  const y = spNow.getUTCFullYear();
  const m = spNow.getUTCMonth();
  const d = spNow.getUTCDate();
  const startIso = new Date(Date.UTC(y, m, d, 3, 0, 0)).toISOString();
  const endIso = new Date(Date.UTC(y, m, d + 1, 3, 0, 0)).toISOString();

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('bookings')
    .select('id, status, group_notified_at, schedule:tour_schedules!inner ( departure_at )')
    .in('status', ['confirmed', 'completed'])
    .is('group_notified_at', null)
    .gte('schedule.departure_at', startIso)
    .lt('schedule.departure_at', endIso)
    .limit(300);
  if (error) {
    console.error('[group-digest]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  type Row = {
    id: string;
    schedule: { departure_at: string } | { departure_at: string }[] | null;
  };
  const rows = ((data ?? []) as unknown as Row[])
    .map((r) => ({
      id: r.id,
      departureAt: Array.isArray(r.schedule)
        ? (r.schedule[0]?.departure_at ?? '')
        : (r.schedule?.departure_at ?? ''),
    }))
    .sort((a, b) => a.departureAt.localeCompare(b.departureAt));

  let sent = 0;
  let failed = 0;
  for (const r of rows) {
    const res = await notifyBookingToGroup(r.id);
    if (res === 'sent') sent += 1;
    if (res === 'failed') failed += 1;
    // Pausa curta entre mensagens pro grupo não virar rajada.
    if (res === 'sent') await new Promise((ok) => setTimeout(ok, 1500));
  }

  return NextResponse.json({ ok: true, candidates: rows.length, sent, failed });
}
