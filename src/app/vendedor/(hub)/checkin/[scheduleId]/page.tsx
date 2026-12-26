import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import CheckInButton from '@/app/admin/manifesto/[scheduleId]/CheckInButton';

export const dynamic = 'force-dynamic';

const WHEN = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Planilha de passageiros da saída (modo operador do hub): toda reserva
 * ativa com nomes, categoria (meia/free), vendedor e status de embarque,
 * com check-in manual e impressão. Gate isAdminUser no layout.
 */
export default async function CheckinSchedulePage({
  params,
}: {
  params: Promise<{ scheduleId: string }>;
}) {
  const { scheduleId } = await params;
  const admin = createAdminClient();

  const { data: schedule } = await admin
    .from('tour_schedules')
    .select('id, departure_at, status, tour:tours ( name )')
    .eq('id', scheduleId)
    .maybeSingle();
  if (!schedule) notFound();

  const { data: bookings } = await admin
    .from('bookings')
    .select(
      `
      id, booking_code, passenger_count, status, checked_in_at,
      customer:customers ( full_name ),
      seller:sellers ( full_name ),
      passengers:booking_passengers ( full_name, is_child, is_free, is_placeholder )
      `
    )
    .eq('tour_schedule_id', scheduleId)
    .in('status', ['confirmed', 'completed'])
    .order('created_at');

  type Sch = {
    departure_at: string;
    status: string;
    tour: { name: string } | { name: string }[] | null;
  };
  type Pax = {
    full_name: string;
    is_child: boolean;
    is_free: boolean;
    is_placeholder: boolean;
  };
  type Row = {
    id: string;
    booking_code: string;
    passenger_count: number;
    status: string;
    checked_in_at: string | null;
    customer: { full_name: string | null } | { full_name: string | null }[] | null;
    seller: { full_name: string } | { full_name: string }[] | null;
    passengers: Pax[] | null;
  };
  const s = schedule as unknown as Sch;
  const tour = Array.isArray(s.tour) ? s.tour[0] : s.tour;
  const rows = ((bookings ?? []) as unknown as Row[]).map((b) => ({
    ...b,
    customerName:
      (Array.isArray(b.customer) ? b.customer[0] : b.customer)?.full_name ?? '—',
    sellerName: (Array.isArray(b.seller) ? b.seller[0] : b.seller)?.full_name ?? null,
  }));
  const totalPax = rows.reduce((sum, b) => sum + b.passenger_count, 0);
  const boardedPax = rows
    .filter((b) => b.checked_in_at)
    .reduce((sum, b) => sum + b.passenger_count, 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 print:hidden">
        <Link
          href="/vendedor/checkin/passageiros"
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#075A5E] hover:underline"
        >
          <ArrowLeft size={16} aria-hidden /> Voltar
        </Link>
        {/* PDF em nova aba — window.print() não funciona no iPhone/PWA, e
            o PDF o iOS exibe/compartilha nativamente. */}
        <a
          href={`/vendedor/checkin/${scheduleId}/pdf`}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#075A5E] px-4 py-2 text-xs font-bold text-white hover:opacity-90 transition-opacity"
        >
          📄 Exportar PDF
        </a>
      </div>

      <div>
        <h1 className="font-display text-xl font-semibold tracking-tight">
          {tour?.name ?? 'Passeio'}
        </h1>
        <p className="text-sm text-[#8A8A8A] capitalize">{WHEN.format(new Date(s.departure_at))}</p>
        <p className="text-sm font-semibold mt-1">
          {boardedPax}/{totalPax} passageiros embarcados · {rows.length} reservas
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-[#8A8A8A] bg-white rounded-xl border border-black/5 px-4 py-5 text-center">
          Nenhuma reserva ativa nessa saída.
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((b) => (
            <li
              key={b.id}
              className="bg-white rounded-xl border border-black/5 px-4 py-3 print:break-inside-avoid"
            >
              <div className="flex items-center justify-between gap-2">
                {/* Abre o detalhe da reserva no hub — lá o staff registra o
                    pagamento do restante e marca o embarque concluído. */}
                <Link
                  href={`/vendedor/reservas/${b.booking_code}`}
                  className="font-mono text-sm font-bold text-[#075A5E] underline-offset-2 hover:underline"
                >
                  {b.booking_code}
                </Link>
                {b.checked_in_at ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 size={14} aria-hidden /> Embarcado
                  </span>
                ) : (
                  <CheckInButton bookingCode={b.booking_code} />
                )}
              </div>
              <p className="text-xs text-[#8A8A8A] mt-0.5">
                {b.customerName}
                {b.sellerName ? ` · vendedor: ${b.sellerName}` : ''} ·{' '}
                {b.passenger_count} pax
              </p>
              <ul className="mt-2 space-y-0.5">
                {(b.passengers ?? []).map((p, i) => (
                  <li key={i} className="text-sm leading-snug">
                    {i + 1}.{' '}
                    {p.is_placeholder ? (
                      <span className="italic text-amber-700">A informar</span>
                    ) : (
                      p.full_name
                    )}
                    {p.is_free ? (
                      <span className="text-xs text-[#8A8A8A]"> · free (até 5)</span>
                    ) : p.is_child ? (
                      <span className="text-xs text-[#8A8A8A]"> · meia (6–10)</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
