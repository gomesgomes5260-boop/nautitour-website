import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import SettleDebtButton from '@/app/admin/comissoes/SettleDebtButton';

export const dynamic = 'force-dynamic';

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const WHEN = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Devedores (hub, admin/operador): saldo devedor dos vendedores com a
 * loja — gerado quando um vendedor autorizado (can_owe) recebe na mão
 * mais que a comissão. Agrupado por vendedor, com acerto por dívida
 * (mesma action do painel). Pedido do dono, 28/dez.
 */
export default async function DevedoresHubPage() {
  const admin = createAdminClient();
  const { data } = await admin
    .from('seller_debts')
    .select(
      `
      id, amount_cents, created_at,
      seller:sellers!inner ( id, full_name, pix_key ),
      booking:bookings ( booking_code )
      `
    )
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(200);

  type Row = {
    id: string;
    amount_cents: number;
    created_at: string;
    seller:
      | { id: string; full_name: string; pix_key: string | null }
      | { id: string; full_name: string; pix_key: string | null }[]
      | null;
    booking: { booking_code: string } | { booking_code: string }[] | null;
  };
  const first = <T,>(v: T | T[] | null): T | null =>
    Array.isArray(v) ? (v[0] ?? null) : v;
  const rows = ((data ?? []) as unknown as Row[]).map((r) => ({
    ...r,
    sellerJ: first(r.seller),
    bookingJ: first(r.booking),
  }));

  // Agrupa por vendedor, maior saldo primeiro.
  const groups = new Map<string, { name: string; total: number; debts: typeof rows }>();
  for (const r of rows) {
    const key = r.sellerJ?.id ?? '—';
    const g = groups.get(key) ?? {
      name: r.sellerJ?.full_name ?? '—',
      total: 0,
      debts: [] as typeof rows,
    };
    g.total += r.amount_cents;
    g.debts.push(r);
    groups.set(key, g);
  }
  const ordered = [...groups.values()].sort((a, b) => b.total - a.total);
  const grandTotal = rows.reduce((s, r) => s + r.amount_cents, 0);

  return (
    <div className="space-y-5">
      <Link
        href="/vendedor"
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#075A5E] hover:underline"
      >
        <ArrowLeft size={16} aria-hidden /> Início
      </Link>

      <div>
        <h1 className="font-display text-xl font-semibold tracking-tight">Devedores</h1>
        <p className="text-sm text-[#8A8A8A]">
          {rows.length === 0
            ? 'Nenhum saldo devedor pendente. 🎉'
            : `${ordered.length} vendedor${ordered.length === 1 ? '' : 'es'} devendo · total ${PRICE.format(grandTotal / 100)}`}
        </p>
      </div>

      {ordered.map((g) => (
        <section key={g.name}>
          <div className="flex items-center justify-between px-1 pb-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#C00010]">
              {g.name}
            </p>
            <p className="text-sm font-black text-[#C00010]">
              {PRICE.format(g.total / 100)}
            </p>
          </div>
          <ul className="space-y-3">
            {g.debts.map((d) => (
              <li
                key={d.id}
                className="rounded-xl border border-black/5 bg-white px-4 py-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-[#8A8A8A]">
                    {d.bookingJ?.booking_code ?? '—'} ·{' '}
                    {WHEN.format(new Date(d.created_at))}
                  </p>
                  <p className="shrink-0 text-sm font-black text-[#C00010]">
                    {PRICE.format(d.amount_cents / 100)}
                  </p>
                </div>
                <div className="mt-2">
                  <SettleDebtButton
                    debtId={d.id}
                    sellerName={g.name}
                    amountLabel={PRICE.format(d.amount_cents / 100)}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="text-[11px] text-[#8A8A8A] leading-relaxed">
        Saldo devedor nasce quando um vendedor autorizado recebe na mão mais
        que a comissão dele — a diferença fica devendo à loja. &quot;Acertar&quot;
        marca a dívida como quitada.
      </p>
    </div>
  );
}
