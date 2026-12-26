import { createClient } from '@/lib/supabase/server';
import { PAYOUT_METHOD_LABEL, isPayoutMethod } from '@/lib/payout-methods';

export const dynamic = 'force-dynamic';

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const DATE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
});

// Búzios é UTC-3 fixo.
const BRT_MS = 3 * 3600_000;

type PayoutRow = {
  id: string;
  amount_cents: number;
  status: string;
  paid_method: string | null;
  sent_at: string | null;
  created_at: string;
  booking:
    | {
        booking_code: string;
        passenger_count: number;
        schedule: { departure_at: string } | { departure_at: string }[] | null;
      }
    | {
        booking_code: string;
        passenger_count: number;
        schedule: { departure_at: string } | { departure_at: string }[] | null;
      }[]
    | null;
};

/** chave YYYY-MM-DD do instante t no fuso de Búzios (UTC-3 fixo) */
function brtDayKey(t: number): string {
  return new Date(t - BRT_MS).toISOString().slice(0, 10);
}

function chipFor(p: PayoutRow): { label: string; cls: string } {
  if (p.status === 'sent') {
    const method = isPayoutMethod(p.paid_method) ? PAYOUT_METHOD_LABEL[p.paid_method] : null;
    return {
      label: method ? `Pago · ${method}` : 'Pago',
      cls: 'bg-[rgba(32,192,152,0.14)] text-[#0E8A66]',
    };
  }
  if (p.status === 'pending' || p.status === 'failed') {
    // Comissão registrada HOJE (fuso de Búzios) ainda está no apanhado do
    // dia, que fecha às 18h — só depois disso ela vira "A receber".
    const now = Date.now();
    const registeredToday = brtDayKey(new Date(p.created_at).getTime()) === brtDayKey(now);
    const brtHour = new Date(now - BRT_MS).getUTCHours();
    if (registeredToday && brtHour < 18) {
      return {
        label: 'Em apuração · fecha 18h',
        cls: 'bg-[rgba(200,146,27,0.13)] text-[#8A5F14]',
      };
    }
    return { label: 'A receber', cls: 'bg-[rgba(200,146,27,0.13)] text-[#8A5F14]' };
  }
  return { label: 'Sem comissão', cls: 'bg-[#EFEFED] text-[#8A8A8A]' };
}

