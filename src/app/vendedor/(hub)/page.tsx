import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  Star,
  Wallet,
  Link2,
  Trophy,
  CalendarCheck,
  ScanLine,
  Users,
  ClipboardCheck,
  UserCog,
  HandCoins,
  ClipboardList,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUser, isOwnerUser } from '@/lib/admin';
import { getSellerForUser } from '@/lib/staff';
import Logo from '@/components/Logo';
import SalesChart, { type ChartMonth } from '@/components/vendedor/SalesChart';

export const dynamic = 'force-dynamic';

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

// Búzios é UTC-3 fixo (sem DST desde 2019) — deslocamento manual pros
// agrupamentos por dia/mês/semana.
const BRT_MS = 3 * 3600_000;

const MONTH_SHORT = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });
const MONTH_YEAR = new Intl.DateTimeFormat('pt-BR', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});

/** Partes de data no fuso de Búzios. */
function brtParts(iso: string | Date) {
  const d = new Date(new Date(iso).getTime() - BRT_MS);
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth(),
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    /** dias desde a época, em BRT */
    epochDays: Math.floor((new Date(iso).getTime() - BRT_MS) / 86_400_000),
  };
}

/** Semana começando na segunda (1970-01-05 = segunda = semana 0 pra frente). */
function weekIndex(epochDays: number) {
  return Math.floor((epochDays - 4) / 7);
}

type PassengerRow = { is_child: boolean };
type BookingRow = {
  status: string;
  created_at: string;
  passenger_count: number;
  total_cents: number;
  passengers: PassengerRow[] | null;
};

function paxSplit(b: BookingRow): { inteiras: number; meias: number } {
  const passengers = b.passengers ?? [];
  if (passengers.length === 0) {
    // Reserva sem rows de passageiro: trata tudo como inteira.
    return { inteiras: b.passenger_count, meias: 0 };
  }
  const meias = passengers.filter((p) => p.is_child).length;
  return { inteiras: passengers.length - meias, meias };
}

