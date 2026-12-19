'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getSellerForUser } from '@/lib/staff';
import { REF_CODE_RE, normalizeRefCode } from '@/lib/seller-ref';

/**
 * O próprio vendedor personaliza o código do seu link de vendas. O UNIQUE de
 * sellers.ref_code é a garantia contra engano de comissionamento: código já
 * usado por outro vendedor volta "indisponível".
 */
export async function updateMyRefCodeAction(
  code: string
): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sessão expirada — entre de novo.' };

  const seller = await getSellerForUser(user.id);
  if (!seller) return { ok: false, error: 'Sem permissão' };

  const normalized = normalizeRefCode(code);
  if (!REF_CODE_RE.test(normalized)) {
    return {
      ok: false,
      error: 'Código inválido — use 2 a 20 letras/números (hífen permitido).',
    };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('sellers')
    .update({ ref_code: normalized, updated_at: new Date().toISOString() })
    .eq('id', seller.id);
  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: 'Código indisponível — já está em uso por outro vendedor.' };
    }
    console.error('[updateMyRefCodeAction]', error);
    return { ok: false, error: error.message };
  }
  return { ok: true, code: normalized };
}
