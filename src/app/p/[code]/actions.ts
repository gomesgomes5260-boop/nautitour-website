'use server';

import { headers } from 'next/headers';
import { paymentLimiter, getClientIp } from '@/lib/rate-limit';
import {
  ensurePixForSellerBooking,
  type SellerPixResult,
} from '@/lib/seller-pix';

/**
 * Gera (ou re-obtém, idempotente) o PIX da reserva de vendedor. Página
 * pública: quem tem o link paga — o código da reserva é a credencial,
 * mesmo modelo do /ticket/[code]. Rate limit por IP contra abuso.
 */
export async function gerarPixAction(
  bookingCode: string
): Promise<SellerPixResult> {
  const ip = getClientIp(await headers());
  const limit = await paymentLimiter.limit(ip);
  if (!limit.success) {
    return {
      ok: false,
      error: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
    };
  }
  return ensurePixForSellerBooking(bookingCode);
}
