// Código de indicação do vendedor (sellers.ref_code) — link /v/<code> grava
// o cookie e o checkout pré-preenche o campo a partir dele. Sem 'server-only':
// o form do checkout usa o regex no client.

export const REF_CODE_RE = /^[A-Z0-9][A-Z0-9-]{1,19}$/;

/** Cookie de atribuição (último link clicado vence). */
export const REF_COOKIE = 'nt_ref';
export const REF_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 dias

export function normalizeRefCode(v: string): string {
  return v.trim().toUpperCase();
}

export function buildSellerLink(code: string): string {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.nautitour.com.br';
  return `${base.replace(/\/$/, '')}/v/${code}`;
}
