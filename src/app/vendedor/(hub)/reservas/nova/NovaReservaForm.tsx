'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Plus, QrCode, Trash2 } from 'lucide-react';
import { createSellerBookingAction } from './actions';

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

type Passenger = { full_name: string; is_child: boolean };

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const DATE_TIME = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

const inputClass =
  'w-full border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2 text-sm text-[var(--color-charcoal-900)] focus:outline-none focus:border-[var(--color-red-600)] focus:ring-2 focus:ring-[var(--color-red-100)] transition-colors';

const labelClass = 'block text-xs font-semibold text-[var(--color-charcoal-500)] mb-1';

export default function NovaReservaForm({ schedules }: { schedules: ScheduleOption[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  const [scheduleId, setScheduleId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [passengers, setPassengers] = useState<Passenger[]>([
    { full_name: '', is_child: false },
  ]);
  const [method, setMethod] = useState<'pix' | 'cash' | 'credit_card' | 'debit_card'>('pix');
  const [paidBRL, setPaidBRL] = useState('');
  // Pagamento misto (modos PIX): parte que o vendedor recebeu NA MÃO agora —
  // o PIX/link cobra só o restante. O teto é a comissão do vendedor, a menos
  // que o operador tenha liberado "pode ficar devendo" (sellers.can_owe).
  const [cashBRL, setCashBRL] = useState('');
  // Como cobrar: 'manual' (recebi na mão) | 'pix_now' (QR na tela) |
  // 'pix_link' (enviar link pro cliente — vale 2h). Os dois últimos criam a
  // reserva aguardando pagamento do TOTAL via Pagar.me.
  const [cobranca, setCobranca] = useState<'manual' | 'pix_now' | 'pix_link'>('manual');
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

  const filled = passengers.filter((p) => p.full_name.trim().length > 0);
  const fullCount = filled.filter((p) => !p.is_child).length;
  const childCount = filled.filter((p) => p.is_child).length;

  const totalCents = useMemo(() => {
    if (!selected?.unitPriceCents) return null;
    const unit = selected.unitPriceCents;
    if (selected.perSlot) return unit; // lancha: preço fixo do barco
    return unit * fullCount + Math.floor(unit / 2) * childCount;
  }, [selected, fullCount, childCount]);

  function setPassenger(i: number, patch: Partial<Passenger>) {
    setPassengers((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  }

  const parseBRL = (v: string) => Math.round((Number(v.replace(',', '.')) || 0) * 100);
  const cashCents = parseBRL(cashBRL);
  const remainderCents =
    totalCents != null ? Math.max(0, totalCents - cashCents) : null;

  function submit() {
    setErr(null);
    const amountPaidCents =
      cobranca === 'manual' ? parseBRL(paidBRL) : cashCents;
    startTransition(async () => {
      const res = await createSellerBookingAction({
        scheduleId,
        customerName,
        customerPhone,
        customerEmail: customerEmail || null,
        passengers,
        amountPaidCents,
        manualPaymentMethod: method,
        needsPickup,
        pickupAddress: needsPickup ? pickupAddress : null,
        pickupRoom: needsPickup ? pickupRoom : null,
        notes: notes || null,
        chargeMode: cobranca === 'manual' ? 'manual' : 'pix',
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
  // pra enviar ao cliente (vale 2h; depois a reserva expira sozinha).
  if (linkResult) {
    const msg =
      `Olá${customerName.trim() ? ` ${customerName.trim().split(' ')[0]}` : ''}! ` +
      `Sua reserva ${linkResult.code} na Nautitour está quase pronta 🎉 ` +
      `Finalize o pagamento por este link (sua vaga fica guardada por 2 horas): ${linkResult.url}`;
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
              guardada por <strong>2 horas</strong>.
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

  const canSubmit =
    !!scheduleId &&
    customerName.trim().length >= 3 &&
    customerPhone.trim().length >= 8 &&
    filled.length > 0 &&
    (!selected || filled.length <= selected.seatsAvailable) &&
    // Pagamento misto: precisa sobrar algo pro PIX cobrar.
    !(cobranca !== 'manual' && totalCents != null && cashCents >= totalCents);

  return (
    <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6 space-y-6">
      <div>
        <label className={labelClass}>Saída *</label>
        <select
          value={scheduleId}
          onChange={(e) => setScheduleId(e.target.value)}
          className={inputClass}
        >
          <option value="">Escolha data e horário</option>
          {schedules.map((s) => (
            <option key={s.id} value={s.id}>
              {DATE_TIME.format(new Date(s.departureAt))} · {s.tourName}
              {s.isTest ? ' (TESTE)' : ''} ·{' '}
              {s.perSlot ? 'barco inteiro' : `${s.seatsAvailable} vagas`} ·{' '}
              {s.unitPriceCents != null ? PRICE.format(s.unitPriceCents / 100) : ''}
            </option>
          ))}
        </select>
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
        </div>
        <div className="md:col-span-2">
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
        <label className={labelClass}>Passageiros * (meia = criança)</label>
        <div className="space-y-2">
          {passengers.map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                value={p.full_name}
                onChange={(e) => setPassenger(i, { full_name: e.target.value })}
                className={inputClass}
                placeholder={`Passageiro ${i + 1}`}
              />
              <label className="flex items-center gap-1.5 text-xs text-[var(--color-charcoal-700)] whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={p.is_child}
                  onChange={(e) => setPassenger(i, { is_child: e.target.checked })}
                />
                Meia
              </label>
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
          onClick={() => setPassengers((prev) => [...prev, { full_name: '', is_child: false }])}
          className="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold text-[var(--color-red-600)] hover:underline"
        >
          <Plus size={14} /> Adicionar passageiro
        </button>
        {selected && filled.length > selected.seatsAvailable && (
          <p className="text-xs text-[var(--color-red-700)] mt-2">
            Essa saída tem só {selected.seatsAvailable} vagas.
          </p>
        )}
      </div>

      <div className="space-y-3">
        <label className={labelClass}>Como cobrar *</label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(
            [
              {
                value: 'manual',
                title: 'Recebi na mão',
                sub: 'sinal/total em dinheiro, PIX ou cartão',
              },
              {
                value: 'pix_now',
                title: 'PIX agora',
                sub: 'QR na tela pro cliente pagar o total',
              },
              {
                value: 'pix_link',
                title: 'Link de pagamento',
                sub: 'envie pro cliente — vale 2 horas',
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
              <label className={labelClass}>Sinal recebido (R$)</label>
              <input
                inputMode="decimal"
                value={paidBRL}
                onChange={(e) => setPaidBRL(e.target.value)}
                className={inputClass}
                placeholder="0,00"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>
                  Recebido na mão agora (R$) — opcional
                </label>
                <input
                  inputMode="decimal"
                  value={cashBRL}
                  onChange={(e) => setCashBRL(e.target.value)}
                  className={inputClass}
                  placeholder="0,00"
                />
              </div>
              {cashCents > 0 && (
                <div>
                  <label className={labelClass}>Como recebeu essa parte</label>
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
              )}
            </div>
            {cashCents > 0 && remainderCents != null && (
              <p className="text-xs font-semibold text-[var(--color-charcoal-700)]">
                O PIX vai cobrar o restante:{' '}
                <strong className="text-[var(--color-charcoal-900)]">
                  {PRICE.format(remainderCents / 100)}
                </strong>{' '}
                <span className="font-normal text-[var(--color-charcoal-500)]">
                  (total {PRICE.format((totalCents as number) / 100)} −{' '}
                  {PRICE.format(cashCents / 100)} na mão)
                </span>
              </p>
            )}
            {cashCents > 0 && remainderCents === 0 && (
              <p className="text-xs text-[var(--color-red-700)]">
                O valor na mão cobre o total — não sobra nada pro PIX. Use
                &quot;Recebi na mão&quot;.
              </p>
            )}
            <p className="text-xs text-[var(--color-charcoal-500)] leading-relaxed">
              O cliente paga {cashCents > 0 ? 'o restante' : 'o valor total'}{' '}
              via PIX (Pagar.me). A reserva fica aguardando por{' '}
              <strong>2 horas</strong> — se ninguém pagar, ela expira sozinha e
              as vagas voltam. Pagou, confirmou: comissão garantida no
              embarque.
              {cashCents > 0 && (
                <>
                  {' '}
                  A parte na mão pode ir até a sua <strong>comissão</strong>;
                  acima disso, só vendedores autorizados pelo operador.
                </>
              )}
            </p>
          </div>
        )}
      </div>

      <div>
        <label className="flex items-center gap-2 text-sm text-[var(--color-charcoal-900)]">
          <input
            type="checkbox"
            checked={needsPickup}
            onChange={(e) => setNeedsPickup(e.target.checked)}
          />
          Cliente precisa de transfer/pickup
        </label>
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
                    })`}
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
