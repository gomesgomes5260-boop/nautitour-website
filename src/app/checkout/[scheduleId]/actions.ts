'use server';

import { redirect } from 'next/navigation';
import { cookies, headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { cookieNameFor, signBookingCode } from '@/lib/booking-session';
import { verifyTurnstile } from '@/lib/turnstile';
import { bookingLimiter, getClientIp } from '@/lib/rate-limit';
import { isValidCpf, normalizeCpf } from '@/lib/cpf';
import { recordMarketingConsent } from '@/lib/marketing-consent';
import { REF_CODE_RE, normalizeRefCode } from '@/lib/seller-ref';

export type CreateBookingInput = {
  scheduleId: string;
  email: string;
  fullName: string;
  phone: string;
  cpf: string;
  notes?: string;
  passengers: Array<{
    full_name: string;
    document?: string;
    /** Meia: criança de 6 a 10 anos (paga metade). */
    is_child?: boolean;
    /** Free: criança até 5 anos — não paga, ocupa vaga, exige uma inteira. */
    is_free?: boolean;
  }>;
  turnstileToken: string | null;
  /** Checkbox "quero receber ofertas por e-mail" (LGPD opt-in). */
  marketingOptIn?: boolean;
  /**
   * Código de indicação do vendedor (campo do checkout, pré-preenchido pelo
   * cookie do link /v/<code>). Código inválido é ignorado pelo RPC — a
   * atribuição nunca bloqueia a venda.
   */
  sellerCode?: string;
  /**
   * Cupom de desconto. Diferente do código do vendedor, cupom inválido dá
   * ERRO na criação (o cliente digitou esperando desconto). O desconto é
   * recalculado server-side no RPC — o valor do front é só preview.
   */
  couponCode?: string;
};

export type CreateBookingResult =
  | { ok: true; bookingCode: string }
  | { ok: false; error: string };

export async function createBookingAction(
  input: CreateBookingInput
): Promise<CreateBookingResult> {
  const headersList = await headers();
  const ip = getClientIp(headersList);

  // Captcha (Turnstile) — no-op em dev sem env
  const captcha = await verifyTurnstile(input.turnstileToken, ip);
  if (!captcha.ok) {
    return { ok: false, error: captcha.error };
  }

  // Rate limit IP — no-op em dev sem env
  const limit = await bookingLimiter.limit(ip);
  if (!limit.success) {
    return {
      ok: false,
      error: 'Muitas tentativas de reserva. Tente novamente em alguns minutos.',
    };
  }

  // CPF obrigatório: a adquirente (Stone/Pagar.me) recusa qualquer cobrança
  // sem o documento do cliente ("The customer Document is required").
  if (!isValidCpf(input.cpf)) {
    return { ok: false, error: 'CPF inválido. Confira os números digitados.' };
  }

  // Lancha (private) não fecha reserva pelo site — defesa em profundidade
  // além do 404 da página de checkout (decisão 05/ago).
  {
    const { createAdminClient } = await import('@/lib/supabase/admin');
    const { data: sched } = await createAdminClient()
      .from('tour_schedules')
      .select('tour:tours(tour_type)')
      .eq('id', input.scheduleId)
      .maybeSingle();
    const tour = Array.isArray(sched?.tour) ? sched?.tour[0] : sched?.tour;
    if ((tour as { tour_type?: string } | null | undefined)?.tour_type === 'private') {
      return {
        ok: false,
        error: 'Reserva da lancha privativa é feita pelo WhatsApp com a nossa equipe.',
      };
    }
  }

  const supabase = await createClient();

  const { data, error } = await supabase.rpc('create_booking_pending', {
    p_schedule_id: input.scheduleId,
    p_email: input.email.trim(),
    p_full_name: input.fullName.trim(),
    p_phone: input.phone.trim(),
    p_cpf: normalizeCpf(input.cpf),
    p_notes: input.notes?.trim() || undefined,
    p_passengers: input.passengers.map((p) => ({
      full_name: p.full_name.trim(),
      document: p.document?.trim() || null,
      is_child: !!p.is_child,
      is_free: !!p.is_free,
    })),
    p_seller_code: input.sellerCode?.trim() ? normalizeRefCode(input.sellerCode) : undefined,
    p_coupon_code: input.couponCode?.trim()
      ? input.couponCode.trim().toUpperCase()
      : undefined,
    // Origem de tráfego (cookie gravado pelo middleware quando o visitante
    // chegou com gclid/fbclid/utm) — vira bookings.traffic_source.
    p_traffic_source: await (async () => {
      const { cookies } = await import('next/headers');
      return (await cookies()).get('nt_src')?.value || undefined;
    })(),
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  const row = data?.[0];
  if (!row?.booking_code) {
    return { ok: false, error: 'Falha ao criar reserva' };
  }

  // Opt-in de e-mail marketing — só registra quando marcou (desmarcado não
  // é opt-out: pode ser cliente antigo que já aceitou). Best-effort.
  if (input.marketingOptIn === true) {
    await recordMarketingConsent(input.email, true, 'checkout');
  }

  // Bind this browser session to the booking. The payment actions check
  // this cookie to prevent third parties from generating Pagar.me orders
  // on a booking just by knowing its code.
  const jar = await cookies();
  jar.set(cookieNameFor(row.booking_code), signBookingCode(row.booking_code), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24, // 24h — enough for the pending_payment window
  });

  redirect(`/reserva/${row.booking_code}`);
}

export type CouponPreview = {
  valido: boolean;
  motivo: string | null;
  desconto_cents: number;
  total_bruto_cents: number;
  total_liquido_cents: number;
  descricao: string | null;
};

/**
 * Preview do cupom de desconto no checkout. Matemática 100% no banco
 * (preview_coupon_discount usa a MESMA função da criação da reserva) e não
 * consome uso do cupom.
 */
export async function previewCouponAction(input: {
  scheduleId: string;
  code: string;
  inteiras: number;
  meias: number;
}): Promise<{ ok: true; preview: CouponPreview } | { ok: false; error: string }> {
  const code = input.code.trim().toUpperCase();
  if (!code) return { ok: false, error: 'Digite o cupom.' };

  const { createAdminClient } = await import('@/lib/supabase/admin');
  const { data, error } = await createAdminClient().rpc('preview_coupon_discount', {
    p_schedule_id: input.scheduleId,
    p_code: code,
    p_inteiras: input.inteiras,
    p_meias: input.meias,
  });
  if (error) {
    console.error('[previewCouponAction]', error);
    return { ok: false, error: 'Não consegui validar o cupom. Tente de novo.' };
  }
  const row = data?.[0];
  if (!row) return { ok: false, error: 'Não consegui validar o cupom. Tente de novo.' };
  return { ok: true, preview: row as CouponPreview };
}

/**
 * Valida o código do vendedor no checkout (feedback ao vivo no campo).
 * Devolve só o primeiro nome — o código é público por natureza (está no
 * link compartilhado), então não expõe nada além do que o próprio vendedor
 * divulga.
 */
export async function checkSellerCodeAction(
  code: string
): Promise<{ valid: boolean; name?: string }> {
  const normalized = normalizeRefCode(code ?? '');
  if (!REF_CODE_RE.test(normalized)) return { valid: false };

  const { createAdminClient } = await import('@/lib/supabase/admin');
  const { data } = await createAdminClient()
    .from('sellers')
    .select('full_name')
    .eq('ref_code', normalized)
    .eq('active', true)
    .maybeSingle();
  if (!data) return { valid: false };
  return { valid: true, name: data.full_name.split(' ')[0] };
}
