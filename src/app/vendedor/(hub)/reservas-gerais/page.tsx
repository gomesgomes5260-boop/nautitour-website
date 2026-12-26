import Link from 'next/link';
import { ArrowLeft, Search } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import Pagination from '@/components/Pagination';
import { paymentSummary } from '@/lib/payment-summary';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 25;

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const DAY = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit' });
const MONTH = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'short' });
const TIME = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
});

// Mesmo esquema de cores do painel (26/dez): confirmada azul, concluída
// verde, cancelada vermelha, reembolsada laranja; PIX expirado sem
// pagamento vira "Não paga" cinza.
const STATUS_CHIP: Record<string, { label: string; cls: string }> = {
  confirmed: { label: 'Confirmada', cls: 'bg-blue-50 text-blue-700' },
  completed: { label: 'Concluída', cls: 'bg-emerald-50 text-emerald-700' },
  pending_payment: { label: 'Pendente', cls: 'bg-amber-50 text-amber-800' },
  cancelled: { label: 'Cancelada', cls: 'bg-red-50 text-red-700' },
  refunded: { label: 'Reembolsada', cls: 'bg-orange-50 text-orange-700' },
};

const FILTERS = [
  { value: '', label: 'Todas' },
  { value: 'confirmed', label: 'Confirmadas' },
  { value: 'pending_payment', label: 'Pendentes' },
  { value: 'completed', label: 'Concluídas' },
  { value: 'cancelled', label: 'Canceladas' },
] as const;

/**
 * Reservas GERAIS do hub (modo admin/operador): todas as reservas — site
 * e vendedores — com busca por código/nome, filtro por status e link pro
 * detalhe (onde o staff registra pagamento na loja e marca o embarque).
 * Gate isAdminUser no layout.
 */
