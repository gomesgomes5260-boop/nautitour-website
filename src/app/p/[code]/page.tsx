import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import Logo from '@/components/Logo';
import PixPay from './PixPay';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Pagamento da reserva — Nautitour',
  robots: { index: false },
};

const PRICE = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const DATE_TIME = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Página pública de pagamento de reserva criada pelo VENDEDOR
 * (seller_create_booking com charge_mode 'pix'). O vendedor envia este link
 * ao cliente (ou mostra o QR na hora). O código da reserva é a credencial —
 * mesmo modelo do /ticket/[code]. Reservas do checkout público seguem em
 * /reserva/[code]/pagamento.
 */
export default async function PagarPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code: rawCode } = await params;
  const code = decodeURIComponent(rawCode ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,24}$/.test(code)) notFound();

  const admin = createAdminClient();
  const { data: booking } = await admin
    .from('bookings')
    .select(
      `id, booking_code, status, total_cents, amount_paid_cents, passenger_count, expires_at, seller_id,
       tour:tours ( name ),
       schedule:tour_schedules ( departure_at ),
       customer:customers ( full_name )`
    )
    .eq('booking_code', code)
    .maybeSingle();

  if (!booking) notFound();

  type Joined = {
    id: string;
    booking_code: string;
    status: string;
    total_cents: number;
    amount_paid_cents: number;
    passenger_count: number;
    expires_at: string | null;
    seller_id: string | null;
    tour: { name: string } | { name: string }[] | null;
    schedule: { departure_at: string } | { departure_at: string }[] | null;
    customer:
      | { full_name: string | null }
      | { full_name: string | null }[]
      | null;
  };
  const b = booking as unknown as Joined;
  if (!b.seller_id) notFound();

  const tour = Array.isArray(b.tour) ? b.tour[0] : b.tour;
  const schedule = Array.isArray(b.schedule) ? b.schedule[0] : b.schedule;
  const customer = Array.isArray(b.customer) ? b.customer[0] : b.customer;

  const tourName = tour?.name ?? 'Passeio';
  const departureAt = schedule?.departure_at ?? null;
  const firstName = (customer?.full_name ?? '').split(' ')[0] || null;

  const paid = b.status === 'confirmed' || b.status === 'completed';
  // Pagamento misto: parte já recebida na mão pelo vendedor — o PIX cobra o
  // restante. amount_paid_cents vira "total" quando a reserva confirma
  // (confirm_booking_payment_v2), então só vale enquanto pending_payment.
  const paidInHandCents = b.status === 'pending_payment' ? (b.amount_paid_cents ?? 0) : 0;
  const chargeCents = Math.max(0, b.total_cents - paidInHandCents);
  const payable =
    b.status === 'pending_payment' &&
    b.expires_at != null &&
    new Date(b.expires_at) > new Date();

  return (
    <div className="min-h-screen bg-[var(--color-charcoal-50)]">
      <header className="bg-white border-b border-[var(--color-charcoal-100)]">
        <div className="mx-auto max-w-md px-5 py-4 flex justify-center">
          <Logo variant="charcoal" />
        </div>
      </header>

      <main className="mx-auto max-w-md px-5 py-8 space-y-5">
        {paid ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center space-y-3">
            <CheckCircle2 size={44} className="mx-auto text-emerald-600" />
            <h1 className="text-xl font-bold text-emerald-900">
              Pagamento confirmado!
            </h1>
            <p className="text-sm text-emerald-900/80 leading-relaxed">
              {firstName ? `${firstName}, sua` : 'Sua'} reserva está completa —
              não precisa se preocupar com mais nada. É só chegar no embarque
              com o código abaixo.
            </p>
            <p className="font-mono text-lg font-bold text-emerald-900 tracking-wider">
              {b.booking_code}
            </p>
            <Link
              href={`/ticket/${encodeURIComponent(b.booking_code)}`}
              className="inline-block rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-6 py-3 transition-colors"
            >
              Ver meu ticket de embarque
            </Link>
          </div>
        ) : !payable ? (
          <div className="rounded-2xl border border-[var(--color-charcoal-200)] bg-white p-6 text-center space-y-2">
            <h1 className="text-lg font-bold text-[var(--color-charcoal-900)]">
              Este link de pagamento expirou
            </h1>
            <p className="text-sm text-[var(--color-charcoal-600)] leading-relaxed">
              A vaga fica guardada por 1 hora (30 minutos quando o passeio é
              no mesmo dia) e o prazo acabou — ou a reserva foi cancelada.
              Fale com seu vendedor para fazer uma nova reserva — leva um
              minutinho.
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-5 space-y-1.5">
              <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--color-charcoal-400)]">
                Reserva {b.booking_code}
              </p>
              <h1 className="text-lg font-bold text-[var(--color-charcoal-900)]">
                {tourName}
              </h1>
              {departureAt && (
                <p className="text-sm text-[var(--color-charcoal-600)]">
                  {DATE_TIME.format(new Date(departureAt))} · Armação dos Búzios
                </p>
              )}
              <p className="text-sm text-[var(--color-charcoal-600)]">
                {b.passenger_count} passageiro
                {b.passenger_count === 1 ? '' : 's'}
              </p>
              {paidInHandCents > 0 ? (
                <div className="pt-1 space-y-0.5">
                  <p className="text-2xl font-black text-[var(--color-charcoal-900)]">
                    {PRICE.format(chargeCents / 100)}
                    <span className="ml-2 text-sm font-semibold text-[var(--color-charcoal-500)]">
                      no PIX
                    </span>
                  </p>
                  <p className="text-xs text-[var(--color-charcoal-500)]">
                    Total {PRICE.format(b.total_cents / 100)} · já pago com o
                    vendedor: {PRICE.format(paidInHandCents / 100)}
                  </p>
                </div>
              ) : (
                <p className="pt-1 text-2xl font-black text-[var(--color-charcoal-900)]">
                  {PRICE.format(b.total_cents / 100)}
                </p>
              )}
            </div>

            <PixPay
              bookingCode={b.booking_code}
              holdExpiresAt={b.expires_at as string}
            />
          </>
        )}

        <p className="text-center text-[11px] text-[var(--color-charcoal-400)]">
          Pagamento processado pela Pagar.me (Stone) · Nautitour — Armação dos
          Búzios
        </p>
      </main>
    </div>
  );
}
