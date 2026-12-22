import Link from 'next/link';
import { ChevronRight, Users } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

const TIME = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Passageiros do dia (modo operador do hub): saídas de HOJE com contagem de
 * embarcados; cada uma abre a planilha completa. Gate isAdminUser no layout.
 */
export default async function PassageirosPage() {
  // Janela de hoje em BRT (UTC-3 fixo): meia-noite BRT = 03:00 UTC.
  const brtNow = new Date(Date.now() - 3 * 3600_000);
  const startIso = new Date(
    Date.UTC(brtNow.getUTCFullYear(), brtNow.getUTCMonth(), brtNow.getUTCDate(), 3)
  ).toISOString();
  const endIso = new Date(
    Date.UTC(brtNow.getUTCFullYear(), brtNow.getUTCMonth(), brtNow.getUTCDate() + 1, 3)
  ).toISOString();

  const admin = createAdminClient();
  const { data: schedules } = await admin
    .from('tour_schedules')
    .select(
      `
      id, departure_at, status,
      tour:tours ( name ),
      bookings:bookings ( id, passenger_count, status, checked_in_at )
      `
    )
    .gte('departure_at', startIso)
    .lt('departure_at', endIso)
    .neq('status', 'cancelled')
    .order('departure_at');

  type Row = {
    id: string;
    departure_at: string;
    status: string;
    tour: { name: string } | { name: string }[] | null;
    bookings:
      | { id: string; passenger_count: number; status: string; checked_in_at: string | null }[]
      | null;
  };
  const rows = ((schedules ?? []) as unknown as Row[]).map((s) => {
    const tour = Array.isArray(s.tour) ? s.tour[0] : s.tour;
    const active = (s.bookings ?? []).filter(
      (b) => b.status === 'confirmed' || b.status === 'completed'
    );
    return {
      id: s.id,
      time: TIME.format(new Date(s.departure_at)),
      tourName: tour?.name ?? 'Passeio',
      pax: active.reduce((sum, b) => sum + b.passenger_count, 0),
      boarded: active
        .filter((b) => b.checked_in_at)
        .reduce((sum, b) => sum + b.passenger_count, 0),
    };
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          Passageiros de hoje
        </h1>
        <p className="text-sm text-[#8A8A8A] mt-1">
          Toque numa saída pra abrir a planilha de passageiros.
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-[#8A8A8A] bg-white rounded-xl border border-black/5 px-4 py-5 text-center">
          Nenhuma saída hoje.
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((s) => (
            <li key={s.id}>
              <Link
                href={`/vendedor/checkin/${s.id}`}
                className="flex items-center justify-between gap-3 bg-white rounded-xl border border-black/5 px-4 py-3 hover:border-black/15"
              >
                <div>
                  <p className="font-semibold text-sm">
                    {s.time} · {s.tourName}
                  </p>
                  <p className="text-xs text-[#8A8A8A] mt-0.5 inline-flex items-center gap-1">
                    <Users size={12} aria-hidden />
                    {s.boarded}/{s.pax} embarcados
                  </p>
                </div>
                <ChevronRight size={18} className="text-[#8A8A8A]" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
