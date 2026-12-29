'use server';

import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { bookingLimiter, getClientIp } from '@/lib/rate-limit';

export type SellerBookingInput = {
  scheduleId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  /**
   * CPF do cliente — OBRIGATÓRIO no modo pix: a antifraude da Stone
   * (Pagar.me) recusa a cobrança sem documento do pagador (mesma classe do
   * caso billing_address do cartão, 12/ago). Opcional no manual.
   */
  customerCpf: string | null;
  /**
   * full_name vazio = placeholder (voucher por quantidade — o cliente
   * completa os nomes pelo link do ticket). is_free = criança até 5 anos
   * (não paga); is_child = meia, 6 a 10 anos.
   */
  passengers: Array<{ full_name: string; is_child: boolean; is_free: boolean }>;
  amountPaidCents: number;
  manualPaymentMethod: 'pix' | 'cash' | 'credit_card' | 'debit_card';
  needsPickup: boolean;
  pickupAddress: string | null;
  pickupRoom: string | null;
  notes: string | null;
  /**
   * 'manual'   — recebeu na mão (comportamento clássico: confirmada direto)
   * 'pix'      — cobrança via Pagar.me: reserva nasce pending_payment com
   *              hold de 2h; o QR/link sai de /p/[code]. No modo pix,
   *              amountPaidCents é a parte recebida NA MÃO agora (pagamento
   *              misto) e o PIX cobra o restante. O teto é a comissão do
   *              vendedor, a menos que sellers.can_owe esteja ligado.
   */
  chargeMode: 'manual' | 'pix';
};

export async function createSellerBookingAction(
  input: SellerBookingInput
): Promise<
  { ok: true; bookingCode: string; totalCents: number } | { ok: false; error: string }
