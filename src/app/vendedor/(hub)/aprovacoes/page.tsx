import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { isOwnerUser } from '@/lib/admin';
import DecisionButtons from '@/app/admin/aprovacoes/DecisionButtons';

export const dynamic = 'force-dynamic';

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const DATE_TIME = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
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
  created_at: string;
  seller: { full_name: string } | { full_name: string }[] | null;
};

function sellerName(r: RequestRow): string {
  const s = Array.isArray(r.seller) ? r.seller[0] : r.seller;
  return s?.full_name ?? '—';
}

/**
 * Aprovações no MODO ADMIN do hub: mesmas solicitações de mudança de neto da
 * aba /admin/aprovacoes (migration 053), em formato mobile. Operador vê o
 * status; só o owner decide (a action decideNetoRequestAction tem gate
 * isOwnerUser redundante no servidor).
 */
export default async function HubAprovacoesPage() {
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
      created_at,
      seller:sellers ( full_name )
      `
    )
    .order('created_at', { ascending: false })
    .limit(50);

  const rows = (data ?? []) as unknown as RequestRow[];
  const pendings = rows.filter((r) => r.status === 'pending');
  const decided = rows.filter((r) => r.status !== 'pending').slice(0, 15);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Aprovações</h1>
        <p className="text-sm text-[#8A8A8A] mt-1">
          Mudanças de <strong>valor neto</strong> pedidas pelos operadores.
          Nada muda sem a aprovação do admin.
        </p>
      </div>

      <div>
        <h2 className="text-sm font-bold uppercase tracking-wide text-[#404040] mb-2">
          Pendentes ({pendings.length})
        </h2>
        {pendings.length === 0 ? (
          <p className="text-sm text-[#8A8A8A] bg-white rounded-xl border border-black/5 px-4 py-5 text-center">
            Nenhuma solicitação pendente.
          </p>
        ) : (
          <ul className="space-y-3">
            {pendings.map((r) => {
              const fromLabel = PRICE.format(r.current_neto_cents / 100);
              const toLabel = PRICE.format(r.requested_neto_cents / 100);
              return (
                <li key={r.id} className="bg-white rounded-xl border border-black/5 px-4 py-3">
                  <p className="font-semibold text-sm">{sellerName(r)}</p>
                  <p className="text-sm mt-0.5">
                    {fromLabel} <span className="text-[#8A8A8A]">→</span>{' '}
                    <strong>{toLabel}</strong>
                  </p>
                  {r.reason && (
                    <p className="text-xs text-[#8A8A8A] mt-1">{r.reason}</p>
                  )}
                  <p className="text-xs text-[#8A8A8A] mt-1">
                    Pedido por {r.requested_by_name} ·{' '}
                    {DATE_TIME.format(new Date(r.created_at))}
                  </p>
                  <div className="mt-2">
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
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {decided.length > 0 && (
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide text-[#404040] mb-2">
            Histórico
          </h2>
          <ul className="space-y-2">
            {decided.map((r) => (
              <li
                key={r.id}
                className="bg-white rounded-xl border border-black/5 px-4 py-3 flex items-start justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold">{sellerName(r)}</p>
                  <p className="text-xs text-[#8A8A8A] mt-0.5">
                    {PRICE.format(r.current_neto_cents / 100)} →{' '}
                    {PRICE.format(r.requested_neto_cents / 100)} · por{' '}
                    {r.requested_by_name}
                  </p>
                  {r.decided_by_name && (
                    <p className="text-xs text-[#8A8A8A]">
                      Decisão de {r.decided_by_name} ·{' '}
                      {DATE_TIME.format(new Date(r.decided_at ?? r.created_at))}
                    </p>
                  )}
                </div>
                <span
                  className={`shrink-0 inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    r.status === 'approved'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {r.status === 'approved' ? 'Aprovada' : 'Recusada'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
