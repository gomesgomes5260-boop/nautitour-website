import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { isOwnerUser } from '@/lib/admin';
import { getSellerForUser } from '@/lib/staff';
import EditSellerForm, {
  type SellerForEdit,
} from '@/app/admin/vendedores/[id]/EditSellerForm';
import { NewSailorForm, RemoveSailorButton } from './SailorForms';

export const dynamic = 'force-dynamic';

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

type Tab = 'operadores' | 'vendedores' | 'marinheiros';

/** Nome/e-mail da conta de auth (best-effort). */
async function authInfo(userId: string): Promise<{ name: string; email: string | null }> {
  try {
    const c = createAdminClient();
    const { data } = await c.auth.admin.getUserById(userId);
    const meta = data?.user?.user_metadata as { full_name?: string } | undefined;
    return {
      name: meta?.full_name?.trim() || data?.user?.email || '—',
      email: data?.user?.email ?? null,
    };
  } catch {
    return { name: '—', email: null };
  }
}

/**
 * Usuários (hub, admin/operador — pedido do dono 28/dez): gerenciamento em
 * abas de Operadores, Vendedores e Marinheiros, com permissões em toggle
 * estilo iPhone (no EditSellerForm).
 */
export default async function UsuariosHubPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const sp = await searchParams;
  const tab: Tab =
    sp.t === 'operadores' || sp.t === 'marinheiros' ? sp.t : 'vendedores';

  const admin = createAdminClient();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isOwner = user ? await isOwnerUser(user.id) : false;
  const mySeller = !isOwner && user ? await getSellerForUser(user.id) : null;
  const canGrantPickup = isOwner || (mySeller?.can_request_pickup ?? false);

  // ===== dados por aba =====
  const { data: adminRows } = await admin
    .from('admins')
    .select('user_id, role, created_at')
    .order('created_at');
  const staff = (adminRows ?? []).filter((a) => a.role !== 'sailor');
  const sailors = (adminRows ?? []).filter((a) => a.role === 'sailor');

  const { data: sellersData } = await admin
    .from('sellers')
    .select(
      'id, user_id, role, agency_id, full_name, phone, neto_value_cents, pix_key, ref_code, active, can_owe, can_request_pickup'
    )
    .order('active', { ascending: false })
    .order('full_name');
  const sellers = (sellersData ?? []) as (SellerForEdit & { user_id: string })[];
  const sellerByUser = new Map(sellers.map((s) => [s.user_id, s]));

  const { data: pendingReqs } = await admin
    .from('seller_neto_requests')
    .select('seller_id, requested_neto_cents, requested_by_name')
    .eq('status', 'pending');
  const pendingBySeller = new Map(
    (pendingReqs ?? []).map((r) => [
      r.seller_id,
      { requestedNetoCents: r.requested_neto_cents, requestedByName: r.requested_by_name },
    ])
  );

  const agencies = sellers
    .filter((s) => s.role === 'agency' && s.active)
    .map((s) => ({ id: s.id, full_name: s.full_name }));

  const staffInfo = await Promise.all(
    (tab === 'operadores' ? staff : []).map(async (a) => ({
      ...a,
      info: await authInfo(a.user_id),
      seller: sellerByUser.get(a.user_id) ?? null,
    }))
  );
  const sailorInfo = await Promise.all(
    (tab === 'marinheiros' ? sailors : []).map(async (a) => ({
      ...a,
      info: await authInfo(a.user_id),
    }))
  );

  const tabs: Array<{ t: Tab; label: string }> = [
    { t: 'operadores', label: 'Operadores' },
    { t: 'vendedores', label: 'Vendedores' },
    { t: 'marinheiros', label: 'Marinheiros' },
  ];

  return (
    <div className="space-y-5">
      <Link
        href="/vendedor"
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#075A5E] hover:underline"
      >
        <ArrowLeft size={16} aria-hidden /> Início
      </Link>

      <div>
        <h1 className="font-display text-xl font-semibold tracking-tight">Usuários</h1>
        <p className="text-sm text-[#8A8A8A]">
          operadores, vendedores e marinheiros da equipe
        </p>
      </div>

      <div className="flex gap-2">
        {tabs.map(({ t, label }) => (
          <Link
            key={t}
            href={`/vendedor/usuarios?t=${t}`}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
              tab === t
                ? 'bg-[#0B3135] text-[#E9E6DF]'
                : 'bg-white text-[#8A8A8A] hover:text-[#141414]'
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      {tab === 'operadores' && (
        <div className="space-y-3">
          <ul className="space-y-3">
            {staffInfo.map((a) => (
              <li key={a.user_id} className="rounded-xl border border-black/5 bg-white px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-[#141414]">
                      {a.info.name}
                    </span>
                    {a.info.email && (
                      <span className="block truncate text-[11px] text-[#8A8A8A]">
                        {a.info.email}
                      </span>
                    )}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      a.role === 'owner'
                        ? 'bg-[#C8921B]/15 text-[#8a6410]'
                        : 'bg-[#0B3135]/10 text-[#0B3135]'
                    }`}
                  >
                    {a.role === 'owner' ? 'Admin (dono)' : 'Operador'}
                  </span>
                </div>
                {a.seller && (
                  <p className="mt-1 text-[11px] text-[#8A8A8A]">
                    Também vende (neto {PRICE.format(a.seller.neto_value_cents / 100)}) —
                    permissões dele na aba{' '}
                    <Link href="/vendedor/usuarios?t=vendedores" className="font-semibold text-[#075A5E] hover:underline">
                      Vendedores
                    </Link>
                    .
                  </p>
                )}
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-[#8A8A8A] leading-relaxed">
            Operador novo é criado no painel do site (Admin → Config). Permissões
            de venda (ficar devendo, pickup) ficam no cadastro de vendedor de
            cada um, na aba Vendedores.
          </p>
        </div>
      )}

      {tab === 'vendedores' && (
        <div className="space-y-3">
          <ul className="space-y-3">
            {sellers.map((s) => (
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
      )}

      {tab === 'marinheiros' && (
        <div className="space-y-3">
          <NewSailorForm />
          {sailorInfo.length === 0 ? (
            <p className="text-sm text-[#8A8A8A]">
              Nenhum marinheiro cadastrado ainda. O marinheiro é a conta
              só-scanner: entra no hub e vê apenas o check-in de embarque.
            </p>
          ) : (
            <ul className="space-y-3">
              {sailorInfo.map((a) => (
                <li key={a.user_id} className="rounded-xl border border-black/5 bg-white px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-[#141414]">
                        {a.info.name}
                      </span>
                      {a.info.email && (
                        <span className="block truncate text-[11px] text-[#8A8A8A]">
                          {a.info.email}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 rounded-full bg-[#075A5E]/10 px-2 py-0.5 text-[10px] font-bold text-[#075A5E]">
                      Marinheiro
                    </span>
                  </div>
                  <div className="mt-2">
                    <RemoveSailorButton userId={a.user_id} name={a.info.name} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
