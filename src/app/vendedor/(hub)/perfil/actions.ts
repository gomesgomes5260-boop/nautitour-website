'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getSellerForUser } from '@/lib/staff';

export type ProfileFields = {
  full_name?: string;
  phone?: string;
  pix_key?: string;
};

/**
 * O próprio vendedor edita seus dados de contato/recebimento. Gate:
 * getSellerForUser(user.id) — e o update via service role toca APENAS
 * full_name/phone/pix_key do próprio seller.id (neto NÃO é editável aqui:
 * é tabelado pela loja).
 */
export async function updateMyProfileAction(
  fields: ProfileFields
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sessão expirada — entre de novo.' };

  const seller = await getSellerForUser(user.id);
  if (!seller) return { ok: false, error: 'Sem permissão' };

  const update: Record<string, string | null> = {};

  if (fields.full_name !== undefined) {
    const name = fields.full_name.trim().replace(/\s+/g, ' ');
    if (name.length < 3) return { ok: false, error: 'Nome muito curto.' };
    if (name.length > 120) return { ok: false, error: 'Nome muito longo.' };
    update.full_name = name;
  }

  if (fields.phone !== undefined) {
    const digits = fields.phone.replace(/\D/g, '');
    if (digits && (digits.length < 10 || digits.length > 13)) {
      return { ok: false, error: 'WhatsApp inválido — use DDD + número.' };
    }
    update.phone = digits || null;
  }

  if (fields.pix_key !== undefined) {
    const key = fields.pix_key.trim();
    if (key.length > 140) return { ok: false, error: 'Chave PIX muito longa.' };
    update.pix_key = key || null;
  }

  if (Object.keys(update).length === 0) {
    return { ok: false, error: 'Nada pra salvar.' };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('sellers')
    .update({ ...update, updated_at: new Date().toISOString() })
    .eq('id', seller.id);
  if (error) {
    console.error('[updateMyProfileAction]', error);
    return { ok: false, error: 'Não consegui salvar — tente de novo.' };
  }
  return { ok: true };
}
