import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { isOwnerUser } from '@/lib/admin';
import { getOrRenewInvite, inviteUrlFor } from '@/lib/seller-invites';
import Pagination from '@/components/Pagination';
import NewSellerForm from './NewSellerForm';
import SellerInviteCard from './SellerInviteCard';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 25;

const PRICE = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const INVITE_DATE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
});

function maskPix(key: string | null): string {
  if (!key) return '—';
  if (key.length <= 6) return `${key.slice(0, 2)}…`;
  return `${key.slice(0, 4)}…${key.slice(-3)}`;
}

export default async function AdminVendedoresPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);

  const admin = createAdminClient();
  const { data: sellers, count } = await admin
    .from('sellers')
    .select('id, user_id, role, agency_id, full_name, phone, neto_value_cents, pix_key, ref_code, active, created_at', {
      count: 'exact',
    })
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  const rows = sellers ?? [];
  const totalItems = count ?? rows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));

  // Nome das agências (pra coluna) + lista pro form de criação
  const { data: agencies } = await admin
    .from('sellers')
    .select('id, full_name')
    .eq('role', 'agency')
    .eq('active', true)
    .order('full_name');
  const agencyName = new Map((agencies ?? []).map((a) => [a.id, a.full_name]));

  // Operadores (tabela admins) ainda sem cadastro de vendedor — candidatos
  // ao "vendedor da equipe" — e set de admins pra badge "Equipe" na lista.
  const [{ data: adminRows }, { data: allSellerUsers }] = await Promise.all([
    admin.from('admins_with_email').select('user_id, email'),
    admin.from('sellers').select('user_id'),
  ]);
  const sellerUserIds = new Set((allSellerUsers ?? []).map((s) => s.user_id));
  const adminUserIds = new Set(
    (adminRows ?? []).map((a) => a.user_id).filter((id): id is string => !!id)
  );
  const operators = (adminRows ?? [])
    .filter(
      (a): a is { user_id: string; email: string } =>
        !!a.user_id && !!a.email && !sellerUserIds.has(a.user_id)
    )
    .map((a) => ({ userId: a.user_id, email: a.email }));

  // Owner cria com neto custom; operador cria no padrão (regra 21/dez).
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isOwner = user ? await isOwnerUser(user.id) : false;

  // Link de cadastro (multiuso) — renova automaticamente se expirou/revogado.
  const invite = await getOrRenewInvite(null);
  const inviteUrl = inviteUrlFor(invite.token);
  const inviteValidUntil = INVITE_DATE.format(new Date(invite.expires_at));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-charcoal-900)]">Vendedores</h1>
          <p className="text-sm text-[var(--color-charcoal-500)] mt-1">
            Vendedores e agências que registram reservas pelo painel. Comissão =
            total da venda menos o neto devido à empresa.
          </p>
        </div>
      </div>

      <SellerInviteCard
        url={inviteUrl}
        validUntilLabel={inviteValidUntil}
        uses={invite.uses}
      />

      <NewSellerForm agencies={agencies ?? []} operators={operators} isOwner={isOwner} />

      <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[var(--color-charcoal-50)] text-left text-[10px] uppercase tracking-[0.12em] text-[var(--color-charcoal-500)]">
              <tr>
                <th className="px-4 py-3 font-bold">Nome</th>
                <th className="px-4 py-3 font-bold">Tipo</th>
                <th className="px-4 py-3 font-bold">Agência</th>
                <th className="px-4 py-3 font-bold">Neto/inteira</th>
                <th className="px-4 py-3 font-bold">Chave PIX</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[var(--color-charcoal-500)]">
                    Nenhum vendedor cadastrado ainda.
                  </td>
                </tr>
              )}
              {rows.map((s) => (
                <tr key={s.id} className="border-t border-[var(--color-charcoal-100)]">
                  <td className="px-4 py-3 font-medium text-[var(--color-charcoal-900)]">
                    {s.full_name}
                    {s.phone && (
                      <span className="block text-xs text-[var(--color-charcoal-500)]">{s.phone}</span>
                    )}
                    {s.ref_code && (
                      <span className="block font-mono text-[11px] text-[var(--color-charcoal-500)]">
                        Código: {s.ref_code}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        s.role === 'agency'
                          ? 'bg-violet-50 text-violet-700 border border-violet-200'
                          : 'bg-sky-50 text-sky-700 border border-sky-200'
                      }`}
                    >
                      {s.role === 'agency' ? 'Agência' : 'Vendedor'}
                    </span>
                    {adminUserIds.has(s.user_id) && (
                      <span className="ml-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        Equipe
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[var(--color-charcoal-700)]">
                    {s.agency_id ? (agencyName.get(s.agency_id) ?? '—') : '—'}
                  </td>
                  <td className="px-4 py-3 text-[var(--color-charcoal-700)]">
                    {PRICE.format(s.neto_value_cents / 100)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--color-charcoal-500)]">
                    {maskPix(s.pix_key)}
                  </td>
                  <td className="px-4 py-3">
                    {s.active ? (
                      <span className="inline-block rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 px-2.5 py-0.5 text-xs font-semibold">
                        Ativo
                      </span>
                    ) : (
                      <span className="inline-block rounded-full bg-[var(--color-charcoal-50)] border border-[var(--color-charcoal-200)] text-[var(--color-charcoal-500)] px-2.5 py-0.5 text-xs font-semibold">
                        Inativo
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/admin/vendedores/${s.id}`}
                      className="text-xs font-semibold text-[var(--color-red-600)] hover:underline"
                    >
                      Abrir / Relatório
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination
        currentPage={page}
        totalPages={totalPages}
        totalItems={totalItems}
        pageSize={PAGE_SIZE}
        buildHref={(p) => `/admin/vendedores?page=${p}`}
        itemLabel={{ singular: 'vendedor', plural: 'vendedores' }}
      />
    </div>
  );
}
