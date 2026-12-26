import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/lib/admin';

/**
 * Gate da aba Equipe do hub: SÓ admin/operador (isAdminUser). Operador
 * edita dados do dia a dia (telefone, PIX, código, pega); neto vira
 * solicitação e role é exclusivo do owner — gates nas próprias actions.
 * Vendedor comum que tentar abrir volta pro Início.
 */
export default async function EquipeGateLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !(await isAdminUser(user.id))) redirect('/vendedor');
  return <>{children}</>;
}
