import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/lib/admin';

/**
 * Gate das ferramentas de check-in do hub: SÓ admin/operador (isAdminUser).
 * Vendedor comum que tentar abrir volta pro Início. O chrome (app frame +
 * tab bar) vem do layout do (hub).
 */
export default async function CheckinGateLayout({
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
