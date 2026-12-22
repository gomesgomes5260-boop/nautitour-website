import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getSellerForUser } from '@/lib/staff';
import Logo from '@/components/Logo';
import EntrarForm from './EntrarForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Entrar — Hub do Vendedor | Nautitour',
  robots: { index: false, follow: false },
};

/**
 * Login próprio do Hub do Vendedor (vendedor.nautitour.com.br). Sem link de
 * cadastro de cliente: vendedor novo só entra pelo link de convite do
 * operador. Fica fora do route group (hub) — é a porta de entrada.
 */
export default async function VendedorEntrarPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  let loggedNonSeller: string | null = null;
  if (user) {
    const seller = await getSellerForUser(user.id);
    if (seller) redirect('/vendedor');
    // Admin/operador logado no hub cai no modo operador (check-in).
    const { isAdminUser } = await import('@/lib/admin');
    if (await isAdminUser(user.id)) redirect('/vendedor/checkin');
    loggedNonSeller = user.email ?? 'sua conta';
  }

  return (
    <main className="min-h-screen bg-[#EFEFED] px-4 py-10 sm:py-14">
      <div className="max-w-md mx-auto">
        <div className="flex justify-center mb-8">
          <Logo variant="charcoal" />
        </div>

        <div className="text-center mb-8">
          <span className="block text-[10px] sm:text-xs font-bold tracking-[0.2em] uppercase text-[#075A5E] mb-3">
            Hub do Vendedor
          </span>
          <h1
            className="font-display text-[#141414] font-semibold tracking-tight mb-3"
            style={{
              fontSize: 'clamp(1.75rem, 5vw, 2.5rem)',
              lineHeight: '1.1',
              letterSpacing: '-0.02em',
            }}
          >
            Entrar
          </h1>
          <p className="text-sm text-[#8A8A8A]">
            Acesse suas vendas, comissões e seu link de indicação.
          </p>
        </div>

        {loggedNonSeller && (
          <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 leading-relaxed">
            Você está logado como <strong>{loggedNonSeller}</strong>, mas essa
            conta não tem perfil de vendedor. Entre abaixo com a conta de
            vendedor, ou peça pro operador da Nautitour habilitar a sua.
          </div>
        )}

        <EntrarForm />

        <p className="text-center text-xs text-[#8A8A8A] mt-6 leading-relaxed">
          Ainda não é vendedor? O cadastro é feito pelo link de convite que o
          operador da Nautitour envia — peça o seu.
        </p>
      </div>
    </main>
  );
}
