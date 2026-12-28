import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUser } from '@/lib/admin';
import { computeBookingStages } from '@/lib/booking-stages';
import { paymentSummary } from '@/lib/payment-summary';
import SendNamesLink from './SendNamesLink';
import MarkBoardedButton from '@/app/admin/reservas/[code]/MarkBoardedButton';
import UndoBoardingButton from '@/app/admin/reservas/[code]/UndoBoardingButton';
import RegisterStorePaymentButton from '@/app/admin/reservas/[code]/RegisterStorePaymentButton';

export const dynamic = 'force-dynamic';

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const DATE_TIME = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'long',
  day: '2-digit',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

const METHOD_LABEL: Record<string, string> = {
  pix: 'PIX',
  cash: 'Dinheiro',
  credit_card: 'Cartão de crédito',
  debit_card: 'Cartão de débito',
};

// Origem SIMPLIFICADA (pedido do dono 26/dez: "google, meta, whats,
// site..."). traffic_source vem do cookie nt_src (middleware, desde 26/12).
function simpleTraffic(src: string | null): string | null {
  if (!src) return null;
  if (src.startsWith('google-ads')) return 'Google';
  if (src === 'meta-ads') return 'Meta';
  if (src.startsWith('utm:')) {
    const name = src.slice(4).split('/')[0].toLowerCase();
    if (name.includes('whats')) return 'Whats';
    if (name.includes('instagram') || name.includes('facebook') || name === 'meta')
      return 'Meta';
    if (name.includes('google')) return 'Google';
    return name.charAt(0).toUpperCase() + name.slice(1);
  }
  return src;
}

const STATUS_LABEL: Record<string, string> = {
  confirmed: 'Confirmada',
  completed: 'Embarcada',
  cancelled: 'Cancelada',
  refunded: 'Reembolsada',
  pending_payment: 'Pendente',
};

