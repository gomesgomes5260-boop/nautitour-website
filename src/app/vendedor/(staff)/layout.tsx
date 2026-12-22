import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser, isOwnerUser } from '@/lib/admin';
import StaffTabBar from '@/components/vendedor/StaffTabBar';

export const metadata: Metadata = {
  title: 'Operação — Hub Nautitour',
  robots: { index: false, follow: false },
};

/**
 * Modo OPERADOR/ADMIN do hub (vendedor.nautitour.com.br): mesmo app frame do
 * hub do vendedor (430px + tab bar flutuante), mas com as ferramentas da
 * operação — Check-in (scanner QR), Passageiros (planilha das saídas) e,
 * pro ADMIN (owner), Aprovações. Route group próprio: o gate aqui é
 * isAdminUser (admins/operadores), não getSellerForUser. Vendedor comum é
 * barrado no servidor.
 */
export default async function StaffLayout({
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
  const isOwner = await isOwnerUser(user.id);

  return (
    <div className="min-h-screen bg-[#EFEFED] text-[#141414]">
      <main className="mx-auto w-full max-w-[430px] px-4 pb-28 pt-5">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#075A5E]">
            {isOwner ? 'Modo admin' : 'Modo operador'}
          </span>
          <form action="/api/auth/signout" method="post">
            <button
              type="submit"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#8A8A8A] hover:text-[#141414]"
            >
              <LogOut size={13} aria-hidden />
              Sair
            </button>
          </form>
        </div>
        {children}
      </main>
      <StaffTabBar showApprovals={isOwner} />
    </div>
  );
}
