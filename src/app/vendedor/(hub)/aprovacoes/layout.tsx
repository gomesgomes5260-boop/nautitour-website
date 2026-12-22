import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/lib/admin';

/**
 * Gate da aba Aprovações do hub: SÓ admin/operador (isAdminUser) — operador
 * acompanha, owner decide (gate isOwnerUser na action). Vendedor comum que
 * tentar abrir volta pro Início.
 */
export default async function AprovacoesGateLayout({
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
