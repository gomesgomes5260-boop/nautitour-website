import { createHmac, randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  REF_CODE_RE,
  REF_COOKIE,
  REF_COOKIE_MAX_AGE,
  normalizeRefCode,
} from '@/lib/seller-ref';

// Identificador anônimo do visitante (escolha do dono 28/dez: "Código +
// IP"): cookie de 1 ano, só um UUID aleatório — distingue aparelhos sem
// guardar dado pessoal direto.
const VISITOR_COOKIE = 'nt_vid';
const VISITOR_MAX_AGE = 60 * 60 * 24 * 365;

// IP "embaralhado": HMAC-SHA256 com segredo do servidor, truncado — dá pra
// ver cliques repetidos da mesma rede sem nunca armazenar o IP puro, e sem
// caminho de volta pro IP fora do servidor.
function hashIp(req: NextRequest): string | null {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    '';
  if (!ip) return null;
  const salt =
    process.env.IP_HASH_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || 'nt';
  return createHmac('sha256', salt).update(ip).digest('hex').slice(0, 16);
}

// Link de indicação do vendedor: /v/KALINE → grava o cookie de atribuição
// (30 dias, último link clicado vence) e manda o cliente pra página da
// escuna, onde ele escolhe a data e compra pelo preço de tabela. O checkout
// pré-preenche "Código do vendedor" a partir do cookie.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const normalized = normalizeRefCode(decodeURIComponent(code));

  const res = NextResponse.redirect(new URL('/passeio-escuna', req.url));

  // Código anônimo do visitante: reaproveita o existente ou cria um novo.
  const rawVid = req.cookies.get(VISITOR_COOKIE)?.value ?? '';
  const visitorId = /^[0-9a-f-]{36}$/i.test(rawVid) ? rawVid : randomUUID();
  res.cookies.set(VISITOR_COOKIE, visitorId, {
    maxAge: VISITOR_MAX_AGE,
    path: '/',
    sameSite: 'lax',
    httpOnly: true,
  });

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
      // Métrica de acessos ao link (28/dez) — best-effort, nunca atrasa o
      // redirect. Além de código + hora: visitor_id (cookie anônimo) e
      // ip_hash (IP embaralhado) pra diferenciar pessoas/redes.
      await createAdminClient()
        .from('seller_link_clicks')
        .insert({
          ref_code: normalized,
          seller_id: data.id,
          visitor_id: visitorId,
          ip_hash: hashIp(req),
        })
        .then(
          () => undefined,
          (e) => console.error('[v/ref] click log', e)
        );
    }
  }
  return res;
}
