import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import Pagination from '@/components/Pagination';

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

const STATUS_CHIP: Record<string, { label: string; cls: string }> = {
  confirmed: { label: 'Confirmada', cls: 'bg-[rgba(32,192,152,0.14)] text-[#0E8A66]' },
  completed: { label: 'Embarcada', cls: 'bg-[rgba(9,149,156,0.14)] text-[#075A5E]' },
  pending_payment: {
    label: 'Aguardando pagamento',
    cls: 'bg-[rgba(200,146,27,0.13)] text-[#8A5F14]',
  },
  cancelled: { label: 'Cancelada', cls: 'bg-[#EFEFED] text-[#8A8A8A]' },
  refunded: { label: 'Reembolsada', cls: 'bg-[#EFEFED] text-[#8A8A8A]' },
};

export default async function VendedorReservasPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);

  // Client user-scoped: RLS limita às reservas do vendedor/agência.
  const supabase = await createClient();
  const { data: bookings, count } = await supabase
    .from('bookings')
    .select(
      'id, booking_code, status, passenger_count, total_cents, amount_paid_cents, created_at, schedule:tour_schedules ( departure_at ), tour:tours ( name ), passengers:booking_passengers ( full_name, is_placeholder )',
      { count: 'exact' }
    )
    .not('seller_id', 'is', null)
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  type Row = {
    id: string;
    booking_code: string;
    status: string;
    passenger_count: number;
    total_cents: number;
    amount_paid_cents: number;
    created_at: string;
    schedule: { departure_at: string } | { departure_at: string }[] | null;
    tour: { name: string } | { name: string }[] | null;
    passengers: { full_name: string; is_placeholder: boolean }[] | null;
  };
  const rows = (bookings ?? []) as unknown as Row[];
  const totalItems = count ?? rows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <h1 className="pt-1 text-xl font-bold tracking-tight text-[#141414]">Minhas vendas</h1>

      {rows.length === 0 ? (
        <div className="rounded-[28px] bg-white px-6 py-12 text-center">
          <p className="text-sm font-semibold text-[#141414]">Nenhuma venda ainda</p>
          <p className="mt-1 text-xs text-[#8A8A8A]">
            Toque no botão vermelho pra lançar sua primeira venda.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((b) => {
            const schedule = Array.isArray(b.schedule) ? b.schedule[0] : b.schedule;
            const dateRef = schedule?.departure_at ?? b.created_at;
            const d = new Date(dateRef);
            const chip = STATUS_CHIP[b.status] ?? {
              label: b.status,
              cls: 'bg-[#EFEFED] text-[#8A8A8A]',
            };
            const cliente =
              b.passengers?.find((p) => !p.is_placeholder)?.full_name?.trim() ||
              `Reserva ${b.booking_code}`;
            const hasPendingNames =
              b.status !== 'cancelled' &&
              b.status !== 'refunded' &&
              (b.passengers ?? []).some((p) => p.is_placeholder);
            const detail = schedule?.departure_at
              ? `Saída ${TIME.format(d)} · ${b.passenger_count} pax`
              : `${b.passenger_count} pax`;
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
                      {cliente}
                    </span>
                    <span className="mt-0.5 block text-xs text-[#8A8A8A]">{detail}</span>
                  </span>

                  <span className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="text-sm font-bold tracking-tight text-[#141414]">
                      {PRICE.format(b.total_cents / 100)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${chip.cls}`}
                    >
                      {chip.label}
                    </span>
                    {hasPendingNames && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        nomes pendentes
                      </span>
                    )}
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
        buildHref={(p) => `/vendedor/reservas?page=${p}`}
        itemLabel={{ singular: 'venda', plural: 'vendas' }}
      />
    </div>
  );
}
