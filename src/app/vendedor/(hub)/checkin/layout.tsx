import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser, isSailorUser } from '@/lib/admin';

/**
 * Gate das ferramentas de check-in do hub: admin/operador (isAdminUser) e
 * MARINHEIRO (role sailor, 28/dez — o scanner é o único lugar dele).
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
  if (!user) redirect('/vendedor');
  const allowed = (await isAdminUser(user.id)) || (await isSailorUser(user.id));
  if (!allowed) redirect('/vendedor');
  return <>{children}</>;
}