export default async function VendedorInicioPage() {
  // Client user-scoped de propósito: a RLS bookings_seller_select (e a
  // espelhada em booking_passengers) limita a leitura às reservas do próprio
  // vendedor; seller_payouts_seller_select idem pros payouts.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const seller = user ? await getSellerForUser(user.id) : null;

  // Ferramentas da equipe no bento (check-in/passageiros pra operador e
  // admin; aprovações só pro owner). Vendedor comum não vê os cards.
  const isStaff = user ? await isAdminUser(user.id) : false;
  const isOwner = isStaff && user ? await isOwnerUser(user.id) : false;
  // Marinheiro (28/dez): hub só-scanner — o Início dele É o check-in.
  if (!seller && !isStaff && user) {
    const { isSailorUser } = await import('@/lib/admin');
    if (await isSailorUser(user.id)) redirect('/vendedor/checkin');
  }
  let pendingApprovals = 0;
  if (isOwner) {
    const { count } = await createAdminClient()
      .from('seller_neto_requests')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending');
    pendingApprovals = count ?? 0;
  }

  const [{ data: bookingsData }, { data: payoutsData }] = await Promise.all([
    supabase
      .from('bookings')
      .select(
        'status, created_at, passenger_count, total_cents, passengers:booking_passengers ( is_child )'
      )
      .not('seller_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1000),
    supabase.from('seller_payouts').select('amount_cents, status'),
  ]);

  const rows = (bookingsData ?? []) as unknown as BookingRow[];
  // "Venda" = reserva que ficou de pé (sem canceladas/reembolsadas).
  const sold = rows.filter((b) => b.status !== 'cancelled' && b.status !== 'refunded');

  // ---- Hero: vendido até hoje (lifetime) --------------------------------
  let lifeInteiras = 0;
  let lifeMeias = 0;
  for (const b of sold) {
    const { inteiras, meias } = paxSplit(b);
    lifeInteiras += inteiras;
    lifeMeias += meias;
  }

  // ---- Gráfico: pax por dia, mês atual + 2 anteriores -------------------
  const now = new Date();
  const nowBrt = brtParts(now);
  const months: ChartMonth[] = [];
  for (let i = 0; i < 3; i++) {
    const m = nowBrt.m - i;
    const y = nowBrt.y + Math.floor(m / 12);
    const mm = ((m % 12) + 12) % 12;
    const daysInMonth = new Date(Date.UTC(y, mm + 1, 0)).getUTCDate();
    months.push({
      key: `${y}-${String(mm + 1).padStart(2, '0')}`,
      label: MONTH_SHORT.format(new Date(Date.UTC(y, mm, 1))).replace('.', ''),
      days: new Array(daysInMonth).fill(0),
    });
  }
  const monthByKey = new Map(months.map((m) => [m.key, m]));

  // ---- Agregados por booking --------------------------------------------
  const weekSet = new Set<number>();
  const totalsByMonth = new Map<string, number>(); // "YYYY-MM" -> total_cents
  let monthCount = 0;
  let monthPax = 0;
  const currentKey = months[0].key;

  for (const b of sold) {
    const p = brtParts(b.created_at);
    const key = `${p.y}-${String(p.m + 1).padStart(2, '0')}`;
    const pax = b.passengers?.length ? b.passengers.length : b.passenger_count;

    const chartMonth = monthByKey.get(key);
    if (chartMonth) chartMonth.days[p.day - 1] += pax;

    totalsByMonth.set(key, (totalsByMonth.get(key) ?? 0) + b.total_cents);
    weekSet.add(weekIndex(p.epochDays));

    if (key === currentKey) {
      monthCount += 1;
      monthPax += pax;
    }
  }

  // ---- Sequência de semanas vendendo sem falhar --------------------------
  const currentWeek = weekIndex(nowBrt.epochDays);
  let streak = 0;
  // A semana atual ainda não acabou: se não teve venda, a sequência conta a
  // partir da semana passada sem quebrar.
  let w = weekSet.has(currentWeek) ? currentWeek : currentWeek - 1;
  while (weekSet.has(w)) {
    streak += 1;
    w -= 1;
  }

  // ---- Melhor mês ---------------------------------------------------------
  let bestCents = 0;
  let bestKey: string | null = null;
  for (const [key, cents] of totalsByMonth) {
    if (cents > bestCents) {
      bestCents = cents;
      bestKey = key;
    }
  }
  const bestLabel = bestKey
    ? MONTH_YEAR.format(new Date(Date.UTC(Number(bestKey.slice(0, 4)), Number(bestKey.slice(5)) - 1, 1)))
    : null;

  // ---- A receber ----------------------------------------------------------
  const pendingCents = (payoutsData ?? [])
    .filter((p) => p.status === 'pending' || p.status === 'failed')
    .reduce((acc, p) => acc + p.amount_cents, 0);

  // ---- Saudação -----------------------------------------------------------
  const greeting = nowBrt.hour < 12 ? 'Bom dia,' : nowBrt.hour < 18 ? 'Boa tarde,' : 'Boa noite,';
  const fullName = seller?.full_name ?? '';
  const firstName = fullName.split(' ')[0] || 'vendedor';
  const nameParts = fullName.trim().split(/\s+/);
  const initials = (
    (nameParts[0]?.[0] ?? 'V') + (nameParts.length > 1 ? nameParts[nameParts.length - 1][0] : '')
  ).toUpperCase();

  return (
    <div className="space-y-4">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 pt-1">
        <Logo size="sm" variant="charcoal" href="/vendedor" className="!h-7 !w-auto" />
        <Link
          href="/vendedor/perfil"
          className="flex items-center gap-2.5 min-w-0"
          aria-label="Abrir perfil"
        >
          <span className="text-right leading-tight min-w-0">
            <span className="block text-[11px] text-[#8A8A8A]">{greeting}</span>
            <span className="block text-sm font-bold text-[#141414] truncate">{firstName}</span>
          </span>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0B3135] text-sm font-bold text-white border-[3px] border-white shadow-sm">
            {initials}
          </span>
        </Link>
      </header>

      {/* Hero degradê do mar */}
      <section className="rounded-[28px] p-6 text-white bg-[radial-gradient(180px_120px_at_80%_0%,rgba(32,192,152,0.38),transparent_70%),linear-gradient(160deg,#072A2E_0%,#075A5E_55%,#09959C_100%)]">
        <p className="text-xs font-medium text-[#9FD3D6]">Vendido por você até hoje</p>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="text-5xl font-bold tracking-tight">{lifeInteiras}</span>
          <span className="text-sm font-semibold text-[#9FD3D6]">
            {lifeInteiras === 1 ? 'inteira' : 'inteiras'} + {lifeMeias}{' '}
            {lifeMeias === 1 ? 'meia' : 'meias'}
          </span>
        </p>
        <SalesChart months={months} />
      </section>

      {/* Sequência */}
      <section className="rounded-[28px] bg-white p-5 flex items-center gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#C8921B]/12">
          <Star size={20} className="text-[#C8921B] fill-[#C8921B]" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#141414]">Sua sequência</p>
          <p className="text-xs text-[#8A8A8A] mt-0.5">
            {streak > 0 ? (
              <>
                <span className="font-semibold text-[#C8921B]">
                  {streak} {streak === 1 ? 'semana' : 'semanas'}
                </span>{' '}
                vendendo sem falhar
              </>
            ) : (
              'Faça uma venda esta semana pra começar sua sequência'
            )}
          </p>
        </div>
      </section>

      {/* Bento 2×2 */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-[28px] bg-white p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFEFED]">
            <CalendarCheck size={17} className="text-[#0B3135]" />
          </span>
          <p className="mt-3 text-2xl font-bold tracking-tight text-[#141414]">{monthCount}</p>
          <p className="text-[11px] text-[#8A8A8A] mt-0.5">
            vendas no mês · {monthPax} pax
          </p>
        </div>

        <Link href="/vendedor/comissoes" className="rounded-[28px] bg-white p-5 block">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#075A5E]/10">
            <Wallet size={17} className="text-[#075A5E]" />
          </span>
          <p className="mt-3 text-2xl font-bold tracking-tight text-[#075A5E]">
            {PRICE.format(pendingCents / 100)}
          </p>
          <p className="text-[11px] text-[#8A8A8A] mt-0.5">a receber</p>
        </Link>

        <Link href="/vendedor/perfil" className="rounded-[28px] bg-white p-5 block min-w-0">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFEFED]">
            <Link2 size={17} className="text-[#0B3135]" />
          </span>
          <p className="mt-3 text-sm font-bold tracking-tight text-[#141414] font-mono truncate">
            {seller?.ref_code ? `/v/${seller.ref_code}` : 'Criar código'}
          </p>
          <p className="text-[11px] text-[#8A8A8A] mt-0.5">meu link</p>
        </Link>

        <div className="rounded-[28px] bg-white p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C8921B]/12">
            <Trophy size={17} className="text-[#C8921B]" />
          </span>
          <p className="mt-3 text-lg font-bold tracking-tight text-[#141414]">
            {bestCents > 0 ? PRICE.format(bestCents / 100) : '—'}
          </p>
          <p className="text-[11px] text-[#8A8A8A] mt-0.5 capitalize">
            melhor mês{bestLabel ? ` · ${bestLabel.replace('.', '')}` : ''}
          </p>
        </div>
      </section>

      {/* Ferramentas da equipe — só admin/operador vê (vendedor comum não) */}
      {isStaff && (
        <section>
          <p className="px-1 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#075A5E]">
            Operação · equipe
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/vendedor/checkin" className="rounded-[28px] bg-white p-5 block">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B3135]/10">
                <ScanLine size={17} className="text-[#0B3135]" />
              </span>
              <p className="mt-3 text-sm font-bold tracking-tight text-[#141414]">Check-in</p>
              <p className="text-[11px] text-[#8A8A8A] mt-0.5">scanner QR de embarque</p>
            </Link>

            <Link
              href="/vendedor/checkin/passageiros"
              className="rounded-[28px] bg-white p-5 block"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B3135]/10">
                <Users size={17} className="text-[#0B3135]" />
              </span>
              <p className="mt-3 text-sm font-bold tracking-tight text-[#141414]">
                Passageiros
              </p>
              <p className="text-[11px] text-[#8A8A8A] mt-0.5">planilha das saídas de hoje</p>
            </Link>

            <Link href="/vendedor/reservas-gerais" className="rounded-[28px] bg-white p-5 block">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B3135]/10">
                <ClipboardList size={17} className="text-[#0B3135]" />
              </span>
              <p className="mt-3 text-sm font-bold tracking-tight text-[#141414]">Reservas</p>
              <p className="text-[11px] text-[#8A8A8A] mt-0.5">todas, com busca e filtros</p>
            </Link>

            <Link href="/vendedor/usuarios" className="rounded-[28px] bg-white p-5 block">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B3135]/10">
                <UserCog size={17} className="text-[#0B3135]" />
              </span>
              <p className="mt-3 text-sm font-bold tracking-tight text-[#141414]">Usuários</p>
              <p className="text-[11px] text-[#8A8A8A] mt-0.5">
                operadores, vendedores e marinheiros
              </p>
            </Link>

            <Link href="/vendedor/comissoes-equipe" className="rounded-[28px] bg-white p-5 block">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#075A5E]/10">
                <HandCoins size={17} className="text-[#075A5E]" />
              </span>
              <p className="mt-3 text-sm font-bold tracking-tight text-[#141414]">
                Comissões
              </p>
              <p className="text-[11px] text-[#8A8A8A] mt-0.5">pagar comissões da equipe</p>
            </Link>

            <Link href="/vendedor/devedores" className="rounded-[28px] bg-white p-5 block">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C8921B]/12">
                <Wallet size={17} className="text-[#C8921B]" />
              </span>
              <p className="mt-3 text-sm font-bold tracking-tight text-[#141414]">Devedores</p>
              <p className="text-[11px] text-[#8A8A8A] mt-0.5">saldo devedor dos vendedores</p>
            </Link>

            {isOwner && (
              <Link
                href="/vendedor/aprovacoes"
                className="rounded-[28px] bg-white p-5 block col-span-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C8921B]/12">
                      <ClipboardCheck size={17} className="text-[#C8921B]" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold tracking-tight text-[#141414]">
                        Aprovações
                      </span>
                      <span className="block text-[11px] text-[#8A8A8A] mt-0.5">
                        pedidos de neto dos operadores
                      </span>
                    </span>
                  </div>
                  {pendingApprovals > 0 && (
                    <span className="shrink-0 inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-[#C00010] px-2 text-xs font-bold text-white">
                      {pendingApprovals}
                    </span>
                  )}
                </div>
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
