'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Plus, QrCode, Trash2 } from 'lucide-react';
import { createSellerBookingAction } from './actions';
import SchedulePicker from './SchedulePicker';

export type ScheduleOption = {
  id: string;
  departureAt: string;
  tourName: string;
  isTest: boolean;
  /** Lancha privativa: preço fixo do barco (não multiplica por passageiro). */
  perSlot: boolean;
  seatsAvailable: number;
  unitPriceCents: number | null;
};

// Categorias: inteira | meia (6–10 anos, paga metade) | free (até 5 anos,
// não paga e não entra na comissão — migration 055).
type Passenger = { full_name: string; is_child: boolean; is_free: boolean };

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });


const inputClass =
  'w-full border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2 text-sm text-[var(--color-charcoal-900)] focus:outline-none focus:border-[var(--color-red-600)] focus:ring-2 focus:ring-[var(--color-red-100)] transition-colors';

const labelClass = 'block text-xs font-semibold text-[var(--color-charcoal-500)] mb-1';

export default function NovaReservaForm({
  schedules,
  isStaff,
  canPickup,
  netoCents = null,
  canOwe = false,
  isOwner = false,
}: {
  schedules: ScheduleOption[];
  /** Equipe (admins): pode lançar sem sinal e "pago total na loja". */
  isStaff: boolean;
  /** Pega nas pousadas — o operador habilita por vendedor. */
  canPickup: boolean;
  /** Neto do vendedor logado — pra pré-calcular a comissão (sinal). */
  netoCents?: number | null;
  /** Autorizado a ficar devendo: pode receber sinal acima da comissão. */
  canOwe?: boolean;
  /** Dono (owner): vê tudo, inclusive "Pago total na loja". */
  isOwner?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  const [scheduleId, setScheduleId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  // CPF: obrigatório quando a cobrança vai pro PIX/link — a antifraude da
  // Stone (Pagar.me) recusa a cobrança sem documento do pagador.
  const [customerCpf, setCustomerCpf] = useState('');
  const [passengers, setPassengers] = useState<Passenger[]>([
    { full_name: '', is_child: false, is_free: false },
  ]);
  // Voucher por quantidade: lança só as quantidades e o CLIENTE completa os
  // nomes pelo link do ticket (o check-in bloqueia até completar).
  const [nomesDepois, setNomesDepois] = useState(false);
  const [qtdInteiras, setQtdInteiras] = useState('');
  const [qtdMeias, setQtdMeias] = useState('');
  const [qtdFree, setQtdFree] = useState('');
  const [method, setMethod] = useState<'pix' | 'cash' | 'credit_card' | 'debit_card'>('pix');
  const [paidBRL, setPaidBRL] = useState('');
  // O vendedor digitou o sinal na mão? Enquanto não, o campo acompanha a
  // comissão calculada (regra do dono 28/dez: sinal = comissão).
  const [paidTouched, setPaidTouched] = useState(false);
  // Como cobrar (simplificado 28/dez): 'manual' (recebi na mão: o sinal é a
  // SUA COMISSÃO; o resto o cliente paga na loja) | 'pix_now' | 'pix_link'
  // (os dois cobram o VALOR TOTAL via Pagar.me — sem pagamento misto).
  const [cobranca, setCobranca] = useState<
    'manual' | 'loja_total' | 'pix_now' | 'pix_link'
  >('manual');
  const [linkResult, setLinkResult] = useState<{ code: string; url: string } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  // QR do LINK de pagamento (a URL /p/CODIGO, não o PIX): o cliente escaneia
  // e abre a página pra pagar no próprio celular (pedido do dono, 21/dez).
  // Guarda a URL junto do data-URI pra nunca mostrar QR de uma venda anterior.
  const [linkQrFor, setLinkQrFor] = useState<{ url: string; uri: string } | null>(null);
  const linkQr = linkResult && linkQrFor?.url === linkResult.url ? linkQrFor.uri : null;

  useEffect(() => {
    if (!linkResult) return;
    let cancelled = false;
    const { url } = linkResult;
    import('qrcode').then((QRCode) =>
      QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 1, width: 480 })
        .then((uri) => {
          if (!cancelled) setLinkQrFor({ url, uri });
        })
        .catch(() => {
          // sem QR, o link copiável continua funcionando
        })
    );
    return () => {
      cancelled = true;
    };
  }, [linkResult]);
  const [needsPickup, setNeedsPickup] = useState(false);
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupRoom, setPickupRoom] = useState('');
  const [notes, setNotes] = useState('');

  const selected = schedules.find((s) => s.id === scheduleId) ?? null;

  const parseQty = (v: string) => Math.max(0, Math.min(200, Math.floor(Number(v) || 0)));
  const nInteiras = parseQty(qtdInteiras);
  const nMeias = parseQty(qtdMeias);
  const nFree = parseQty(qtdFree);

  // Lista efetiva enviada à RPC. No modo quantidade, são PLACEHOLDERS sem
  // nome — o cliente completa pelo link do ticket (check-in bloqueia até lá).
  const effectivePassengers: Passenger[] = nomesDepois
    ? [
        ...Array.from({ length: nInteiras }, () => ({
          full_name: '',
          is_child: false,
          is_free: false,
        })),
        ...Array.from({ length: nMeias }, () => ({
          full_name: '',
          is_child: true,
          is_free: false,
        })),
        ...Array.from({ length: nFree }, () => ({
          full_name: '',
          is_child: false,
          is_free: true,
        })),
      ]
    : passengers.filter((p) => p.full_name.trim().length > 0);

  const fullCount = effectivePassengers.filter((p) => !p.is_child && !p.is_free).length;
  const childCount = effectivePassengers.filter((p) => p.is_child && !p.is_free).length;
  const freeCount = effectivePassengers.filter((p) => p.is_free).length;
  const paxCount = effectivePassengers.length;

  const totalCents = useMemo(() => {
    if (!selected?.unitPriceCents) return null;
    const unit = selected.unitPriceCents;
    if (selected.perSlot) return unit; // lancha: preço fixo do barco
    // Free (até 5 anos) não paga.
    return unit * fullCount + Math.floor(unit / 2) * childCount;
  }, [selected, fullCount, childCount]);

  function setPassenger(i: number, patch: Partial<Passenger>) {
    setPassengers((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  }

  const parseBRL = (v: string) => Math.round((Number(v.replace(',', '.')) || 0) * 100);

  // Comissão do vendedor NESSA venda (mesma fórmula do payout):
  // total − neto×inteiras − floor(neto/2)×meias. É o sinal que o vendedor
  // de rua fica na mão; o resto o cliente paga na loja.
  const commissionCents = useMemo(() => {
    if (totalCents == null || netoCents == null || selected?.perSlot) return null;
    return Math.max(
      0,
      totalCents - netoCents * fullCount - Math.floor(netoCents / 2) * childCount
    );
  }, [totalCents, netoCents, selected, fullCount, childCount]);

  // Pré-preenche o sinal com a comissão enquanto o vendedor não digitar
  // outro valor (staff começa em branco: pode lançar sem sinal). Valor
  // DERIVADO, sem setState em effect (gotcha #7 — react-hooks).
  const commissionBRL =
    commissionCents != null && commissionCents > 0
      ? (commissionCents / 100).toFixed(2).replace('.', ',')
      : '';
  const effectivePaidBRL = !isStaff && !paidTouched ? commissionBRL : paidBRL;

  function submit() {
    setErr(null);
    const amountPaidCents =
      cobranca === 'manual'
        ? parseBRL(effectivePaidBRL)
        : cobranca === 'loja_total'
          ? (totalCents ?? 0)
          : 0;
    // Vendedor comum sem autorização: sinal na mão até a comissão.
    if (
      cobranca === 'manual' &&
      !isStaff &&
      !canOwe &&
      commissionCents != null &&
      amountPaidCents > commissionCents
    ) {
      setErr(
        `O sinal na mão pode ir até a sua comissão (${PRICE.format(commissionCents / 100)}). Acima disso, só vendedores autorizados pelo operador.`
      );
      return;
    }
    startTransition(async () => {
      const res = await createSellerBookingAction({
        scheduleId,
        customerName,
        customerPhone,
        customerEmail: customerEmail || null,
        customerCpf: customerCpf || null,
        passengers: effectivePassengers,
        amountPaidCents,
        manualPaymentMethod: method,
        needsPickup,
        pickupAddress: needsPickup ? pickupAddress : null,
        pickupRoom: needsPickup ? pickupRoom : null,
        notes: notes || null,
        chargeMode: cobranca === 'pix_now' || cobranca === 'pix_link' ? 'pix' : 'manual',
      });
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      if (cobranca === 'pix_now') {
        // Mostra o QR direto pro cliente escanear na hora.
        router.push(`/p/${encodeURIComponent(res.bookingCode)}`);
        return;
      }
      if (cobranca === 'pix_link') {
        setLinkResult({
          code: res.bookingCode,
          url: `${window.location.origin}/p/${encodeURIComponent(res.bookingCode)}`,
        });
        return;
      }
      router.push(`/vendedor/reservas/${res.bookingCode}`);
    });
  }

  async function copyLink() {
    if (!linkResult) return;
    try {
      await navigator.clipboard.writeText(linkResult.url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // clipboard indisponível
    }
  }

  // Venda criada no modo "link de pagamento": tela de sucesso com o link
  // pra enviar ao cliente (vale 1h — 30 min se o passeio é hoje; depois a
  // reserva expira sozinha).
  if (linkResult) {
    const msg =
      `Olá${customerName.trim() ? ` ${customerName.trim().split(' ')[0]}` : ''}! ` +
      `Sua reserva ${linkResult.code} na Nautitour está quase pronta 🎉 ` +
      `Finalize o pagamento por este link (sua vaga fica guardada por 1 hora): ${linkResult.url}`;
    return (
      <div className="rounded-2xl border border-emerald-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-10 h-10 rounded-full bg-emerald-50 text-emerald-600">
            <Check size={20} />
          </span>
          <div>
            <h2 className="text-base font-bold text-[var(--color-charcoal-900)]">
              Reserva {linkResult.code} criada!
            </h2>
            <p className="text-xs text-[var(--color-charcoal-500)]">
              Agora envie o link de pagamento pro cliente — a vaga fica
              guardada por <strong>1 hora</strong> (30 min quando o passeio é hoje).
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <input
            readOnly
            value={linkResult.url}
            className="flex-1 border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2.5 font-mono text-xs text-[var(--color-charcoal-700)] bg-[var(--color-charcoal-50)]"
          />
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-[var(--color-red-600)] text-[var(--color-red-600)] hover:bg-[var(--color-red-50)]"
          >
            {linkCopied ? <Check size={14} /> : <Copy size={14} />}
            {linkCopied ? 'Copiado!' : 'Copiar'}
          </button>
        </div>

        {linkQr && (
          <div className="rounded-xl border border-[var(--color-charcoal-100)] bg-[var(--color-charcoal-50)] p-4 flex flex-col items-center gap-2">
            {/* QR do LINK de pagamento: o cliente escaneia com a câmera e cai
                na página /p/CODIGO pra pagar — não é o QR do PIX. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={linkQr}
              alt="QR code do link de pagamento"
              width={200}
              height={200}
              className="rounded-lg bg-white p-2"
            />
            <p className="text-[11px] text-center text-[var(--color-charcoal-500)] leading-snug">
              <strong>QR do link de pagamento</strong> — o cliente escaneia com
              a câmera e a página de pagamento abre no celular dele.
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(msg)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold py-2.5 px-5 transition-colors"
          >
            Enviar no WhatsApp
          </a>
          <a
            href={`/p/${encodeURIComponent(linkResult.code)}`}
            className="rounded-xl border border-[var(--color-charcoal-200)] text-[var(--color-charcoal-700)] text-sm font-semibold py-2.5 px-5 hover:bg-[var(--color-charcoal-50)] transition-colors"
          >
            Abrir página de pagamento
          </a>
          <button
            type="button"
            onClick={() => router.push(`/vendedor/reservas/${linkResult.code}`)}
            className="rounded-xl border border-[var(--color-charcoal-200)] text-[var(--color-charcoal-700)] text-sm font-semibold py-2.5 px-5 hover:bg-[var(--color-charcoal-50)] transition-colors"
          >
            Ver reserva
          </button>
        </div>
      </div>
    );
  }

  const amountInHandCents = cobranca === 'manual' ? parseBRL(effectivePaidBRL) : 0;
  const canSubmit =
    !!scheduleId &&
    customerName.trim().length >= 3 &&
    customerPhone.trim().length >= 8 &&
    paxCount > 0 &&
    // Free não paga — precisa de pelo menos 1 pagante.
    fullCount + childCount > 0 &&
    (!selected || paxCount <= selected.seatsAvailable) &&
    // Recebi na mão: vendedor normal registra o sinal (= comissão).
    // Nos modos PIX o cliente paga o TOTAL — nada na mão.
    (isStaff || cobranca !== 'manual' || amountInHandCents > 0) &&
    // Pago total na loja: precisa do total calculado.
    (cobranca !== 'loja_total' || totalCents != null) &&
    // PIX/link: antifraude da Stone exige o CPF do pagador.
    (cobranca === 'manual' ||
      cobranca === 'loja_total' ||
      customerCpf.replace(/\D/g, '').length === 11);

  return (
    <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6 space-y-6">
      <div>
        <label className={labelClass}>Saída *</label>
        <SchedulePicker
          schedules={schedules}
          value={scheduleId}
          onChange={setScheduleId}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>Nome do cliente *</label>
          <input
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Telefone/WhatsApp *</label>
          <input
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            className={inputClass}
            placeholder="(22) 99999-9999"
          />
          <p className="mt-1 text-[11px] text-[var(--color-charcoal-500)]">
            Avise o cliente: ele recebe ticket, pagamento e avisos da reserva
            por WhatsApp nesse número.
          </p>
        </div>
        <div>
          <label className={labelClass}>
            CPF do Cliente {cobranca !== 'manual' ? '* (necessário pro PIX)' : '(opcional)'}
          </label>
          <input
            inputMode="numeric"
            value={customerCpf}
            onChange={(e) => setCustomerCpf(e.target.value)}
            className={inputClass}
            placeholder="000.000.000-00"
          />
        </div>
        <div>
          <label className={labelClass}>E-mail (opcional — recebe o ticket)</label>
          <input
            type="email"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <div className="mb-3">
          <label className={labelClass.replace(' mb-1', '')}>Passageiros *</label>
          <p className="text-xs text-[var(--color-charcoal-500)] mt-0.5">
            meia: 6 a 10 anos · free: até 5 anos (não paga)
          </p>
          <label className="mt-2 flex items-center gap-2 rounded-lg border border-[var(--color-charcoal-100)] bg-[var(--color-charcoal-50)] px-3 py-2 text-xs font-semibold text-[var(--color-charcoal-700)]">
            <input
              type="checkbox"
              checked={nomesDepois}
              onChange={(e) => setNomesDepois(e.target.checked)}
            />
            Só quantidades (cliente completa os nomes depois)
          </label>
        </div>

        {nomesDepois ? (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  ['Inteiras', qtdInteiras, setQtdInteiras],
                  ['Meias (6–10)', qtdMeias, setQtdMeias],
                  ['Free (até 5)', qtdFree, setQtdFree],
                ] as const
              ).map(([label, value, setValue]) => (
                <div key={label}>
                  <label className={labelClass}>{label}</label>
                  <select
                    value={value || '0'}
                    onChange={(e) => setValue(e.target.value)}
                    className={inputClass}
                  >
                    {Array.from({ length: 121 }, (_, n) => (
                      <option key={n} value={String(n)}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <p className="text-xs text-[var(--color-charcoal-500)] leading-relaxed">
              O cliente completa os nomes pelo link do ticket, no celular dele
              (dá pra enviar por WhatsApp na tela da reserva).{' '}
              <strong>Sem todos os nomes, o QR não libera o embarque.</strong>
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              {passengers.map((p, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    value={p.full_name}
                    onChange={(e) => setPassenger(i, { full_name: e.target.value })}
                    className={inputClass}
                    placeholder={`Passageiro ${i + 1}`}
                  />
                  <select
                    value={p.is_free ? 'free' : p.is_child ? 'meia' : 'inteira'}
                    onChange={(e) =>
                      setPassenger(i, {
                        is_child: e.target.value === 'meia',
                        is_free: e.target.value === 'free',
                      })
                    }
                    aria-label="Categoria do passageiro"
                    className="border border-[var(--color-charcoal-200)] rounded-lg px-2 py-2 text-xs text-[var(--color-charcoal-700)] bg-white focus:outline-none focus:border-[var(--color-red-600)]"
                  >
                    <option value="inteira">Inteira</option>
                    <option value="meia">Meia (6–10)</option>
                    <option value="free">Free (até 5)</option>
                  </select>
                  {passengers.length > 1 && (
                    <button
                      type="button"
                      aria-label="Remover passageiro"
                      onClick={() => setPassengers((prev) => prev.filter((_, idx) => idx !== i))}
                      className="p-1.5 text-[var(--color-charcoal-400)] hover:text-[var(--color-red-600)]"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                setPassengers((prev) => [
                  ...prev,
                  { full_name: '', is_child: false, is_free: false },
                ])
              }
              className="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold text-[var(--color-red-600)] hover:underline"
            >
              <Plus size={14} /> Adicionar passageiro
            </button>
          </>
        )}
        {selected && paxCount > selected.seatsAvailable && (
          <p className="text-xs text-[var(--color-red-700)] mt-2">
            Essa saída tem só {selected.seatsAvailable} vagas.
          </p>
        )}
        {paxCount > 0 && fullCount + childCount === 0 && (
          <p className="text-xs text-[var(--color-red-700)] mt-2">
            Precisa de pelo menos 1 passageiro pagante (inteira ou meia).
          </p>
        )}
      </div>

      <div className="space-y-3">
        <label className={labelClass}>Como cobrar *</label>
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 gap-2 ${
            isOwner || (isStaff && canOwe) ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          }`}
        >
          {(
            [
              {
                value: 'manual',
                title: 'Recebi na mão',
                sub: isStaff
                  ? 'registre o sinal recebido agora (ou 0 = paga na loja depois)'
                  : 'você fica com a sua comissão de sinal; o resto o cliente paga na loja',
              },
              // "Pago total na loja" é uma OPÇÃO de cobrança (pedido do dono
              // 28/dez) — só admin e operadores autorizados (can_owe).
              ...(isOwner || (isStaff && canOwe)
                ? [
                    {
                      value: 'loja_total',
                      title: 'Pago total na loja',
                      sub: 'cliente pagou o valor cheio agora, na loja',
                    } as const,
                  ]
                : []),
              {
                value: 'pix_now',
                title: 'PIX agora',
                sub: 'QR na tela — o cliente paga o VALOR TOTAL',
              },
              {
                value: 'pix_link',
                title: 'Link de pagamento',
                sub: 'cliente paga o VALOR TOTAL pelo link — vale 1h',
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setCobranca(opt.value)}
              className={`text-left rounded-xl border p-3 transition-colors ${
                cobranca === opt.value
                  ? 'border-[var(--color-red-600)] bg-[var(--color-red-50)]'
                  : 'border-[var(--color-charcoal-200)] bg-white hover:border-[var(--color-charcoal-400)]'
              }`}
            >
              <span className="flex items-center gap-1.5 text-sm font-bold text-[var(--color-charcoal-900)]">
                {opt.value !== 'manual' && <QrCode size={14} />}
                {opt.title}
              </span>
              <span className="block text-[11px] text-[var(--color-charcoal-500)] mt-0.5">
                {opt.sub}
              </span>
            </button>
          ))}
        </div>

        {cobranca === 'manual' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Forma de pagamento do sinal</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as typeof method)}
                  className={inputClass}
                >
                  <option value="pix">PIX</option>
                  <option value="cash">Dinheiro</option>
                  <option value="credit_card">Cartão de crédito</option>
                  <option value="debit_card">Cartão de débito</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>
                  Sinal recebido (R$){isStaff ? '' : ' *'}
                </label>
                <input
                  inputMode="decimal"
                  value={effectivePaidBRL}
                  onChange={(e) => {
                    setPaidTouched(true);
                    setPaidBRL(e.target.value);
                  }}
                  className={inputClass}
                  placeholder="0,00"
                />
              </div>
            </div>
            {isStaff ? (
              <p className="text-xs text-[var(--color-charcoal-500)] leading-relaxed">
                Sinal <strong>0 ou vazio</strong> = o cliente paga tudo na
                loja/embarque depois.
                {(isOwner || canOwe) && (
                  <> Recebeu o valor cheio agora? Use a opção{' '}
                  <strong>&quot;Pago total na loja&quot;</strong> ali em cima.</>
                )}
              </p>
            ) : (
              <div className="space-y-1.5 text-xs text-[var(--color-charcoal-500)] leading-relaxed">
                {commissionCents != null && (
                  <p>
                    Sua comissão nessa venda:{' '}
                    <strong className="text-[var(--color-charcoal-900)]">
                      {PRICE.format(commissionCents / 100)}
                    </strong>{' '}
                    — é o sinal que fica com você.
                    {totalCents != null && (
                      <>
                        {' '}
                        Restante na loja:{' '}
                        <strong className="text-[var(--color-charcoal-900)]">
                          {PRICE.format(
                            Math.max(0, totalCents - parseBRL(effectivePaidBRL)) / 100
                          )}
                        </strong>
                        .
                      </>
                    )}
                  </p>
                )}
                {canOwe ? (
                  commissionCents != null &&
                  parseBRL(effectivePaidBRL) > commissionCents && (
                    <p className="text-amber-700 font-semibold">
                      ⚠️ Acima da sua comissão: a diferença de{' '}
                      {PRICE.format((parseBRL(effectivePaidBRL) - commissionCents) / 100)}{' '}
                      vira saldo devedor seu com a loja (aparece em Devedores).
                    </p>
                  )
                ) : (
                  <p>
                    O sinal pode ir <strong>até a sua comissão</strong>; acima
                    disso, só vendedores autorizados pelo operador.
                  </p>
                )}
              </div>
            )}
          </div>
        ) : cobranca === 'loja_total' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Forma de pagamento</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as typeof method)}
                  className={inputClass}
                >
                  <option value="pix">PIX</option>
                  <option value="cash">Dinheiro</option>
                  <option value="credit_card">Cartão de crédito</option>
                  <option value="debit_card">Cartão de débito</option>
                </select>
              </div>
            </div>
            <p className="text-xs text-[var(--color-charcoal-500)] leading-relaxed">
              A reserva entra como{' '}
              <strong className="text-[var(--color-charcoal-900)]">
                paga integral
                {totalCents != null ? ` (${PRICE.format(totalCents / 100)})` : ''}
              </strong>{' '}
              — nada fica pendente na loja.
            </p>
          </div>
        ) : (
          <p className="text-xs text-[var(--color-charcoal-500)] leading-relaxed">
            O cliente paga o{' '}
            <strong className="text-[var(--color-charcoal-900)]">
              valor total
              {totalCents != null ? ` (${PRICE.format(totalCents / 100)})` : ''}
            </strong>{' '}
            via PIX (Pagar.me) — sem parte na mão. A reserva fica aguardando
            por <strong>1 hora</strong> (30 min quando o passeio é hoje); se
            ninguém pagar, ela expira sozinha e as vagas voltam. Pagou,
            confirmou: sua comissão fica garantida no embarque.
          </p>
        )}
      </div>

      <div>
        {/* Pega nas pousadas (regra 28/dez): SÓ admin e autorizados
            (can_request_pickup) — pra quem não é, o checkbox nem aparece,
            inclusive operador não autorizado. */}
        {!canPickup ? (
          <p className="text-[11px] text-[var(--color-charcoal-400)]">
            Pega/transfer nas pousadas: não habilitada pra sua conta — fale com
            o administrador se precisar.
          </p>
        ) : (
          <label className="flex items-center gap-2 text-sm text-[var(--color-charcoal-900)]">
            <input
              type="checkbox"
              checked={needsPickup}
              onChange={(e) => setNeedsPickup(e.target.checked)}
            />
            Cliente precisa de transfer/pickup
          </label>
        )}
        {needsPickup && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
            <div>
              <label className={labelClass}>Endereço do pickup *</label>
              <input
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                className={inputClass}
                placeholder="Hotel / pousada e endereço"
              />
            </div>
            <div>
              <label className={labelClass}>Quarto (opcional)</label>
              <input
                value={pickupRoom}
                onChange={(e) => setPickupRoom(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        )}
      </div>

      <div>
        <label className={labelClass}>Observações</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          className={inputClass}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[var(--color-charcoal-100)]">
        <div className="text-sm text-[var(--color-charcoal-700)]">
          {totalCents != null ? (
            <>
              Total:{' '}
              <strong className="text-[var(--color-charcoal-900)]">
                {PRICE.format(totalCents / 100)}
              </strong>{' '}
              <span className="text-xs text-[var(--color-charcoal-500)]">
                {selected?.perSlot
                  ? '(preço fixo do barco)'
                  : `(${fullCount} inteira${fullCount === 1 ? '' : 's'}${
                      childCount > 0 ? ` + ${childCount} meia${childCount === 1 ? '' : 's'}` : ''
                    }${freeCount > 0 ? ` + ${freeCount} free` : ''})`}
              </span>
            </>
          ) : (
            <span className="text-xs text-[var(--color-charcoal-500)]">
              Escolha a saída e os passageiros pra ver o total.
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={submit}
          disabled={pending || !canSubmit}
          className="rounded-xl bg-[var(--color-red-600)] text-white text-sm font-semibold py-2.5 px-6 hover:bg-[var(--color-red-700)] transition-colors disabled:opacity-50"
        >
          {pending
            ? 'Registrando…'
            : cobranca === 'pix_now'
              ? 'Criar e mostrar QR'
              : cobranca === 'pix_link'
                ? 'Criar e gerar link'
                : 'Registrar reserva'}
        </button>
      </div>

      {err && <p className="text-sm text-[var(--color-red-700)]">{err}</p>}
    </div>
  );
}
