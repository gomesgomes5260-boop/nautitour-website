import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { canPay } from '@/lib/pagarme/config';
import { createPixOrder } from '@/lib/pagarme/client';

/**
 * PIX de venda do vendedor (cobrança do valor TOTAL via Pagar.me).
 *
 * A reserva nasce `pending_payment` com hold de 2h (seller_create_booking
 * p_charge_mode='pix'). O PIX é gerado aqui sob demanda — tanto pelo app do
 * vendedor ("PIX agora", QR na tela) quanto pela página pública
 * /p/[code] (link enviado ao cliente).
 *
 * Idempotência: createPixOrder usa Idempotency-Key `booking-<id>`, então
 * todas as chamadas dentro da janela devolvem O MESMO pedido/QR — o código
 * vale até o fim do hold (expires_in = segundos restantes até expires_at).
 * Quando o cliente paga, o webhook confirma via confirm_booking_payment_v2
 * (e, por ser venda de vendedor, amount_paid_cents = total → comissão =
 * total − neto no check-in).
 */

export type SellerPixResult =
  | {
      ok: true;
      qrCode: string;
      qrCodeUrl?: string;
      /** fim do hold da reserva (ISO) — o PIX vale até aqui */
      holdExpiresAt: string;
      totalCents: number;
      /** parte recebida na mão pelo vendedor (pagamento misto, migration 052) */
      amountPaidCents: number;
      /** valor efetivamente cobrado neste PIX (total − na mão) */
      chargeCents: number;
    }
  | { ok: false; error: string };

export async function ensurePixForSellerBooking(
  bookingCode: string
): Promise<SellerPixResult> {
  const code = (bookingCode ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,24}$/.test(code)) {
    return { ok: false, error: 'Reserva não encontrada' };
  }

  const admin = createAdminClient();
  const { data: booking, error } = await admin
    .from('bookings')
    .select(
      'id, booking_code, status, total_cents, amount_paid_cents, customer_id, tour_id, expires_at, seller_id'
    )
    .eq('booking_code', code)
    .maybeSingle();

  if (error) return { ok: false, error: 'Falha ao carregar reserva' };
  if (!booking || !booking.seller_id) {
    // Só reservas de vendedor passam por aqui; as do checkout usam
    // /reserva/[code]/pagamento (que exige cookie/da conta do cliente).
    return { ok: false, error: 'Reserva não encontrada' };
  }
  if (booking.status !== 'pending_payment') {
    return { ok: false, error: `Reserva já está ${booking.status}` };
  }
  if (!booking.expires_at || new Date(booking.expires_at) <= new Date()) {
    return { ok: false, error: 'O prazo de pagamento desta reserva expirou.' };
  }

  const [{ data: customer }, { data: tour }] = await Promise.all([
    admin
      .from('customers')
      .select('email, full_name, phone, cpf')
      .eq('id', booking.customer_id)
      .maybeSingle(),
    admin.from('tours').select('name').eq('id', booking.tour_id).maybeSingle(),
  ]);
  if (!customer?.email || !tour?.name) {
    return { ok: false, error: 'Dados da reserva incompletos' };
  }
  if (!canPay(customer.email)) {
    return {
      ok: false,
      error: 'Pagamento online indisponível no momento. Fale com seu vendedor.',
    };
  }

  // Pagamento misto (migration 052): o vendedor pode ter recebido parte na
  // mão — o PIX cobra só o RESTANTE (total − amount_paid_cents).
  const paidCents = booking.amount_paid_cents ?? 0;
  const chargeCents = booking.total_cents - paidCents;
  if (chargeCents <= 0) {
    // seller_create_booking bloqueia in_hand >= total no modo pix, então
    // isso só acontece se alguém mexeu no banco por fora.
    return { ok: false, error: 'Não há valor restante a cobrar nesta reserva.' };
  }

  // PIX vale até o fim do hold (2h), com piso de 60s e teto de 2h.
  const remainingSeconds = Math.floor(
    (new Date(booking.expires_at).getTime() - Date.now()) / 1000
  );
  const expiresIn = Math.max(60, Math.min(remainingSeconds, 7200));

  try {
    const order = await createPixOrder({
      bookingId: booking.id,
      bookingCode: booking.booking_code,
      amountCents: chargeCents,
      description:
        paidCents > 0
          ? `${tour.name} — ${booking.booking_code} (restante)`
          : `${tour.name} — ${booking.booking_code}`,
      customer: {
        name: customer.full_name ?? customer.email,
        email: customer.email,
        phone: customer.phone ?? undefined,
        document: customer.cpf ?? undefined,
      },
      expiresInSeconds: expiresIn,
    });

    const tx = order.charges?.[0]?.last_transaction;
    if (!tx?.qr_code) {
      return { ok: false, error: 'Pagar.me não retornou QR code' };
    }
    return {
      ok: true,
      qrCode: tx.qr_code,
      qrCodeUrl: tx.qr_code_url,
      holdExpiresAt: booking.expires_at,
      totalCents: booking.total_cents,
      amountPaidCents: paidCents,
      chargeCents,
    };
  } catch (err) {
    console.error('[ensurePixForSellerBooking] error', err);
    return {
      ok: false,
      error: 'Falha ao gerar PIX. Tente novamente em instantes.',
    };
  }
}
