import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/lib/admin';

/**
 * Gate da aba Comissões do hub: SÓ admin/operador (isAdminUser) —
 * vendedor comum que tentar abrir volta pro Início. As actions de marcar
 * pago/acertar dívida têm os próprios gates de admin.
 */
export default async function ComissoesGateLayout({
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
