import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import Logo from '@/components/Logo';
import NamesForm from './NamesForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Nomes dos passageiros — Nautitour',
  robots: { index: false },
};

const DATE_TIME = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

type Passenger = {
  id: string;
  full_name: string | null;
  is_child: boolean;
  is_free: boolean;
  is_placeholder: boolean;
};

// Etiqueta de tarifa do passageiro: free = criança até 5 anos (não paga),
// meia = 6–10 anos, o resto é inteira.
function fareLabel(p: Pick<Passenger, 'is_child' | 'is_free'>): string {
  if (p.is_free) return 'Free (até 5 anos)';
  if (p.is_child) return 'Meia (6–10 anos)';
  return 'Inteira';
}

/**
 * Página pública onde o CLIENTE completa os nomes dos passageiros que
 * ficaram pendentes ("A informar") na hora da reserva. A credencial é o
 * booking_code — mesmo modelo de /ticket/[code] e /p/[code]. Sem todos os
 * nomes a RPC admin_check_in_booking recusa o check-in (migration 054/055).
 */
export default async function NomesPage({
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
      `id, booking_code, status,
       customer:customers ( full_name ),
       tour:tours ( name ),
       schedule:tour_schedules ( departure_at ),
       passengers:booking_passengers ( id, full_name, is_child, is_free, is_placeholder )`
    )
    .eq('booking_code', code)
    .maybeSingle();

  if (!booking) notFound();

  // Joins do PostgREST podem vir como objeto OU array — normaliza igual
  // /p/[code]/page.tsx.
  type Joined = {
    id: string;
    booking_code: string;
    status: string;
    customer:
      | { full_name: string | null }
      | { full_name: string | null }[]
      | null;
    tour: { name: string } | { name: string }[] | null;
    schedule: { departure_at: string } | { departure_at: string }[] | null;
    passengers: Passenger[] | null;
  };
  const b = booking as unknown as Joined;

  const tour = Array.isArray(b.tour) ? b.tour[0] : b.tour;
  const schedule = Array.isArray(b.schedule) ? b.schedule[0] : b.schedule;

  const tourName = tour?.name ?? 'Passeio Nautitour';
  const departureAt = schedule?.departure_at ?? null;

  const passengers = b.passengers ?? [];
  const named = passengers.filter((p) => !p.is_placeholder);
  const placeholders = passengers.filter((p) => p.is_placeholder);

  const cancelled = b.status === 'cancelled' || b.status === 'refunded';

  // Numeração contínua: os já nomeados vêm primeiro, os pendentes seguem.
  const slots = placeholders.map((p, i) => ({
    id: p.id,
    label: `Passageiro ${named.length + i + 1} — ${fareLabel(p)}`,
  }));

  return (
    <div className="min-h-screen bg-[var(--color-charcoal-50)]">
      <header className="bg-white border-b border-[var(--color-charcoal-100)]">
        <div className="mx-auto max-w-md px-5 py-4 flex justify-center">
          <Logo variant="charcoal" />
        </div>
      </header>

      <main className="mx-auto max-w-md px-5 py-8 space-y-5">
        {cancelled ? (
          <div className="rounded-2xl border border-[var(--color-charcoal-200)] bg-white p-6 text-center space-y-2">
            <h1 className="text-lg font-bold text-[var(--color-charcoal-900)]">
              Esta reserva foi cancelada
            </h1>
            <p className="text-sm text-[var(--color-charcoal-600)] leading-relaxed">
              Não é possível preencher os nomes de uma reserva cancelada. Se
              acha que isso é um engano, fale com quem fez sua reserva.
            </p>
          </div>
        ) : placeholders.length === 0 ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center space-y-3">
            <CheckCircle2 size={44} className="mx-auto text-emerald-600" />
            <h1 className="text-xl font-bold text-emerald-900">
              Todos os nomes já estão preenchidos ✓
            </h1>
            <p className="text-sm text-emerald-900/80 leading-relaxed">
              Sua reserva está pronta pro embarque — é só apresentar o ticket.
            </p>
            <Link
              href={`/ticket/${encodeURIComponent(b.booking_code)}`}
              className="inline-block rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-6 py-3 transition-colors"
            >
              Ver meu ticket de embarque
            </Link>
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
              <p className="text-sm text-[var(--color-charcoal-600)] leading-relaxed pt-1">
                Preencha o nome de cada passageiro — sem todos os nomes o
                embarque não é liberado.
              </p>
            </div>

            {named.length > 0 && (
              <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-5 space-y-2">
                <p className="text-[10px] font-bold tracking-[0.18em] uppercase text-[var(--color-charcoal-500)]">
                  Já informados
                </p>
                <ul className="space-y-1.5">
                  {named.map((p, i) => (
                    <li
                      key={p.id}
                      className="text-sm font-medium text-[var(--color-charcoal-900)]"
                    >
                      {i + 1}. {p.full_name}
                      <span className="ml-1.5 text-xs text-[var(--color-charcoal-500)]">
                        {p.is_free ? '(free)' : p.is_child ? '(meia)' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <NamesForm code={b.booking_code} slots={slots} />
          </>
        )}

        <p className="text-center text-[11px] text-[var(--color-charcoal-400)]">
          Nautitour · Passeios de barco em Armação dos Búzios
        </p>
      </main>
    </div>
  );
}
