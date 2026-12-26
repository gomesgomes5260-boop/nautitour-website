import Link from 'next/link';
import { Wallet, Send, AlertTriangle } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import KpiCard from '@/components/KpiCard';
import { PAYOUT_METHOD_LABEL, type PayoutMethod } from '@/lib/payout-methods';
import MarkPaidButton from './MarkPaidButton';
import ReceiptButton from './ReceiptButton';
import SettleDebtButton from './SettleDebtButton';

export const dynamic = 'force-dynamic';

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const DATE_TIME = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

const STATUS: Record<string, { label: string; cls: string }> = {
  sent: { label: 'Pago', cls: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
  pending: {
    label: 'A pagar',
    cls: 'bg-amber-50 border-amber-200 text-amber-800',
  },
  failed: {
    label: 'Falhou',
    cls: 'bg-[var(--color-red-50)] border-[var(--color-red-100)] text-[var(--color-red-900)]',
  },
  skipped: {
    label: 'Sem comissão',
    cls: 'bg-[var(--color-charcoal-50)] border-[var(--color-charcoal-200)] text-[var(--color-charcoal-500)]',
  },
};

export default async function AdminComissoesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const sp = await searchParams;
  // Sanitiza metacaracteres do PostgREST antes do ilike (mesmo cuidado da
  // busca de /admin/clientes).
  const q = (sp.q ?? '').replace(/[,()*.:\\%]/g, ' ').trim().slice(0, 80);

  const admin = createAdminClient();
  let query = admin
    .from('seller_payouts')
    .select(
      `
      id, amount_cents, status, e2e_id, error, sent_at, created_at, pix_key,
      receipt_path, paid_method,
      seller:sellers!inner ( full_name, pix_key ),
      booking:bookings ( booking_code )
      `
    )
    .order('created_at', { ascending: false })
    .limit(200);
  if (q) {
    query = query.ilike('seller.full_name', `%${q}%`);
  }
  // Dívidas de vendedores (pagamento misto acima da comissão, migration 052):
  // registradas no 1º check-in; o acerto é manual aqui.
  let debtQuery = admin
    .from('seller_debts')
    .select(
      `
      id, amount_cents, status, settled_at, created_at,
      seller:sellers!inner ( full_name ),
      booking:bookings ( booking_code )
      `
    )
    .order('created_at', { ascending: false })
    .limit(100);
  if (q) {
    debtQuery = debtQuery.ilike('seller.full_name', `%${q}%`);
  }

  const [{ data: payouts }, { data: debts }] = await Promise.all([query, debtQuery]);

  type Row = {
    id: string;
    amount_cents: number;
    status: string;
    e2e_id: string | null;
    error: string | null;
    sent_at: string | null;
    created_at: string;
    pix_key: string | null;
    receipt_path: string | null;
    paid_method: string | null;
    seller:
      | { full_name: string; pix_key: string | null }
      | { full_name: string; pix_key: string | null }[]
      | null;
    booking: { booking_code: string } | { booking_code: string }[] | null;
  };
  const rows = (payouts ?? []) as unknown as Row[];

  type DebtRow = {
    id: string;
    amount_cents: number;
    status: string;
    settled_at: string | null;
    created_at: string;
    seller: { full_name: string } | { full_name: string }[] | null;
    booking: { booking_code: string } | { booking_code: string }[] | null;
  };
  const debtRows = (debts ?? []) as unknown as DebtRow[];
  const pendingDebts = debtRows.filter((d) => d.status === 'pending');
  const pendingDebtTotal = pendingDebts.reduce((acc, d) => acc + d.amount_cents, 0);

  const sentTotal = rows
    .filter((r) => r.status === 'sent')
    .reduce((acc, r) => acc + r.amount_cents, 0);
  const pendingCount = rows.filter((r) => r.status === 'pending').length;
  const failedCount = rows.filter((r) => r.status === 'failed').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--color-charcoal-900)]">Comissões</h1>
        <p className="text-sm text-[var(--color-charcoal-500)] mt-1">
          Comissão registrada automaticamente no primeiro check-in de cada
          reserva de vendedor. <strong>O pagamento é manual</strong>: pague por
          fora (PIX pela chave do vendedor, dinheiro, cartão…), escolha a forma
          e marque como pago aqui.
        </p>
      </div>

      <form className="flex items-center gap-2">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Buscar vendedor…"
          className="w-full max-w-xs border border-[var(--color-charcoal-200)] rounded-full px-4 py-2 text-sm text-[var(--color-charcoal-900)] focus:outline-none focus:border-[var(--color-red-600)] focus:ring-2 focus:ring-[var(--color-red-100)] transition-colors"
        />
        <button
          type="submit"
          className="bg-[var(--color-red-600)] hover:bg-[var(--color-red-700)] text-white text-sm font-semibold px-4 py-2 rounded-full transition-colors"
        >
          Buscar
        </button>
        {q && (
          <Link
            href="/admin/comissoes"
            className="text-xs text-[var(--color-charcoal-500)] hover:underline"
          >
            limpar
          </Link>
        )}
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          Icon={Send}
          label="Comissão paga"
          value={PRICE.format(sentTotal / 100)}
          sub="últimos 200 registros"
        />
        <KpiCard Icon={Wallet} label="A pagar" value={String(pendingCount)} />
        <KpiCard
          Icon={AlertTriangle}
          label="Falharam"
          value={String(failedCount)}
          iconTone={failedCount > 0 ? 'bg-[var(--color-red-50)] text-[var(--color-red-600)]' : undefined}
        />
      </div>

      <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[var(--color-charcoal-50)] text-left text-[10px] uppercase tracking-[0.12em] text-[var(--color-charcoal-500)]">
              <tr>
                <th className="px-4 py-3 font-bold">Reserva</th>
                <th className="px-4 py-3 font-bold">Vendedor</th>
                <th className="px-4 py-3 font-bold">Valor</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold">Quando</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[var(--color-charcoal-500)]">
                    Nenhum payout ainda — eles aparecem após o primeiro
                    check-in de reservas de vendedor.
                  </td>
                </tr>
              )}
              {rows.map((r) => {
                const seller = Array.isArray(r.seller) ? r.seller[0] : r.seller;
                const booking = Array.isArray(r.booking) ? r.booking[0] : r.booking;
                const st = STATUS[r.status] ?? STATUS.skipped;
                const payKey = seller?.pix_key ?? r.pix_key;
                return (
                  <tr key={r.id} className="border-t border-[var(--color-charcoal-100)]">
                    <td className="px-4 py-3">
                      {booking ? (
                        <Link
                          href={`/admin/reservas/${booking.booking_code}`}
                          className="font-mono text-xs font-semibold text-[var(--color-red-600)] hover:underline"
                        >
                          {booking.booking_code}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-[var(--color-charcoal-900)]">
                      {seller?.full_name ?? '—'}
                      {payKey && (r.status === 'pending' || r.status === 'failed') && (
                        <span className="block font-mono text-[11px] text-[var(--color-charcoal-500)]">
                          PIX: {payKey}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[var(--color-charcoal-900)]">
                      {PRICE.format(r.amount_cents / 100)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>
                        {st.label}
                        {r.status === 'sent' && r.paid_method && (
                          <> · {PAYOUT_METHOD_LABEL[r.paid_method as PayoutMethod] ?? r.paid_method}</>
                        )}
                      </span>
                      {r.error && (r.status === 'failed' || r.status === 'pending') && (
                        <span className="block text-[11px] text-[var(--color-charcoal-500)] mt-1 max-w-[260px] truncate">
                          {r.error}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--color-charcoal-500)]">
                      {DATE_TIME.format(new Date(r.sent_at ?? r.created_at))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex flex-col items-end gap-1.5">
                        {(r.status === 'failed' || r.status === 'pending') &&
                          r.amount_cents > 0 && (
                            <MarkPaidButton
                              payoutId={r.id}
                              sellerName={seller?.full_name ?? 'vendedor'}
                              amountLabel={PRICE.format(r.amount_cents / 100)}
                            />
                          )}
                        {(r.status === 'sent' || r.receipt_path) && (
                          <ReceiptButton payoutId={r.id} hasReceipt={!!r.receipt_path} />
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {debtRows.length > 0 && (
        <div className="space-y-3">
          <div>
            <h2 className="text-base font-bold text-[var(--color-charcoal-900)]">
              Dívidas de vendedores
            </h2>
            <p className="text-sm text-[var(--color-charcoal-500)] mt-0.5">
              Vendas em que o vendedor recebeu na mão <strong>acima da
              comissão</strong> (autorização “pode ficar devendo”). A diferença
              entra aqui no 1º check-in; quando ele devolver, marque como
              acertada.
              {pendingDebts.length > 0 && (
                <>
                  {' '}
                  Em aberto:{' '}
                  <strong className="text-[var(--color-charcoal-900)]">
                    {PRICE.format(pendingDebtTotal / 100)}
                  </strong>{' '}
                  ({pendingDebts.length} reserva{pendingDebts.length === 1 ? '' : 's'}).
                </>
              )}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--color-charcoal-50)] text-left text-[10px] uppercase tracking-[0.12em] text-[var(--color-charcoal-500)]">
                  <tr>
                    <th className="px-4 py-3 font-bold">Reserva</th>
                    <th className="px-4 py-3 font-bold">Vendedor</th>
                    <th className="px-4 py-3 font-bold">Deve</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    <th className="px-4 py-3 font-bold">Quando</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {debtRows.map((d) => {
                    const seller = Array.isArray(d.seller) ? d.seller[0] : d.seller;
                    const booking = Array.isArray(d.booking) ? d.booking[0] : d.booking;
                    const open = d.status === 'pending';
                    return (
                      <tr key={d.id} className="border-t border-[var(--color-charcoal-100)]">
                        <td className="px-4 py-3">
                          {booking ? (
                            <Link
                              href={`/admin/reservas/${booking.booking_code}`}
                              className="font-mono text-xs font-semibold text-[var(--color-red-600)] hover:underline"
                            >
                              {booking.booking_code}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 text-[var(--color-charcoal-900)]">
                          {seller?.full_name ?? '—'}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[var(--color-charcoal-900)]">
                          {PRICE.format(d.amount_cents / 100)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              open
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            }`}
                          >
                            {open ? 'Em aberto' : 'Acertada'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--color-charcoal-500)]">
                          {DATE_TIME.format(new Date(d.settled_at ?? d.created_at))}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {open && (
                            <SettleDebtButton
                              debtId={d.id}
                              sellerName={seller?.full_name ?? 'vendedor'}
                              amountLabel={PRICE.format(d.amount_cents / 100)}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
