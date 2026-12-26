import Link from 'next/link';
import { ClipboardCheck, Hourglass } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { isOwnerUser } from '@/lib/admin';
import KpiCard from '@/components/KpiCard';
import DecisionButtons from './DecisionButtons';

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

type RequestRow = {
  id: string;
  seller_id: string;
  requested_by_name: string;
  current_neto_cents: number;
  requested_neto_cents: number;
  reason: string | null;
  status: string;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
  seller: { full_name: string } | { full_name: string }[] | null;
};

function sellerName(r: RequestRow): string {
  const s = Array.isArray(r.seller) ? r.seller[0] : r.seller;
  return s?.full_name ?? '—';
}

/**
 * Aba de aprovações do admin (migration 053). Hoje cobre mudanças de VALOR
 * NETO: o operador solicita (no editor do vendedor) e SÓ o owner aprova ou
 * recusa aqui. Nenhum neto muda sem autorização do admin.
 */
export default async function AdminAprovacoesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isOwner = user ? await isOwnerUser(user.id) : false;

  const admin = createAdminClient();
  const { data } = await admin
    .from('seller_neto_requests')
    .select(
      `
      id, seller_id, requested_by_name, current_neto_cents,
      requested_neto_cents, reason, status, decided_by_name, decided_at,
      decision_note, created_at,
      seller:sellers ( full_name )
      `
    )
    .order('created_at', { ascending: false })
    .limit(100);

  const rows = (data ?? []) as unknown as RequestRow[];
  const pendings = rows.filter((r) => r.status === 'pending');
  const decided = rows.filter((r) => r.status !== 'pending');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--color-charcoal-900)]">Aprovações</h1>
        <p className="text-sm text-[var(--color-charcoal-500)] mt-1">
          Mudanças de <strong>valor neto</strong> solicitadas pelos operadores.
          Nada muda sem a aprovação do admin
          {!isOwner && ' — você pode acompanhar o status aqui'}.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
        <KpiCard
          Icon={Hourglass}
          label="Aguardando aprovação"
          value={String(pendings.length)}
          iconTone={pendings.length > 0 ? 'bg-amber-50 text-amber-700' : undefined}
        />
        <KpiCard
          Icon={ClipboardCheck}
          label="Decididas (últimas 100)"
          value={String(decided.length)}
        />
      </div>

      {/* Pendentes */}
      <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white overflow-hidden">
        <div className="px-4 pt-4">
          <h2 className="text-sm font-bold text-[var(--color-charcoal-900)]">
            Pendentes
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[var(--color-charcoal-50)] text-left text-[10px] uppercase tracking-[0.12em] text-[var(--color-charcoal-500)]">
              <tr>
                <th className="px-4 py-3 font-bold">Vendedor</th>
                <th className="px-4 py-3 font-bold">Mudança de neto</th>
                <th className="px-4 py-3 font-bold">Quem pediu</th>
                <th className="px-4 py-3 font-bold">Quando</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {pendings.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[var(--color-charcoal-500)]">
                    Nenhuma solicitação pendente. Elas nascem quando um
                    operador salva um neto diferente no detalhe do vendedor.
                  </td>
                </tr>
              )}
              {pendings.map((r) => {
                const fromLabel = PRICE.format(r.current_neto_cents / 100);
                const toLabel = PRICE.format(r.requested_neto_cents / 100);
                return (
                  <tr key={r.id} className="border-t border-[var(--color-charcoal-100)]">
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/vendedores/${r.seller_id}`}
                        className="font-semibold text-[var(--color-red-600)] hover:underline"
                      >
                        {sellerName(r)}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-semibold text-[var(--color-charcoal-900)] whitespace-nowrap">
                      {fromLabel} <span className="text-[var(--color-charcoal-400)]">→</span>{' '}
                      {toLabel}
                      {r.reason && (
                        <span className="block text-[11px] font-normal text-[var(--color-charcoal-500)] max-w-[260px] truncate">
                          {r.reason}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[var(--color-charcoal-700)]">
                      {r.requested_by_name}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--color-charcoal-500)]">
                      {DATE_TIME.format(new Date(r.created_at))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isOwner ? (
                        <DecisionButtons
                          requestId={r.id}
                          sellerName={sellerName(r)}
                          fromLabel={fromLabel}
                          toLabel={toLabel}
                        />
                      ) : (
                        <span className="inline-block rounded-full border bg-amber-50 border-amber-200 text-amber-800 px-2.5 py-0.5 text-xs font-semibold">
                          Aguardando admin
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Histórico */}
      {decided.length > 0 && (
        <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white overflow-hidden">
          <div className="px-4 pt-4">
            <h2 className="text-sm font-bold text-[var(--color-charcoal-900)]">
              Histórico
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-charcoal-50)] text-left text-[10px] uppercase tracking-[0.12em] text-[var(--color-charcoal-500)]">
                <tr>
                  <th className="px-4 py-3 font-bold">Vendedor</th>
                  <th className="px-4 py-3 font-bold">Mudança de neto</th>
                  <th className="px-4 py-3 font-bold">Quem pediu</th>
                  <th className="px-4 py-3 font-bold">Decisão</th>
                  <th className="px-4 py-3 font-bold">Quando</th>
                </tr>
              </thead>
              <tbody>
                {decided.map((r) => (
                  <tr key={r.id} className="border-t border-[var(--color-charcoal-100)]">
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/vendedores/${r.seller_id}`}
                        className="font-semibold text-[var(--color-red-600)] hover:underline"
                      >
                        {sellerName(r)}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-[var(--color-charcoal-900)] whitespace-nowrap">
                      {PRICE.format(r.current_neto_cents / 100)}{' '}
                      <span className="text-[var(--color-charcoal-400)]">→</span>{' '}
                      {PRICE.format(r.requested_neto_cents / 100)}
                    </td>
                    <td className="px-4 py-3 text-[var(--color-charcoal-700)]">
                      {r.requested_by_name}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          r.status === 'approved'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-[var(--color-red-50)] border-[var(--color-red-100)] text-[var(--color-red-900)]'
                        }`}
                      >
                        {r.status === 'approved' ? 'Aprovada' : 'Recusada'}
                      </span>
                      {r.decided_by_name && (
                        <span className="block text-[11px] text-[var(--color-charcoal-500)] mt-1">
                          por {r.decided_by_name}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--color-charcoal-500)]">
                      {DATE_TIME.format(new Date(r.decided_at ?? r.created_at))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
