'use server';

import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkAuthRateLimit, getClientIp } from '@/lib/rate-limit';
import { verifyTurnstile } from '@/lib/turnstile';
import {
  consumeInvite,
  getDefaultNetoCents,
  validateInviteToken,
} from '@/lib/seller-invites';
import { SELLER_TERMS_VERSION } from '@/lib/seller-terms';

export type SellerSignupResult =
  | { ok: true }
  | { ok: false; error: string };

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Cadastro público de vendedor terceirizado via link de convite multiuso.
 *
 * Quem entra por aqui ganha neto TRAVADO no padrão da loja
 * (seller_settings.default_neto_cents) — o operador ajusta depois no
 * /admin/vendedores se precisar. Mesmo padrão de criação + rollback do
 * createSellerAction do admin, mas com captcha + rate limit porque a
 * página é pública.
 */
export async function sellerSelfSignupAction(input: {
  token: string;
  fullName: string;
  phone: string;
  email: string;
  password: string;
  pixKey: string;
  /** Aceite obrigatório do Termo do Vendedor (/vendedor/termos). */
  termsAccepted: boolean;
  turnstileToken: string | null;
}): Promise<SellerSignupResult> {
  const headersList = await headers();
  const ip = getClientIp(headersList);

  // Captcha + rate limit — mesma dupla das actions públicas de auth/criação.
  const captcha = await verifyTurnstile(input.turnstileToken, ip);
  if (!captcha.ok) {
    return { ok: false, error: 'Verificação de segurança falhou. Recarregue a página e tente de novo.' };
  }
  const allowed = await checkAuthRateLimit(ip, input.email);
  if (!allowed) {
    return { ok: false, error: 'Muitas tentativas. Aguarde alguns minutos.' };
  }

  // Revalida o convite NO SERVER — a página já validou, mas o form pode
  // ficar aberto por horas (ou o token vir forjado).
  const invite = await validateInviteToken(input.token);
  if (!invite.ok) {
    return {
      ok: false,
      error:
        'Este link de cadastro não está mais ativo. Peça um novo link ao operador da Nautitour.',
    };
  }

  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const phone = input.phone.trim();
  if (!EMAIL_RE.test(email)) return { ok: false, error: 'E-mail inválido' };
  if (input.password.length < 8) {
    return { ok: false, error: 'A senha precisa ter pelo menos 8 caracteres.' };
  }
  if (fullName.length < 3) return { ok: false, error: 'Nome muito curto' };
  if (phone.length < 8) return { ok: false, error: 'WhatsApp inválido — informe com DDD' };
  if (!input.termsAccepted) {
    return {
      ok: false,
      error: 'É preciso ler e aceitar o Termo do Vendedor pra concluir o cadastro.',
    };
  }

  const netoValueCents = await getDefaultNetoCents();
  const admin = createAdminClient();

  // Conta de auth já confirmada — o vendedor loga direto, sem e-mail de
  // confirmação (ele acabou de definir a própria senha).
  const { data: created, error: authErr } = await admin.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (authErr || !created?.user) {
    console.error('[sellerSelfSignupAction] auth error', authErr);
    const msg = authErr?.message?.includes('already')
      ? 'Este e-mail já tem conta no site — fale com o operador pra vincular.'
      : 'Não foi possível criar a conta. Tente novamente.';
    return { ok: false, error: msg };
  }

  const { error: insErr } = await admin.from('sellers').insert({
    user_id: created.user.id,
    role: 'seller',
    full_name: fullName,
    phone,
    pix_key: input.pixKey.trim() || null,
    neto_value_cents: netoValueCents,
    terms_accepted_at: new Date().toISOString(),
    terms_version: SELLER_TERMS_VERSION,
  });
  if (insErr) {
    console.error('[sellerSelfSignupAction] insert error', insErr);
    // Sem seller, a conta de auth criada agora ficaria órfã — desfaz.
    await admin.auth.admin.deleteUser(created.user.id).catch((e) => {
      console.error('[sellerSelfSignupAction] rollback deleteUser failed', e);
    });
    return { ok: false, error: 'Não foi possível concluir o cadastro. Tente novamente.' };
  }

  // Contabiliza o uso do convite — best-effort, nunca bloqueia o cadastro.
  try {
    await consumeInvite(invite.inviteId);
  } catch (e) {
    console.error('[sellerSelfSignupAction] consumeInvite failed', e);
  }

  // Login automático: client user-scoped seta o cookie de sessão; o client
  // component redireciona pra /vendedor com window.location.
  const supabase = await createClient();
  const { error: loginErr } = await supabase.auth.signInWithPassword({
    email,
    password: input.password,
  });
  if (loginErr) {
    // Conta criada com sucesso — o vendedor só precisa logar manualmente.
    console.error('[sellerSelfSignupAction] auto-login failed', loginErr);
  }

  return { ok: true };
}
