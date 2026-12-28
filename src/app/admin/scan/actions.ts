'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUser, isSailorUser } from '@/lib/admin';

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/admin/scan');
  if (!(await isAdminUser(user.id))) {
    throw new Error('Sem permissão');
  }
  return { supabase, user };
}

/**
 * Check-in e consulta do scanner: admin/operador OU marinheiro (role
 * sailor, 28/dez — embarque é o único poder dele; a RPC tem o mesmo gate).
 */
async function requireCheckinStaff() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/admin/scan');
  const allowed = (await isAdminUser(user.id)) || (await isSailorUser(user.id));
  if (!allowed) {
    throw new Error('Sem permissão');
  }
  return { supabase, user };
}

export type ScannedBooking = {
  bookingCode: string;
  status: string;
  customerName: string | null;
  departureAt: string | null;
  passengerCount: number;
  childCount: number;
  totalCents: number;
  paidCents: number;
  needsPickup: boolean;
  pickupAddress: string | null;
  pickupRoom: string | null;
  sellerName: string | null;
  checkedInAt: string | null;
  /** Passageiros ainda sem nome (placeholder) — bloqueiam o check-in. */
  pendingNames: number;
};

export async function lookupBookingAction(
  rawCode: string
): Promise<{ ok: true; booking: ScannedBooking } | { ok: false; error: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!code || code.length > 40) return { ok: false, error: 'Código inválido' };
  await requireCheckinStaff();

  const admin = createAdminClient();
  const { data } = await admin
    .from('bookings')
    .select(
      `
      booking_code, status, passenger_count, total_cents, amount_paid_cents,
      needs_pickup, pickup_address, pickup_room, checked_in_at,
      customer:customers ( full_name ),
      schedule:tour_schedules ( departure_at ),
      seller:sellers ( full_name ),
      passengers:booking_passengers ( is_child, is_placeholder ),
      payments:payments ( amount_cents, status )
      `
    )
    .eq('booking_code', code)
    .maybeSingle();

  if (!data) return { ok: false, error: 'Reserva não encontrada' };

  type Row = {
    booking_code: string;
    status: string;
    passenger_count: number;
    total_cents: number;
    amount_paid_cents: number;
    needs_pickup: boolean;
    pickup_address: string | null;
    pickup_room: string | null;
    checked_in_at: string | null;
    customer: { full_name: string | null } | { full_name: string | null }[] | null;
    schedule: { departure_at: string } | { departure_at: string }[] | null;
    seller: { full_name: string } | { full_name: string }[] | null;
    passengers: { is_child: boolean; is_placeholder: boolean }[] | null;
    payments: { amount_cents: number; status: string }[] | null;
  };
  const b = data as unknown as Row;
  const customer = Array.isArray(b.customer) ? b.customer[0] : b.customer;
  const schedule = Array.isArray(b.schedule) ? b.schedule[0] : b.schedule;
  const seller = Array.isArray(b.seller) ? b.seller[0] : b.seller;

  // Pago = pagamento online (site/Pagar.me) OU sinal manual (vendedor)
  const onlinePaid = (b.payments ?? [])
    .filter((p) => p.status === 'paid')
    .reduce((acc, p) => Math.max(acc, p.amount_cents), 0);
  const paidCents = Math.max(onlinePaid, b.amount_paid_cents);

  return {
    ok: true,
    booking: {
      bookingCode: b.booking_code,
      status: b.status,
      customerName: customer?.full_name ?? null,
      departureAt: schedule?.departure_at ?? null,
      passengerCount: b.passenger_count,
      childCount: (b.passengers ?? []).filter((p) => p.is_child).length,
      totalCents: b.total_cents,
      paidCents,
      needsPickup: b.needs_pickup,
      pickupAddress: b.pickup_address,
      pickupRoom: b.pickup_room,
      sellerName: seller?.full_name ?? null,
      checkedInAt: b.checked_in_at,
      pendingNames: (b.passengers ?? []).filter((p) => p.is_placeholder).length,
    },
  };
}

export async function checkInBookingAction(
  rawCode: string
): Promise<
  { ok: true; firstCheckin: boolean } | { ok: false; error: string }
> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, error: 'Código inválido' };

  // RPC roda com o client user-scoped: o guard is_admin/is_sailor(auth.uid())
  // da função precisa do uid da sessão.
  const { supabase } = await requireCheckinStaff();
  const { data, error } = await supabase.rpc('admin_check_in_booking', {
    p_booking_code: code,
  });
  if (error) {
    console.error('[checkInBookingAction]', error);
    if (error.message.includes('names incomplete')) {
      // Regra 28/dez: no bloqueio por nomes, o link de completar os nomes
      // vai AUTOMÁTICO pro WhatsApp do cliente (número da loja/OpenWA) —
      // o marinheiro só pede pra pessoa olhar o celular.
      const sent = await sendPendingNamesLink(code);
      return {
        ok: false,
        error:
          `Faltam nomes de passageiros — embarque bloqueado até preencher todos.` +
          (sent
            ? ' 📲 O link pra completar os nomes FOI ENVIADO agora no WhatsApp do cliente — peça pra ele abrir e preencher na hora.'
            : ' Envie o link do ticket pro cliente completar (não consegui mandar automático pelo WhatsApp).'),
      };
    }
    const msg = error.message.includes('not found')
      ? 'Reserva não encontrada.'
      : error.message.includes('not paid')
        ? 'Reserva ainda não paga — embarque não permitido.'
        : error.message.includes('cancelled')
          ? 'Reserva cancelada — embarque não permitido.'
          : error.message;
    return { ok: false, error: msg };
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return { ok: false, error: 'Falha no check-in.' };

  // Payout de comissão só no PRIMEIRO check-in; nunca bloqueia o embarque
  // (triggerSellerPayout não lança — falha vira retry em /admin/comissoes).
  if (row.first_checkin) {
    const { triggerSellerPayout } = await import('@/lib/seller-payout');
    await triggerSellerPayout(supabase, row.booking_id).catch((e) =>
      console.error('[checkInBookingAction] payout error', e)
    );
  }

  revalidatePath('/admin/reservas');
  revalidatePath('/admin/manifesto');
  revalidatePath('/admin/comissoes');
  return { ok: true, firstCheckin: row.first_checkin };
}

/**
 * Manda o link de completar os nomes (/ticket/CODE/nomes) pro WhatsApp do
 * cliente — disparado automático quando o check-in bloqueia por placeholder.
 * Best-effort: false = não deu (sem telefone, OpenWA fora etc.).
 */
async function sendPendingNamesLink(code: string): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from('bookings')
      .select(
        `booking_code,
         customer:customers ( full_name, phone ),
         passengers:booking_passengers ( is_placeholder )`
      )
      .eq('booking_code', code)
      .maybeSingle();
    if (!data) return false;
    type Row = {
      booking_code: string;
      customer: { full_name: string | null; phone: string | null } | { full_name: string | null; phone: string | null }[] | null;
      passengers: { is_placeholder: boolean }[] | null;
    };
    const b = data as unknown as Row;
    const customer = Array.isArray(b.customer) ? b.customer[0] : b.customer;
    if (!customer?.phone) return false;
    const pending = (b.passengers ?? []).filter((p) => p.is_placeholder).length;

    const siteUrl = (
      process.env.NEXT_PUBLIC_SITE_URL || 'https://www.nautitour.com.br'
    ).replace(/\/$/, '');
    const firstName = customer.full_name?.trim().split(' ')[0];
    const msg =
      `Olá${firstName ? ` ${firstName}` : ''}! Aqui é da Nautitour ⛵\n\n` +
      `Pra liberar o embarque da reserva ${b.booking_code}, falta preencher o nome de ` +
      `${pending} passageiro${pending === 1 ? '' : 's'}. É rapidinho, direto no celular:\n` +
      `👉 ${siteUrl}/ticket/${encodeURIComponent(b.booking_code)}/nomes\n\n` +
      `Preencheu, é só mostrar o QR de novo. 🙌`;

    const { sendWhatsAppText } = await import('@/lib/openwa');
    return await sendWhatsAppText(customer.phone, msg);
  } catch (e) {
    console.error('[sendPendingNamesLink]', e);
    return false;
  }
}

/**
 * Desfaz um embarque marcado por engano (pedido do dono 28/dez: o status
 * do check-in "pode ser alterado manualmente pelo admin, lá nas reservas").
 * SÓ admin/operador — marinheiro não desfaz. A comissão já registrada no
 * 1º check-in NÃO é desfeita (acerto em Comissões, se for o caso).
 */
export async function undoBoardingAction(
  rawCode: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, error: 'Código inválido' };
  const { user } = await requireAdmin();

  const admin = createAdminClient();
  const { data: b } = await admin
    .from('bookings')
    .select('id, status, checked_in_at')
    .eq('booking_code', code)
    .maybeSingle();
  if (!b) return { ok: false, error: 'Reserva não encontrada.' };
  if (b.status !== 'completed') {
    return { ok: false, error: 'Essa reserva não está marcada como embarcada/concluída.' };
  }

  const { error } = await admin
    .from('bookings')
    .update({
      status: 'confirmed',
      checked_in_at: null,
      checked_in_by: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', b.id)
    .eq('status', 'completed');
  if (error) {
    console.error('[undoBoardingAction]', error);
    return { ok: false, error: 'Falha ao desfazer o embarque — tente de novo.' };
  }

  await admin.from('booking_events').insert({
    booking_id: b.id,
    kind: 'checkin_undone',
    actor_user_id: user.id,
    payload: { booking_code: code, previous_checked_in_at: b.checked_in_at },
  });

  revalidatePath('/admin/reservas');
  revalidatePath(`/admin/reservas/${code}`);
  revalidatePath('/admin/manifesto');
  return { ok: true };
}
