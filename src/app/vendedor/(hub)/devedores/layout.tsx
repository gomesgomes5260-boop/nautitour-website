import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/lib/admin';

/**
 * Gate da aba Devedores do hub: SÓ admin/operador (isAdminUser) — mostra
 * o saldo devedor dos vendedores com a loja (sinal recebido acima da
 * comissão, por vendedores autorizados a dever). Vendedor comum volta
 * pro Início.
 */
export default async function DevedoresGateLayout({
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
