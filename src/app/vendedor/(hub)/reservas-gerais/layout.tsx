import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/lib/admin';

/**
 * Gate das Reservas gerais do hub: SÓ admin/operador (isAdminUser) — a
 * lista mostra TODAS as reservas, de todos os vendedores e do site.
 * Vendedor comum que tentar abrir volta pro Início (ele tem a aba
 * "Minhas vendas" pra ver as dele).
 */
export default async function ReservasGeraisGateLayout({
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
