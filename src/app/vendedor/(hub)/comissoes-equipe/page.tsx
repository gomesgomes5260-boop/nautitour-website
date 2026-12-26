import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import MarkPaidButton from '@/app/admin/comissoes/MarkPaidButton';
import SettleDebtButton from '@/app/admin/comissoes/SettleDebtButton';
import ReceiptButton from '@/app/admin/comissoes/ReceiptButton';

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
 * Comissões da equipe (hub, modo GESTÃO — admin/operador): versão mobile
 * de /admin/comissoes, com as mesmas actions — marcar como paga,
 * comprovante e acerto de dívidas. NÃO confundir com /vendedor/comissoes,
 * que é a visão do PRÓPRIO vendedor sobre as comissões dele.
 */
export default async function ComissoesEquipeHubPage() {
  const admin = createAdminClient();

  const [{ data: payouts }, { data: debts }] = await Promise.all([
    admin
      .from('seller_payouts')
      .select(
        `
        id, amount_cents, status, sent_at, created_at, receipt_path, paid_method,
        seller:sellers!inner ( full_name, pix_key ),
        booking:bookings ( booking_code )
        `
      )
      .order('created_at', { ascending: false })
      .limit(100),
    admin
      .from('seller_debts')
      .select(
        `
        id, amount_cents, status, created_at,
        seller:sellers!inner ( full_name ),
        booking:bookings ( booking_code )
        `
      )
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  type Row = {
    id: string;
    amount_cents: number;
    status: string;
    sent_at: string | null;
    created_at: string;
    receipt_path: string | null;
    paid_method: string | null;
    seller:
      | { full_name: string; pix_key: string | null }
      | { full_name: string; pix_key: string | null }[]
      | null;
    booking: { booking_code: string } | { booking_code: string }[] | null;
  };
  type Debt = {
    id: string;
    amount_cents: number;
    status: string;
    created_at: string;
    seller: { full_name: string } | { full_name: string }[] | null;
    booking: { booking_code: string } | { booking_code: string }[] | null;
  };
  const rows = (payouts ?? []) as unknown as Row[];
  const debtRows = (debts ?? []) as unknown as Debt[];
  const pending = rows.filter((r) => r.status === 'pending');
  const done = rows.filter((r) => r.status !== 'pending').slice(0, 30);

  const first = <T,>(v: T | T[] | null): T | null =>
    Array.isArray(v) ? (v[0] ?? null) : v;

  const Card = ({ r, showActions }: { r: Row; showActions: boolean }) => {
    const seller = first(r.seller);
    const booking = first(r.booking);
    return (
      <li className="rounded-xl border border-black/5 bg-white px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-[#141414] truncate">
            {seller?.full_name ?? '—'}
          </p>
          <p className="shrink-0 text-sm font-black text-[#075A5E]">
            {PRICE.format(r.amount_cents / 100)}
          </p>
        </div>
        <p className="text-[11px] text-[#8A8A8A] mt-0.5">
          {booking?.booking_code ?? '—'} · {WHEN.format(new Date(r.created_at))}
          {seller?.pix_key ? ` · PIX: ${seller.pix_key}` : ''}
          {r.status !== 'pending'
            ? ` · paga${r.paid_method ? ` (${r.paid_method})` : ''}${
                r.sent_at ? ` em ${WHEN.format(new Date(r.sent_at))}` : ''
              }`
            : ''}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {showActions ? (
            <MarkPaidButton
              payoutId={r.id}
              sellerName={seller?.full_name ?? '—'}
              amountLabel={PRICE.format(r.amount_cents / 100)}
            />
          ) : (
            <ReceiptButton payoutId={r.id} hasReceipt={!!r.receipt_path} />
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-5">
      <Link
        href="/vendedor"
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#075A5E] hover:underline"
      >
        <ArrowLeft size={16} aria-hidden /> Início
      </Link>

      <div>
        <h1 className="font-display text-xl font-semibold tracking-tight">
          Comissões da equipe
        </h1>
        <p className="text-sm text-[#8A8A8A]">
          {pending.length} pendente{pending.length === 1 ? '' : 's'} ·{' '}
          {PRICE.format(pending.reduce((s, r) => s + r.amount_cents, 0) / 100)} a pagar
        </p>
      </div>

      {debtRows.length > 0 && (
        <section>
          <p className="px-1 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#C00010]">
            Dívidas de vendedores
          </p>
          <ul className="space-y-3">
            {debtRows.map((d) => {
              const seller = first(d.seller);
              const booking = first(d.booking);
              return (
                <li
                  key={d.id}
                  className="rounded-xl border border-black/5 bg-white px-4 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[#141414] truncate">
                      {seller?.full_name ?? '—'}
                    </p>
                    <p className="shrink-0 text-sm font-black text-[#C00010]">
                      {PRICE.format(d.amount_cents / 100)}
                    </p>
                  </div>
                  <p className="text-[11px] text-[#8A8A8A] mt-0.5">
                    {booking?.booking_code ?? '—'} · deve à loja ·{' '}
                    {WHEN.format(new Date(d.created_at))}
                  </p>
                  <div className="mt-2">
                    <SettleDebtButton
                      debtId={d.id}
                      sellerName={seller?.full_name ?? '—'}
                      amountLabel={PRICE.format(d.amount_cents / 100)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <p className="px-1 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#075A5E]">
          Pendentes
        </p>
        {pending.length === 0 ? (
          <p className="rounded-xl border border-black/5 bg-white px-4 py-5 text-center text-sm text-[#8A8A8A]">
            Nenhuma comissão pendente. 🎉
          </p>
        ) : (
          <ul className="space-y-3">
            {pending.map((r) => (
              <Card key={r.id} r={r} showActions />
            ))}
          </ul>
        )}
      </section>

      {done.length > 0 && (
        <section>
          <p className="px-1 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#8A8A8A]">
            Pagas recentes
          </p>
          <ul className="space-y-3">
            {done.map((r) => (
              <Card key={r.id} r={r} showActions={false} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
