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
  if (user) {
    const seller = await getSellerForUser(user.id);
    if (seller) redirect('/vendedor');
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

        <EntrarForm />

        <p className="text-center text-xs text-[#8A8A8A] mt-6 leading-relaxed">
          Ainda não é vendedor? O cadastro é feito pelo link de convite que o
          operador da Nautitour envia — peça o seu.
        </p>
      </div>
    </main>
  );
}