> {
  const ip = getClientIp(await headers());
  const limit = await bookingLimiter.limit(`ip:${ip}`);
  if (!limit.success) {
    return { ok: false, error: 'Muitas reservas em sequência. Aguarde um momento.' };
  }

  if (!input.scheduleId) return { ok: false, error: 'Escolha uma saída.' };
  if (input.customerName.trim().length < 3) {
    return { ok: false, error: 'Informe o nome do cliente.' };
  }
  if (input.customerPhone.trim().length < 8) {
    return { ok: false, error: 'Informe o telefone do cliente.' };
  }
  // Nome vazio é permitido: vira placeholder na RPC (voucher por quantidade).
  const passengers = input.passengers.map((p) => ({
    full_name: p.full_name.trim(),
    is_child: !!p.is_child && !p.is_free,
    is_free: !!p.is_free,
  }));
  if (passengers.length === 0) {
    return { ok: false, error: 'Informe pelo menos um passageiro.' };
  }
  if (passengers.every((p) => p.is_free)) {
    return { ok: false, error: 'Precisa de pelo menos um passageiro pagante (inteira ou meia).' };
  }
  if (!Number.isInteger(input.amountPaidCents) || input.amountPaidCents < 0) {
    return { ok: false, error: 'Sinal inválido.' };
  }
  const chargeMode = input.chargeMode === 'pix' ? 'pix' : 'manual';

  const { isValidCpf, normalizeCpf } = await import('@/lib/cpf');
  const cpfRaw = input.customerCpf?.trim() || null;
  if (chargeMode === 'pix' && !isValidCpf(cpfRaw)) {
    return {
      ok: false,
      error: 'Informe o CPF do cliente — o PIX é recusado pela antifraude sem ele.',
    };
  }
  if (cpfRaw && !isValidCpf(cpfRaw)) {
    return { ok: false, error: 'CPF inválido — confira os dígitos.' };
  }
  const cpf = cpfRaw ? normalizeCpf(cpfRaw) : null;

  // Client user-scoped: a RPC valida is_seller(auth.uid()) por dentro.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('seller_create_booking', {
    p_schedule_id: input.scheduleId,
    p_customer_name: input.customerName.trim(),
    p_customer_phone: input.customerPhone.trim(),
    p_customer_email: input.customerEmail?.trim() || undefined,
    p_passengers: passengers,
    p_amount_paid_cents: input.amountPaidCents,
    p_manual_payment_method: input.manualPaymentMethod,
    p_needs_pickup: input.needsPickup,
    p_pickup_address: input.pickupAddress?.trim() || undefined,
    p_pickup_room: input.pickupRoom?.trim() || undefined,
    p_notes: input.notes?.trim() || undefined,
    p_charge_mode: chargeMode,
  });
  if (error) {
    console.error('[createSellerBookingAction]', error);
    const msg = error.message.includes('not enough seats')
      ? 'Não há vagas suficientes nessa saída.'
      : error.message.includes('sold_out')
        ? 'Essa saída está esgotada.'
        : error.message.includes('not a seller')
          ? 'Sua conta não está habilitada como vendedor.'
          : error.message.includes('cash exceeds commission')
            ? 'O valor recebido na mão passa da sua comissão. Só vendedores autorizados pelo operador podem ficar devendo a diferença — fale com a equipe Nautitour.'
            : error.message.includes('nothing left to charge online')
              ? 'O valor na mão cobre o total da reserva — não sobra nada pra cobrar no PIX. Use a opção "Recebi na mão".'
              : error.message.includes('deposit required')
                ? 'Você precisa receber uma parte em mãos (sinal) em toda venda — não dá pra deixar tudo pra loja ou pro PIX.'
                : error.message.includes('pickup not allowed')
                  ? 'Sua conta não está habilitada pra solicitar pega/transfer — fale com o operador.'
                  : error.message.includes('at least one paying passenger')
                    ? 'Precisa de pelo menos um passageiro pagante (inteira ou meia).'
                    : error.message;
    return { ok: false, error: msg };
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return { ok: false, error: 'Falha ao criar reserva.' };

  // Grava o CPF no cadastro do cliente (a RPC não tem esse parâmetro). É o
  // documento que a cobrança PIX manda pra Pagar.me — sem ele a antifraude
  // recusa. Best-effort com log: se falhar, o PIX avisa na hora de gerar.
  if (cpf) {
    try {
      const { createAdminClient } = await import('@/lib/supabase/admin');
      const adminClient = createAdminClient();
      const { data: bk } = await adminClient
        .from('bookings')
        .select('customer_id')
        .eq('booking_code', row.booking_code)
        .maybeSingle();
      if (bk?.customer_id) {
        await adminClient.from('customers').update({ cpf }).eq('id', bk.customer_id);
      }
    } catch (err) {
      console.error('[createSellerBookingAction] cpf update', err);
    }
  }

  // Aviso interno (reservas@) — reserva manual de vendedor também conta pra
  // equipe se preparar. Best-effort, nunca desfaz a reserva.
  try {
    const [{ notifyTeam, formatPriceCents }, { getSellerForUser }] =
      await Promise.all([import('@/lib/team-notify'), import('@/lib/staff')]);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const seller = user ? await getSellerForUser(user.id) : null;
    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL || 'https://nautitour-website.vercel.app';
    await notifyTeam(
      `Nova reserva de vendedor — ${row.booking_code}`,
      [
        ['Código', row.booking_code],
        ['Vendedor', seller?.full_name],
        ['Cliente', input.customerName.trim()],
        ['Telefone', input.customerPhone.trim()],
        ['Passageiros', String(passengers.length)],
        ['Total', formatPriceCents(row.total_cents)],
        [
          'Pagamento',
          chargeMode === 'pix'
            ? input.amountPaidCents > 0
              ? `Misto: ${formatPriceCents(input.amountPaidCents)} na mão + restante no PIX via site (aguardando — hold de 1h/30min)`
              : 'PIX via site (aguardando — hold de 1h/30min)'
            : `Sinal recebido: ${formatPriceCents(input.amountPaidCents)}`,
        ],
        ['Pickup', input.needsPickup ? (input.pickupAddress?.trim() || 'Sim') : null],
      ],
      `${siteUrl.replace(/\/$/, '')}/admin/reservas/${encodeURIComponent(row.booking_code)}`
    );
  } catch (err) {
    console.error('[createSellerBookingAction] team notify', err);
  }

  // WhatsApp automático pro CLIENTE (OpenWA self-hosted) — link de pagamento
  // (modo pix) ou ticket (manual), + link de completar nomes quando o voucher
  // foi por quantidade. Best-effort: no-op sem OPENWA_URL/KEY, nunca desfaz
  // a reserva.
  try {
    const { sendWhatsAppText, hasRecentWaConversation } = await import('@/lib/openwa');
    const { waSellerBookingPix, waSellerBookingConfirmed, waNamesPendingBlock } =
      await import('@/lib/wa-messages');
    const siteUrl = (
      process.env.NEXT_PUBLIC_SITE_URL || 'https://nautitour-website.vercel.app'
    ).replace(/\/$/, '');
    const code = encodeURIComponent(row.booking_code);
    const firstName = input.customerName.trim().split(/\s+/)[0];
    const pendingNames = passengers.some((p) => !p.full_name);
    // Conversa recente (24h) com o número? Pula a saudação/apresentação.
    const greet = !(await hasRecentWaConversation(input.customerPhone));
    let msg =
      chargeMode === 'pix'
        ? waSellerBookingPix({
            firstName,
            code: row.booking_code,
            payUrl: `${siteUrl}/p/${code}`,
            greet,
          })
        : waSellerBookingConfirmed({
            firstName,
            code: row.booking_code,
            ticketUrl: `${siteUrl}/ticket/${code}`,
            greet,
          });
    if (pendingNames) {
      msg += `\n${waNamesPendingBlock({ namesUrl: `${siteUrl}/ticket/${code}/nomes` })}`;
    }
    await sendWhatsAppText(input.customerPhone, msg);
  } catch (err) {
    console.error('[createSellerBookingAction] whatsapp', err);
  }

  // Grupo da equipe (29/dez): venda manual já nasce confirmada — se o
  // passeio é HOJE, cai no grupo direto. No modo pix quem avisa é o webhook
  // na confirmação do pagamento. No-op sem OPENWA_GROUP_ID.
  if (chargeMode !== 'pix') {
    try {
      const { notifyIfTripIsToday } = await import('@/lib/group-notify');
      await notifyIfTripIsToday(row.booking_id);
    } catch (err) {
      console.error('[createSellerBookingAction] group notify', err);
    }
  }

  return { ok: true, bookingCode: row.booking_code, totalCents: row.total_cents };
}