export default async function ReservasGeraisPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; st?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const q = (sp.q ?? '').trim();
  const st = FILTERS.some((f) => f.value === sp.st) ? (sp.st ?? '') : '';

  const admin = createAdminClient();

  let query = admin
    .from('bookings')
    .select(
      `
      id, booking_code, status, passenger_count, total_cents, amount_paid_cents,
      expires_at, created_at,
      schedule:tour_schedules ( departure_at ),
      tour:tours ( name ),
      customer:customers ( full_name ),
      seller:sellers ( full_name ),
      payments:payments ( amount_cents, status )
      `,
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (st)
    query = query.eq(
      'status',
      st as 'confirmed' | 'pending_payment' | 'completed' | 'cancelled' | 'refunded'
    );
  if (q) {
    // Busca por código OU por nome do cliente: resolve os clientes que
    // batem com o termo e inclui os ids no OR (PostgREST não faz ilike
    // em embed sem !inner, que mataria as reservas sem cliente).
    const { data: custs } = await admin
      .from('customers')
      .select('id')
      .ilike('full_name', `%${q}%`)
      .limit(200);
    const ids = (custs ?? []).map((c) => c.id);
    const codeFilter = `booking_code.ilike.%${q}%`;
    query = ids.length
      ? query.or(`${codeFilter},customer_id.in.(${ids.join(',')})`)
      : query.ilike('booking_code', `%${q}%`);
  }

  const { data: bookings, count } = await query;

  type Row = {
    id: string;
    booking_code: string;
    status: string;
    passenger_count: number;
    total_cents: number;
    amount_paid_cents: number | null;
    expires_at: string | null;
    created_at: string;
    schedule: { departure_at: string } | { departure_at: string }[] | null;
    tour: { name: string } | { name: string }[] | null;
    customer: { full_name: string | null } | { full_name: string | null }[] | null;
    seller: { full_name: string } | { full_name: string }[] | null;
    payments: { amount_cents: number; status: string }[] | null;
  };
  const rows = (bookings ?? []) as unknown as Row[];
  const totalItems = count ?? rows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));

  const buildHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (st) params.set('st', st);
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return `/vendedor/reservas-gerais${qs ? `?${qs}` : ''}`;
  };

  return (
    <div className="space-y-4">
      <Link
        href="/vendedor"
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#075A5E] hover:underline"
      >
        <ArrowLeft size={16} aria-hidden /> Início
      </Link>

      <div>
        <h1 className="text-xl font-bold tracking-tight text-[#141414]">Reservas</h1>
        <p className="text-sm text-[#8A8A8A]">
          {totalItems} reserva{totalItems === 1 ? '' : 's'}
          {st ? ` · ${FILTERS.find((f) => f.value === st)?.label.toLowerCase()}` : ''}
          {q ? ` · busca “${q}”` : ''}
        </p>
      </div>

      {/* Busca (GET — funciona sem JS) */}
      <form action="/vendedor/reservas-gerais" className="relative">
        {st && <input type="hidden" name="st" value={st} />}
        <Search
          size={16}
          aria-hidden
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#8A8A8A]"
        />
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Buscar por código ou nome do cliente"
          className="w-full rounded-full border border-black/5 bg-white py-3 pl-11 pr-4 text-sm outline-none focus:border-[#075A5E]"
        />
      </form>

      {/* Filtros de status */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {FILTERS.map((f) => {
          const active = f.value === st;
          const params = new URLSearchParams();
          if (q) params.set('q', q);
          if (f.value) params.set('st', f.value);
          const qs = params.toString();
          return (
            <Link
              key={f.value}
              href={`/vendedor/reservas-gerais${qs ? `?${qs}` : ''}`}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                active ? 'bg-[#075A5E] text-white' : 'bg-white text-[#0B3135] border border-black/5'
              }`}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-[28px] bg-white px-6 py-12 text-center">
          <p className="text-sm font-semibold text-[#141414]">Nenhuma reserva encontrada</p>
          <p className="mt-1 text-xs text-[#8A8A8A]">Tente outra busca ou filtro.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((b) => {
            const schedule = Array.isArray(b.schedule) ? b.schedule[0] : b.schedule;
            const customer = Array.isArray(b.customer) ? b.customer[0] : b.customer;
            const seller = Array.isArray(b.seller) ? b.seller[0] : b.seller;
            const dateRef = schedule?.departure_at ?? b.created_at;
            const d = new Date(dateRef);
            const pay = paymentSummary({
              totalCents: b.total_cents,
              amountPaidCents: b.amount_paid_cents,
              payments: b.payments,
            });
            const neverPaid =
              b.status === 'cancelled' && !!b.expires_at && pay.paidCents === 0;
            const chip = neverPaid
              ? { label: 'Não paga', cls: 'bg-[#EFEFED] text-[#8A8A8A]' }
              : (STATUS_CHIP[b.status] ?? { label: b.status, cls: 'bg-[#EFEFED] text-[#8A8A8A]' });
            const showPartial =
              pay.state === 'partial' &&
              (b.status === 'confirmed' || b.status === 'completed' || b.status === 'pending_payment');
            return (
              <li key={b.id}>
                <Link
                  href={`/vendedor/reservas/${b.booking_code}`}
                  className="flex items-center gap-3.5 rounded-[22px] bg-white p-4 active:scale-[0.99] transition-transform"
                >
                  <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-[14px] bg-[#EFEFED]">
                    <span className="text-lg font-bold leading-none tracking-tight text-[#141414]">
                      {DAY.format(d)}
                    </span>
                    <span className="mt-0.5 text-[10px] font-semibold uppercase text-[#8A8A8A]">
                      {MONTH.format(d).replace('.', '')}
                    </span>
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-[#141414]">
                      {customer?.full_name?.trim() || `Reserva ${b.booking_code}`}
                    </span>
                    <span className="mt-0.5 block text-xs text-[#8A8A8A]">
                      <span className="font-mono">{b.booking_code}</span>
                      {schedule?.departure_at ? ` · saída ${TIME.format(d)}` : ''} ·{' '}
                      {b.passenger_count} pax
                      {seller ? ` · ${seller.full_name.split(' ')[0]}` : ''}
                    </span>
                    {showPartial && (
                      <span className="mt-0.5 block text-[11px] font-semibold text-amber-800">
                        💰 falta {PRICE.format(pay.dueCents / 100)}
                      </span>
                    )}
                  </span>

                  <span className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="text-sm font-bold tracking-tight text-[#141414]">
                      {PRICE.format(b.total_cents / 100)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${chip.cls}`}
                    >
                      {chip.label}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Pagination
        currentPage={page}
        totalPages={totalPages}
        totalItems={totalItems}
        pageSize={PAGE_SIZE}
        buildHref={buildHref}
        itemLabel={{ singular: 'reserva', plural: 'reservas' }}
      />
    </div>
  );
}
