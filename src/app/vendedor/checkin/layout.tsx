import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/lib/admin';
import Logo from '@/components/Logo';

export const metadata: Metadata = {
  title: 'Check-in — Hub do Vendedor | Nautitour',
  robots: { index: false, follow: false },
};

/**
 * Modo OPERADOR do hub (vendedor.nautitour.com.br): ferramentas de check-in
 * pra admin/operador logado no hub — scanner QR + planilha de passageiros do
 * dia. Fica FORA do route group (hub) de propósito: o gate aqui é
 * isAdminUser (admins/operadores), não getSellerForUser. Vendedor comum não
 * tem acesso.
 */
export default async function CheckinLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/vendedor/entrar');
  if (!(await isAdminUser(user.id))) redirect('/vendedor/entrar');

  return (
    <div className="min-h-screen bg-[#EFEFED] text-[#141414]">
      <header className="bg-[#141414] print:hidden">
        <div className="mx-auto flex w-full max-w-[640px] items-center justify-between px-4 py-3">
          <Logo variant="white" />
          <form action="/api/auth/signout" method="post">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-white"
            >
              <LogOut size={14} aria-hidden />
              Sair
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[640px] px-4 pb-16 pt-5">{children}</main>
    </div>
  );
}