export default async function VendedorComissoesPage() {
  // Client USER-SCOPED de propósito: a RLS seller_payouts_seller_select
  // garante que o vendedor só vê os payouts dele; o join com bookings passa
  // pela RLS bookings_seller_select.
  const supabase = await createClient();
  const [{ data }, { data: debtsData }] = await Promise.all([
    supabase
      .from('seller_payouts')
      .select(
        'id, amount_cents, status, paid_method, sent_at, created_at, booking:bookings ( booking_code, passenger_count, schedule:tour_schedules ( departure_at ) )'
      )
      .order('created_at', { ascending: false })
      .limit(200),
    // Dívidas (pagamento misto acima da comissão) — RLS
    // seller_debts_seller_select: só as do próprio vendedor.
    supabase
      .from('seller_debts')
      .select('id, amount_cents, status, created_at, booking:bookings ( booking_code )')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  const payouts = (data ?? []) as unknown as PayoutRow[];

  type DebtRow = {
    id: string;
    amount_cents: number;
    status: string;
    created_at: string;
    booking: { booking_code: string } | { booking_code: string }[] | null;
  };
  const openDebts = ((debtsData ?? []) as unknown as DebtRow[]).filter(
    (d) => d.status === 'pending'
  );
  const openDebtCents = openDebts.reduce((acc, d) => acc + d.amount_cents, 0);

  const pendingCents = payouts
    .filter((p) => p.status === 'pending' || p.status === 'failed')
    .reduce((acc, p) => acc + p.amount_cents, 0);

  const yearBrt = new Date(Date.now() - BRT_MS).getUTCFullYear();
  const paidYearCents = payouts
    .filter((p) => {
      if (p.status !== 'sent') return false;
      const when = p.sent_at ?? p.created_at;
      return new Date(new Date(when).getTime() - BRT_MS).getUTCFullYear() === yearBrt;
    })
    .reduce((acc, p) => acc + p.amount_cents, 0);

  const visible = payouts.filter((p) => p.status !== 'skipped');

  return (
    <div className="space-y-4">
      <h1 className="pt-1 text-xl font-bold tracking-tight text-[#141414]">Comissões</h1>

      {/* Resumo */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-[28px] p-5 text-white bg-[radial-gradient(180px_120px_at_80%_0%,rgba(32,192,152,0.38),transparent_70%),linear-gradient(160deg,#072A2E_0%,#075A5E_55%,#09959C_100%)]">
          <p className="text-[11px] font-medium text-[#9FD3D6]">A receber</p>
          <p className="mt-1.5 text-xl font-bold tracking-tight">
            {PRICE.format(pendingCents / 100)}
          </p>
        </div>
        <div className="rounded-[28px] bg-white p-5">
          <p className="text-[11px] font-medium text-[#8A8A8A]">Já recebido em {yearBrt}</p>
          <p className="mt-1.5 text-xl font-bold tracking-tight text-[#141414]">
            {PRICE.format(paidYearCents / 100)}
          </p>
        </div>
      </section>

      {/* Dívidas com a loja (recebeu na mão acima da comissão) */}
      {openDebts.length > 0 && (
        <section className="rounded-[28px] border border-[rgba(192,0,16,0.25)] bg-white p-5 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C00010]">
            Você deve à loja
          </p>
          <p className="text-xl font-bold tracking-tight text-[#141414]">
            {PRICE.format(openDebtCents / 100)}
          </p>
          <ul className="space-y-1">
            {openDebts.map((d) => {
              const booking = Array.isArray(d.booking) ? d.booking[0] : d.booking;
              return (
                <li key={d.id} className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[#141414]">
                    {booking?.booking_code ?? '—'}
                  </span>
                  <span className="text-[#8A8A8A]">
                    {PRICE.format(d.amount_cents / 100)}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] leading-snug text-[#8A8A8A]">
            Valor recebido na mão acima da sua comissão nessas vendas. Acerte
            com a equipe Nautitour — some do app quando o operador marcar como
            acertado.
          </p>
        </section>
      )}

      {/* Lista */}
      {visible.length === 0 ? (
        <div className="rounded-[28px] bg-white px-6 py-12 text-center">
          <p className="text-sm font-semibold text-[#141414]">Nenhuma comissão ainda</p>
          <p className="mt-1 text-xs text-[#8A8A8A]">
            A comissão nasce quando o cliente embarca (check-in).
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((p) => {
            const booking = Array.isArray(p.booking) ? p.booking[0] : p.booking;
            const schedule = booking
              ? Array.isArray(booking.schedule)
                ? booking.schedule[0]
                : booking.schedule
              : null;
            const chip = chipFor(p);
            return (
              <li
                key={p.id}
                className="flex items-center gap-3.5 rounded-[22px] bg-white p-4"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-sm font-bold text-[#141414]">
                    {booking?.booking_code ?? '—'}
                  </span>
                  <span className="mt-0.5 block text-xs text-[#8A8A8A]">
                    {schedule?.departure_at ? DATE.format(new Date(schedule.departure_at)) : '—'}
                    {booking ? ` · ${booking.passenger_count} pax` : ''}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="text-sm font-bold tracking-tight text-[#141414]">
                    {PRICE.format(p.amount_cents / 100)}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${chip.cls}`}
                  >
                    {chip.label}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <p className="px-2 text-center text-[11px] text-[#8A8A8A]">
        A comissão nasce quando o cliente embarca (check-in). O apanhado do
        dia fecha às 18h — depois disso a comissão do passeio aparece como a
        receber.
      </p>
    </div>
  );
}
