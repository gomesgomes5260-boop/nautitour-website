import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { isOwnerUser } from '@/lib/admin';
import { getSellerForUser } from '@/lib/staff';
import EditSellerForm, {
  type SellerForEdit,
} from '@/app/admin/vendedores/[id]/EditSellerForm';

export const dynamic = 'force-dynamic';

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Equipe (hub): edição dos vendedores direto do celular — mesmo form e
 * mesmas actions de /admin/vendedores (operador: dados do dia a dia e
 * solicitação de neto; owner: neto direto, role e tudo o mais).
 */
export default async function EquipeHubPage() {
  const admin = createAdminClient();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isOwner = user ? await isOwnerUser(user.id) : false;
  // Autorizar pickup (regra 28/dez): owner, ou operador ele próprio autorizado.
  const mySeller = !isOwner && user ? await getSellerForUser(user.id) : null;
  const canGrantPickup = isOwner || (mySeller?.can_request_pickup ?? false);

  const { data: sellers } = await admin
    .from('sellers')
    .select(
      'id, role, agency_id, full_name, phone, neto_value_cents, pix_key, ref_code, active, can_owe, can_request_pickup'
    )
    .order('active', { ascending: false })
    .order('full_name');

  const list = (sellers ?? []) as SellerForEdit[];
  const agencies = list
    .filter((s) => s.role === 'agency' && s.active)
    .map((s) => ({ id: s.id, full_name: s.full_name }));

  const { data: pendingReqs } = await admin
    .from('seller_neto_requests')
    .select('seller_id, requested_neto_cents, requested_by_name')
    .eq('status', 'pending');
  const pendingBySeller = new Map(
    (pendingReqs ?? []).map((r) => [
      r.seller_id,
      {
        requestedNetoCents: r.requested_neto_cents,
        requestedByName: r.requested_by_name,
      },
    ])
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/vendedor"
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#075A5E] hover:underline"
        >
          <ArrowLeft size={16} aria-hidden /> Início
        </Link>
      </div>

      <div>
        <h1 className="font-display text-xl font-semibold tracking-tight">Equipe</h1>
        <p className="text-sm text-[#8A8A8A]">
          {list.length} cadastrados · toque num nome pra editar
          {isOwner
            ? ''
            : ' (mudança de neto vira solicitação; tipo/role só o admin muda)'}
        </p>
      </div>

      <ul className="space-y-3">
        {list.map((s) => (
          <li key={s.id}>
            <details className="group rounded-xl border border-black/5 bg-white">
              <summary className="flex cursor-pointer items-center justify-between gap-2 px-4 py-3 list-none [&::-webkit-details-marker]:hidden">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold text-[#141414]">
                    {s.full_name}
                  </span>
                  <span className="block text-[11px] text-[#8A8A8A]">
                    {s.role === 'agency' ? 'Agência' : 'Vendedor'}
                    {s.ref_code ? ` · ${s.ref_code}` : ''} · neto{' '}
                    {PRICE.format(s.neto_value_cents / 100)}
                    {pendingBySeller.has(s.id) ? ' · solicitação pendente' : ''}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    s.active
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-black/5 text-[#8A8A8A]'
                  }`}
                >
                  {s.active ? 'Ativo' : 'Inativo'}
                </span>
              </summary>
              <div className="border-t border-black/5 p-2">
                <EditSellerForm
                  seller={s}
                  agencies={agencies.filter((a) => a.id !== s.id)}
                  isOwner={isOwner}
                  canGrantPickup={canGrantPickup}
                  pendingNetoRequest={pendingBySeller.get(s.id) ?? null}
                />
              </div>
            </details>
          </li>
        ))}
      </ul>

      <p className="text-[11px] text-[#8A8A8A]">
        Cadastro de vendedor NOVO continua no painel do site
        (Admin → Vendedores) — aqui é edição.
      </p>
    </div>
  );
}
