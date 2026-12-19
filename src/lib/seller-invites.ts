import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Convite de cadastro de vendedor (link multiuso).
 *
 * Regras (decisão do dono, 19/dez):
 *  - multiuso: o mesmo link serve pra vários vendedores se cadastrarem;
 *  - validade de 30 dias com RENOVAÇÃO AUTOMÁTICA: quando a área do
 *    operador carrega e o convite está expirado/revogado, um novo é criado
 *    na hora — sempre existe um link válido pra copiar;
 *  - revogar = revoga o atual e gera um novo imediatamente;
 *  - quem entra pelo link ganha neto TRAVADO no padrão da loja
 *    (seller_settings.default_neto_cents).
 */

export const INVITE_VALIDITY_DAYS = 30;

export type SellerInvite = {
  id: string;
  token: string;
  expires_at: string;
  uses: number;
};

const INVITE_COLS = 'id, token, expires_at, uses';

function siteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ?? 'https://nautitour-website.vercel.app'
  ).replace(/\/$/, '');
}

export function inviteUrlFor(token: string): string {
  return `${siteUrl()}/vendedor/cadastro?t=${token}`;
}

async function createInvite(createdBy: string | null): Promise<SellerInvite> {
  const admin = createAdminClient();
  const expiresAt = new Date(
    Date.now() + INVITE_VALIDITY_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  const { data, error } = await admin
    .from('seller_invites')
    .insert({ created_by: createdBy, expires_at: expiresAt })
    .select(INVITE_COLS)
    .single();
  if (error || !data) {
    throw new Error(`Falha ao criar convite: ${error?.message ?? 'sem dados'}`);
  }
  return data as SellerInvite;
}

/**
 * Convite ativo da loja — renova automaticamente se não houver um válido.
 * Usado pela área do operador/admin pra exibir o link de cadastro.
 */
export async function getOrRenewInvite(
  createdBy: string | null
): Promise<SellerInvite> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('seller_invites')
    .select(INVITE_COLS)
    .is('revoked_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (data && new Date(data.expires_at) > new Date()) {
    return data as SellerInvite;
  }
  return createInvite(createdBy);
}

/** Revoga o convite atual e gera um novo (ação "Revogar e gerar novo"). */
export async function rotateInvite(
  createdBy: string | null
): Promise<SellerInvite> {
  const admin = createAdminClient();
  await admin
    .from('seller_invites')
    .update({ revoked_at: new Date().toISOString() })
    .is('revoked_at', null);
  return createInvite(createdBy);
}

export type InviteCheck =
  | { ok: true; inviteId: string }
  | { ok: false; reason: 'invalid' | 'expired' | 'revoked' };

/** Valida o token do link de cadastro (página pública). */
export async function validateInviteToken(token: string): Promise<InviteCheck> {
  const t = (token ?? '').trim();
  // token é uuid — qualquer outra coisa é inválida sem bater no banco
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t)) {
    return { ok: false, reason: 'invalid' };
  }
  const admin = createAdminClient();
  const { data } = await admin
    .from('seller_invites')
    .select('id, expires_at, revoked_at')
    .eq('token', t)
    .maybeSingle();
  if (!data) return { ok: false, reason: 'invalid' };
  if (data.revoked_at) return { ok: false, reason: 'revoked' };
  if (new Date(data.expires_at) <= new Date()) {
    return { ok: false, reason: 'expired' };
  }
  return { ok: true, inviteId: data.id };
}

/** Conta +1 uso no convite (após cadastro concluído). Best-effort. */
export async function consumeInvite(inviteId: string): Promise<void> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('seller_invites')
    .select('uses')
    .eq('id', inviteId)
    .maybeSingle();
  if (!data) return;
  await admin
    .from('seller_invites')
    .update({ uses: data.uses + 1 })
    .eq('id', inviteId);
}

/** Neto padrão da loja (centavos) — valor travado pra quem entra pelo link. */
export async function getDefaultNetoCents(): Promise<number> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('seller_settings')
    .select('default_neto_cents')
    .eq('id', true)
    .maybeSingle();
  return data?.default_neto_cents ?? 10000;
}
