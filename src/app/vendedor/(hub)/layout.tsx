import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getSellerForUser } from '@/lib/staff';
import VendorTabBar from '@/components/vendedor/VendorTabBar';

export const metadata: Metadata = {
  title: 'Painel do vendedor — Nautitour',
  robots: { index: false, follow: false },
};

/**
 * Hub do vendedor mobile-first: fundo #EFEFED, conteúdo em "app frame" de
 * 430px centralizado (desktop vê o app no meio do fundo cinza) e tab bar
 * fixa embaixo. O gate continua o mesmo: precisa estar logado E ser um
 * seller ativo (getSellerForUser). O link de Check-in dos operadores
 * (admins) foi realocado pro Perfil.
 */
export default async function VendedorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/vendedor/entrar');

  const seller = await getSellerForUser(user.id);
  let sailorOnly = false;
  if (!seller) {
    // NUNCA redirecionar pra '/': no subdomínio vendedor.nautitour.com.br a
    // raiz reescreve de volta pra /vendedor e vira loop infinito
    // (ERR_TOO_MANY_REDIRECTS). Admin/operador sem perfil de vendedor USA o
    // hub normalmente (as ferramentas da equipe ficam no bento do Início);
    // marinheiro (role sailor) entra SÓ pro scanner; quem não é nada disso
    // cai na tela de entrada com o aviso.
    const { isAdminUser, isSailorUser } = await import('@/lib/admin');
    if (!(await isAdminUser(user.id))) {
      if (await isSailorUser(user.id)) {
        sailorOnly = true;
      } else {
        redirect('/vendedor/entrar');
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#EFEFED] text-[#141414]">
      <main className="mx-auto w-full max-w-[430px] px-4 pb-28 pt-5">{children}</main>
      <VendorTabBar sailorOnly={sailorOnly} />
    </div>
  );
}