export default async function VendedorReservaDetailPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  const SELECT = `
      id, booking_code, status, passenger_count, total_cents, amount_paid_cents,
      manual_payment_method, needs_pickup, pickup_address, pickup_room, notes,
      checked_in_at, created_at, customer_id,
      expires_at, traffic_source, coupon_code, discount_cents,
      schedule:tour_schedules ( departure_at, pier:embarkation_piers ( name, address ) ),
      tour:tours ( name, duration_minutes ),
      seller:sellers ( full_name, ref_code ),
      passengers:booking_passengers ( full_name, is_child, is_free, is_placeholder )
      `;

  // Client user-scoped: se a reserva não é do vendedor (ou da agência dele),
  // a RLS esconde a row e a página responde 404 — EXCETO pra admin/operador
  // (isStaff), que pode abrir qualquer reserva pelo hub e ganha o bloco de
  // operação (embarque concluído + registrar pagamento na loja).
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isStaff = user ? await isAdminUser(user.id) : false;

  let { data: booking } = await supabase
    .from('bookings')
    .select(SELECT)
    .eq('booking_code', code)
    .maybeSingle();
  if (!booking && isStaff) {
    const res = await createAdminClient()
      .from('bookings')
      .select(SELECT)
      .eq('booking_code', code)
      .maybeSingle();
    booking = res.data;
  }

  if (!booking) notFound();

  // Pago × falta consolidado (sinal + cobranças pagas) pro bloco de
  // operação do staff. payments não é legível pelo client do vendedor,
  // então vem do admin client — só quando é staff olhando.
  let staffPayments: {
    amount_cents: number;
    status: string;
    payment_method: string | null;
    pagarme_charge_id: string | null;
    paid_at: string | null;
  }[] = [];
  if (isStaff) {
    const { data: payRows } = await createAdminClient()
      .from('payments')
      .select('amount_cents, status, payment_method, pagarme_charge_id, paid_at')
      .eq('booking_id', (booking as { id: string }).id)
      .order('created_at');
    staffPayments = payRows ?? [];
  }

  type PierJoined = { name: string; address: string | null };
  type Row = {
    id: string;
    booking_code: string;
    status: string;
    passenger_count: number;
    total_cents: number;
    amount_paid_cents: number;
    manual_payment_method: string | null;
    needs_pickup: boolean;
    pickup_address: string | null;
    pickup_room: string | null;
    notes: string | null;
    checked_in_at: string | null;
    created_at: string;
    customer_id: string | null;
    expires_at: string | null;
    traffic_source: string | null;
    coupon_code: string | null;
    discount_cents: number | null;
    seller:
      | { full_name: string; ref_code: string | null }
      | { full_name: string; ref_code: string | null }[]
      | null;
    schedule:
      | { departure_at: string; pier: PierJoined | PierJoined[] | null }
      | { departure_at: string; pier: PierJoined | PierJoined[] | null }[]
      | null;
    tour:
      | { name: string; duration_minutes: number | null }
      | { name: string; duration_minutes: number | null }[]
      | null;
    passengers:
      | {
          full_name: string;
          is_child: boolean;
          is_free: boolean;
          is_placeholder: boolean;
        }[]
      | null;
  };
  const b = booking as unknown as Row;
  const schedule = Array.isArray(b.schedule) ? b.schedule[0] : b.schedule;
  const pier = schedule
    ? Array.isArray(schedule.pier)
      ? schedule.pier[0]
      : schedule.pier
    : null;
  const tour = Array.isArray(b.tour) ? b.tour[0] : b.tour;
  const remaining = b.total_cents - b.amount_paid_cents;

  const isDead = b.status === 'cancelled' || b.status === 'refunded';
  const passengers = b.passengers ?? [];
  const pendingNames = passengers.filter((p) => p.is_placeholder).length;

  const stages = isDead
    ? null
    : computeBookingStages({
        status: b.status,
        pendingNames,
        checkedInAt: b.checked_in_at,
        departureAt: schedule?.departure_at ?? null,
        durationMinutes: tour?.duration_minutes ?? null,
      });

  const namesUrl = `${(process.env.NEXT_PUBLIC_SITE_URL || 'https://nautitour-website.vercel.app').replace(/\/$/, '')}/ticket/${b.booking_code}/nomes`;

  // Telefone do cliente pro botão de WhatsApp: a tabela customers não é
  // legível pelo client user-scoped do vendedor, então buscamos com o
  // admin client (service role). Seguro aqui: a RLS já validou o acesso
  // do vendedor a ESTA reserva no fetch user-scoped acima — se não fosse
  // dele, teríamos dado 404 antes de chegar neste ponto.
  let customerPhone: string | null = null;
  let customerFirstName: string | null = null;
  if (pendingNames > 0 && !isDead && b.customer_id) {
    const admin = createAdminClient();
    const { data: customer } = await admin
      .from('customers')
      .select('phone, full_name')
      .eq('id', b.customer_id)
      .maybeSingle();
    customerPhone = customer?.phone ?? null;
    customerFirstName = customer?.full_name?.trim().split(/\s+/)[0] ?? null;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link
          href="/vendedor/reservas"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-charcoal-500)] hover:text-[var(--color-charcoal-900)] mb-3"
        >
          <ArrowLeft size={14} /> Minhas reservas
        </Link>
        <h1 className="font-mono text-2xl font-bold text-[var(--color-charcoal-900)]">
          {b.booking_code}
        </h1>
        <p className="text-sm text-[var(--color-charcoal-500)] mt-1">
          {tour?.name} · {STATUS_LABEL[b.status] ?? b.status}
          {b.checked_in_at && ' · embarque realizado'}
        </p>
      </div>

      {(b.status === 'confirmed' || b.status === 'completed') && (
        <a
          href={`/ticket/${b.booking_code}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-red-600)] text-white text-sm font-semibold py-2.5 px-5 hover:bg-[var(--color-red-700)] transition-colors"
        >
          Ver ticket de embarque (envie ao cliente)
          <ExternalLink size={14} />
        </a>
      )}

      {/* Bloco de operação — só admin/operador (vendedor comum não vê):
          registrar pagamento na loja, embarque concluído e a ORIGEM
          completa da venda (link /v/, anúncio, cupom, métodos pagos). */}
      {isStaff &&
        (() => {
          const pay = paymentSummary({
            totalCents: b.total_cents,
            amountPaidCents: b.amount_paid_cents,
            payments: staffPayments,
          });
          const canPay =
            pay.dueCents > 0 && (b.status === 'confirmed' || b.status === 'completed');
          const canBoard = b.status === 'confirmed' && !b.checked_in_at;
          const canUndoBoard = b.status === 'completed';
          const sellerJ = Array.isArray(b.seller) ? b.seller[0] : b.seller;
          // Origem numa linha só, simplificada: anúncio (Google/Meta/...),
          // vendedor (manual = sem soft-hold; link /v/ = site + seller) e
          // fallback Site.
          const origem: string[] = [];
          const ads = simpleTraffic(b.traffic_source);
          if (ads) origem.push(ads);
          if (sellerJ) {
            const nome = sellerJ.full_name.split(' ')[0];
            origem.push(b.expires_at ? `link de ${nome}` : `vendedor ${nome} (manual)`);
          }
          if (origem.length === 0) origem.push('Site');
          const paidRows = staffPayments.filter((p) => p.status === 'paid');
          return (
            <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6 space-y-3">
              <h2 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-charcoal-500)]">
                Operação · equipe
              </h2>
              {!isDead && (
                <>
                  <p
                    className={`text-sm font-semibold ${
                      pay.dueCents > 0 ? 'text-amber-800' : 'text-emerald-700'
                    }`}
                  >
                    {pay.dueCents > 0
                      ? `💰 ${PRICE.format(pay.paidCents / 100)} pago · falta ${PRICE.format(pay.dueCents / 100)}`
                      : '✅ Pagamento completo'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {canPay && (
                      <RegisterStorePaymentButton
                        bookingCode={b.booking_code}
                        dueCents={pay.dueCents}
                      />
                    )}
                    {canBoard && <MarkBoardedButton bookingCode={b.booking_code} />}
                    {!canBoard && b.checked_in_at && (
                      <span className="text-xs font-semibold text-emerald-700">
                        ✅ Embarque realizado
                      </span>
                    )}
                    {canUndoBoard && <UndoBoardingButton bookingCode={b.booking_code} />}
                  </div>
                </>
              )}

              <div className="space-y-1 border-t border-black/5 pt-3 text-xs text-[var(--color-charcoal-600)]">
                <p>
                  <span className="font-semibold text-[var(--color-charcoal-900)]">Origem:</span>{' '}
                  {origem.join(' · ')}
                </p>
                {b.coupon_code && (
                  <p>
                    <span className="font-semibold text-[var(--color-charcoal-900)]">Cupom:</span>{' '}
                    {b.coupon_code}
                    {b.discount_cents ? ` (−${PRICE.format(b.discount_cents / 100)})` : ''}
                  </p>
                )}
                {b.amount_paid_cents > 0 && (
                  <p>
                    <span className="font-semibold text-[var(--color-charcoal-900)]">
                      Sinal com o vendedor:
                    </span>{' '}
                    {PRICE.format(b.amount_paid_cents / 100)}
                    {b.manual_payment_method
                      ? ` · ${METHOD_LABEL[b.manual_payment_method] ?? b.manual_payment_method}`
                      : ''}
                  </p>
                )}
                {paidRows.map((p, i) => (
                  <p key={i}>
                    <span className="font-semibold text-[var(--color-charcoal-900)]">
                      Pagamento:
                    </span>{' '}
                    {PRICE.format(p.amount_cents / 100)} ·{' '}
                    {METHOD_LABEL[p.payment_method ?? ''] ?? p.payment_method ?? '—'}
                    {p.pagarme_charge_id ? ' (Pagar.me)' : ' (na loja)'}
                  </p>
                ))}
                {paidRows.length === 0 && b.amount_paid_cents === 0 && (
                  <p className="text-[#8A8A8A]">Nenhum pagamento registrado.</p>
                )}
              </div>
            </div>
          );
        })()}

      {stages && (
        <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6">
          <h2 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-charcoal-500)] mb-4">
            Acompanhamento
          </h2>
          <ol className="space-y-0">
            {stages.map((s, i) => (
              <li key={s.key} className="relative flex gap-3 pb-4 last:pb-0">
                {i < stages.length - 1 && (
                  <span
                    aria-hidden
                    className={`absolute left-[7px] top-4 bottom-0 w-px ${
                      s.done ? 'bg-emerald-300' : 'bg-[var(--color-charcoal-100)]'
                    }`}
                  />
                )}
                <span
                  aria-hidden
                  className={`relative mt-0.5 h-[15px] w-[15px] shrink-0 rounded-full border-2 ${
                    s.done
                      ? 'border-emerald-500 bg-emerald-500'
                      : s.current
                        ? 'border-[#C00010] bg-white animate-pulse'
                        : 'border-[var(--color-charcoal-200)] bg-white'
                  }`}
                />
                <span className="min-w-0">
                  <span
                    className={`block text-sm leading-tight ${
                      s.done
                        ? 'font-semibold text-[var(--color-charcoal-900)]'
                        : s.current
                          ? 'font-semibold text-[#C00010]'
                          : 'text-[var(--color-charcoal-500)]'
                    }`}
                  >
                    {s.label}
                  </span>
                  {s.detail && (
                    <span className="mt-0.5 block text-xs text-[var(--color-charcoal-500)]">
                      {s.detail}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {pendingNames > 0 && !isDead && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 space-y-3">
          <p className="text-sm font-semibold text-amber-900">
            Faltam {pendingNames} nome{pendingNames === 1 ? '' : 's'} de
            passageiro — o cliente completa pelo link:
          </p>
          <p className="break-all font-mono text-xs text-amber-800">{namesUrl}</p>
          <SendNamesLink
            url={namesUrl}
            customerPhone={customerPhone}
            customerFirstName={customerFirstName}
            bookingCode={b.booking_code}
          />
        </div>
      )}

      <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6">
        <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
          {schedule?.departure_at && (
            <Item label="Saída">
              <span className="capitalize">
                {DATE_TIME.format(new Date(schedule.departure_at))}
              </span>
            </Item>
          )}
          {pier && (
            <Item label="Embarque">
              {pier.name}
              {pier.address && (
                <span className="block text-xs text-[var(--color-charcoal-500)]">
                  {pier.address}
                </span>
              )}
            </Item>
          )}
          <Item label="Total">
            <strong>{PRICE.format(b.total_cents / 100)}</strong>
          </Item>
          <Item label="Sinal recebido">
            {PRICE.format(b.amount_paid_cents / 100)}
            {b.manual_payment_method && (
              <span className="block text-xs text-[var(--color-charcoal-500)]">
                {METHOD_LABEL[b.manual_payment_method] ?? b.manual_payment_method}
              </span>
            )}
          </Item>
          <Item label="Falta receber (presencial)">
            <span className={remaining > 0 ? 'text-[var(--color-red-600)] font-semibold' : ''}>
              {PRICE.format(Math.max(0, remaining) / 100)}
            </span>
          </Item>
          {b.needs_pickup && (
            <Item label="Pickup">
              {b.pickup_address}
              {b.pickup_room && (
                <span className="block text-xs text-[var(--color-charcoal-500)]">
                  Quarto {b.pickup_room}
                </span>
              )}
            </Item>
          )}
          {b.notes && (
            <Item label="Observações" full>
              {b.notes}
            </Item>
          )}
          <Item label="Passageiros" full>
            <ul className="space-y-0.5">
              {passengers.map((p, i) => (
                <li key={i} className="text-sm">
                  {p.is_placeholder ? (
                    <span className="italic text-[var(--color-charcoal-400)]">A informar</span>
                  ) : (
                    p.full_name
                  )}
                  {p.is_child && (
                    <span className="ml-2 text-xs text-[var(--color-charcoal-500)]">(meia)</span>
                  )}
                  {p.is_free && (
                    <span className="ml-2 text-xs text-[var(--color-charcoal-500)]">
                      (free · até 5 anos)
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Item>
        </dl>
      </div>
    </div>
  );
}

function Item({
  label,
  full,
  children,
}: {
  label: string;
  full?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={full ? 'md:col-span-2' : undefined}>
      <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-charcoal-500)] mb-1">
        {label}
      </dt>
      <dd className="text-[var(--color-charcoal-900)]">{children}</dd>
    </div>
  );
}
