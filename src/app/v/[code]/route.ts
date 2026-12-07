import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  REF_CODE_RE,
  REF_COOKIE,
  REF_COOKIE_MAX_AGE,
  normalizeRefCode,
} from '@/lib/seller-ref';

// Link de indicação do vendedor: /v/KALINE → grava o cookie de atribuição
// (30 dias, último link clicado vence) e manda o cliente pra página da
// escuna, onde ele escolhe a data e compra pelo preço de tabela. O checkout
// pré-preenche "Código do vendedor" a partir do cookie.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const normalized = normalizeRefCode(decodeURIComponent(code));

  const res = NextResponse.redirect(new URL('/passeio-escuna', req.url));

  if (REF_CODE_RE.test(normalized)) {
    const { data } = await createAdminClient()
      .from('sellers')
      .select('id')
      .eq('ref_code', normalized)
      .eq('active', true)
      .maybeSingle();
    if (data) {
      // httpOnly false de propósito: é só atribuição de venda, sem segredo,
      // e o form do checkout não precisa dele no client (o server lê).
      res.cookies.set(REF_COOKIE, normalized, {
        maxAge: REF_COOKIE_MAX_AGE,
        path: '/',
        sameSite: 'lax',
      });
    }
  }
  return res;
}
