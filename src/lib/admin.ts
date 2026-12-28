import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

export async function isAdminUser(userId: string): Promise<boolean> {
  if (!userId) return false;
  const admin = createAdminClient();
  // Marinheiro (role 'sailor', 28/dez) mora em `admins` mas NÃO é staff:
  // só-scanner. Todo gate de admin exclui ele (espelha o is_admin do banco).
  const { data, error } = await admin
    .from('admins')
    .select('user_id')
    .eq('user_id', userId)
    .neq('role', 'sailor')
    .maybeSingle();
  if (error) {
    console.error('[admin] isAdminUser query error', error);
    return false;
  }
  return Boolean(data);
}

/** Marinheiro (role 'sailor'): acesso SÓ ao scanner de check-in do hub. */
export async function isSailorUser(userId: string): Promise<boolean> {
  if (!userId) return false;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('admins')
    .select('user_id')
    .eq('user_id', userId)
    .eq('role', 'sailor')
    .maybeSingle();
  if (error) {
    console.error('[admin] isSailorUser query error', error);
    return false;
  }
  return Boolean(data);
}

export async function isOwnerUser(userId: string): Promise<boolean> {
  if (!userId) return false;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('admins')
    .select('role')
    .eq('user_id', userId)
    .eq('role', 'owner')
    .maybeSingle();
  if (error) {
    console.error('[admin] isOwnerUser query error', error);
    return false;
  }
  return Boolean(data);
}
