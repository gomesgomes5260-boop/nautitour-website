import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ScanLine, LogOut } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getSellerForUser } from '@/lib/staff';
import { isAdminUser } from '@/lib/admin';
import ShareLinkCard from './ShareLinkCard';
import ProfileDataCard from './ProfileDataCard';

export const dynamic = 'force-dynamic';

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const SINCE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  month: '2-digit',
  year: 'numeric',
});

export default async function VendedorPerfilPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/vendedor');

  const seller = await getSellerForUser(user.id);
  if (!seller) redirect('/');

  // Vendedor da equipe (operador vinculado) ganha atalho pro check-in —
  // link realocado do header antigo pra cá.
  const isOperator = await isAdminUser(user.id);

  // created_at não vem no tipo Seller do gate — busca user-scoped (RLS
  // sellers: o próprio vendedor lê a própria row).
  const { data: sellerRow } = await supabase
    .from('sellers')
    .select('created_at')
    .eq('id', seller.id)
    .maybeSingle();

  const nameParts = seller.full_name.trim().split(/\s+/);
  const initials = (
    (nameParts[0]?.[0] ?? 'V') + (nameParts.length > 1 ? nameParts[nameParts.length - 1][0] : '')
  ).toUpperCase();
  const since = sellerRow?.created_at ? SINCE.format(new Date(sellerRow.created_at)) : null;
  const roleLabel = seller.role === 'agency' ? 'Agência' : 'Vendedor(a)';

  return (
    <div className="space-y-4">
      {/* Capa degradê */}
      <section className="rounded-[28px] p-6 text-white bg-[radial-gradient(180px_120px_at_80%_0%,rgba(32,192,152,0.38),transparent_70%),linear-gradient(160deg,#072A2E_0%,#075A5E_55%,#09959C_100%)]">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#20C098] text-xl font-bold text-[#072A2E] border-[3px] border-white/90">
            {initials}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight">{seller.full_name}</h1>
            <p className="mt-0.5 text-xs text-[#9FD3D6]">
              {roleLabel}
              {since ? ` · desde ${since}` : ''}
            </p>
          </div>
        </div>
      </section>

      {/* Seu código / link de vendas */}
      <ShareLinkCard initialCode={seller.ref_code} />

      {/* Dados */}
      <section className="rounded-[28px] bg-white p-5">
        <h2 className="mb-3 text-sm font-bold text-[#141414]">Dados</h2>
        <ProfileDataCard
          initial={{
            full_name: seller.full_name,
            phone: seller.phone,
            pix_key: seller.pix_key,
          }}
        />

        {/* Neto — tabelado, sem edição */}
        <div className="mt-3 border-t border-[#EFEFED] pt-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-[#8A8A8A]">Neto por inteira</p>
              <p className="mt-0.5 text-sm font-semibold text-[#141414]">
                {PRICE.format(seller.neto_value_cents / 100)} · meia{' '}
                {PRICE.format(seller.neto_value_cents / 200)}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-[rgba(9,149,156,0.12)] px-2.5 py-0.5 text-[10px] font-semibold text-[#075A5E]">
              tabelado pela loja
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-[#8A8A8A]">
            Sua comissão = preço de tabela − neto
          </p>
        </div>
      </section>

      {/* Check-in (só operadores da equipe) */}
      {isOperator && (
        <Link
          href="/vendedor/checkin"
          className="flex items-center gap-3.5 rounded-[28px] bg-white p-5"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EFEFED]">
            <ScanLine size={18} className="text-[#0B3135]" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold text-[#141414]">Check-in de embarque</span>
            <span className="mt-0.5 block text-xs text-[#8A8A8A]">
              Escanear QR dos passageiros (equipe)
            </span>
          </span>
        </Link>
      )}

      {/* Sair */}
      <form action="/api/auth/signout" method="post">
        <button
          type="submit"
          className="flex w-full items-center justify-center gap-2 rounded-[28px] bg-[#C00010] p-4 text-sm font-bold text-white transition-colors hover:bg-[#A0000D]"
        >
          <LogOut size={16} />
          Sair da conta
        </button>
      </form>
    </div>
  );
}
