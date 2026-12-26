import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh session — required to keep auth cookies in sync
  await supabase.auth.getUser();

  // Isolamento do subdomínio do hub: vendedor.nautitour.com.br é SÓ o hub
  // do vendedor. Nenhuma rota do site ou do painel admin é servida por ele —
  // tudo fora da allowlist volta pro hub. Exceção: /ticket* (links públicos
  // de embarque/nomes). O check-in do operador vive DENTRO do hub
  // (/vendedor/checkin, gate isAdminUser). A raiz '/' já reescreve pra
  // /vendedor no next.config.
  const host = request.headers.get('host')?.toLowerCase() ?? '';
  if (host === 'vendedor.nautitour.com.br') {
    const { pathname } = request.nextUrl;
    const allowed =
      pathname === '/' ||
      pathname === '/vendedor' ||
      pathname.startsWith('/vendedor/') ||
      pathname === '/ticket' ||
      pathname.startsWith('/ticket/');
    if (!allowed) {
      const url = request.nextUrl.clone();
      url.pathname = '/vendedor';
      url.search = '';
      const redirectResponse = NextResponse.redirect(url);
      // Preserva os cookies de sessão renovados acima.
      supabaseResponse.cookies.getAll().forEach((c) => {
        redirectResponse.cookies.set(c.name, c.value);
      });
      return redirectResponse;
    }
  }

  // Atribuição de anúncio/campanha (pedido do dono 26/dez): visitante que
  // chega com gclid (Google Ads), fbclid (Meta) ou utm_* ganha o cookie
  // nt_src por 30 dias (último clique vence); o checkout grava o valor na
  // reserva (bookings.traffic_source) pra origem aparecer no painel/hub.
  {
    const sp = request.nextUrl.searchParams;
    const clean = (v: string) => v.replace(/[^\w\-./:]/g, '').slice(0, 60);
    const campaign = sp.get('utm_campaign');
    let src: string | null = null;
    if (sp.get('gclid')) {
      src = `google-ads${campaign ? `:${clean(campaign)}` : ''}`;
    } else if (sp.get('fbclid')) {
      src = 'meta-ads';
    } else if (sp.get('utm_source')) {
      src = `utm:${clean(sp.get('utm_source')!)}${campaign ? `/${clean(campaign)}` : ''}`;
    }
    if (src) {
      supabaseResponse.cookies.set('nt_src', src.slice(0, 120), {
        maxAge: 60 * 60 * 24 * 30,
        path: '/',
        sameSite: 'lax',
      });
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all paths except API routes, static assets and image optimization.
     * API routes (notably the Pagar.me webhook and the signout endpoint) do
     * their own auth and don't need session refresh.
     */
    '/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
