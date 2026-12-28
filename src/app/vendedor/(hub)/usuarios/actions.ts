'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUser } from '@/lib/admin';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function requireStaff() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/vendedor/entrar');
  if (!(await isAdminUser(user.id))) {
    throw new Error('Sem permissão');
  }
  return user;
}

/**
 * Cria um MARINHEIRO (role sailor, 28/dez): conta de login que só abre o
 * scanner de check-in do hub. Admin/operador pode criar.
 */
export async function createSailorAction(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  if (!EMAIL_RE.test(email)) return { ok: false, error: 'E-mail inválido' };
  if (input.password.length < 8) {
    return { ok: false, error: 'Senha precisa de pelo menos 8 caracteres' };
  }
  if (fullName.length < 3) return { ok: false, error: 'Nome muito curto' };

  const creator = await requireStaff();
  const c = createAdminClient();

  const { data: created, error: authErr } = await c.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (authErr || !created?.user) {
    console.error('[createSailorAction] auth error', authErr);
    const msg = authErr?.message?.includes('already')
      ? 'Este e-mail já tem conta no site — use outro e-mail pro marinheiro.'
      : (authErr?.message ?? 'Falha ao criar usuário');
    return { ok: false, error: msg };
  }

  const { error: insErr } = await c.from('admins').insert({
    user_id: created.user.id,
    role: 'sailor',
    created_by: creator.id,
  });
  if (insErr) {
    console.error('[createSailorAction] insert error', insErr);
    // Sem a linha em admins a conta criada agora ficaria órfã — desfaz.
    await c.auth.admin.deleteUser(created.user.id).catch((e) => {
      console.error('[createSailorAction] rollback deleteUser failed', e);
    });
    return { ok: false, error: insErr.message };
  }

  revalidatePath('/vendedor/usuarios');
  return { ok: true };
}

/**
 * Remove o ACESSO de um marinheiro (apaga a linha em admins). A conta de
 * login continua existindo, mas sem a role ela não abre mais o scanner.
 * NUNCA remove owner/operator por aqui.
 */
export async function removeSailorAction(input: {
  userId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!input.userId) return { ok: false, error: 'Usuário inválido' };
  await requireStaff();

  const c = createAdminClient();
  const { data: row } = await c
    .from('admins')
    .select('user_id, role')
    .eq('user_id', input.userId)
    .maybeSingle();
  if (!row) return { ok: false, error: 'Marinheiro não encontrado' };
  if (row.role !== 'sailor') {
    return { ok: false, error: 'Só marinheiros podem ser removidos por aqui.' };
  }

  const { error } = await c
    .from('admins')
    .delete()
    .eq('user_id', input.userId)
    .eq('role', 'sailor');
  if (error) {
    console.error('[removeSailorAction]', error);
    return { ok: false, error: 'Falha ao remover — tente de novo.' };
  }

  revalidatePath('/vendedor/usuarios');
  return { ok: true };
}
