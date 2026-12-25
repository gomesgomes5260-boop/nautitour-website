'use client';

import { useState, useTransition, useCallback, useRef, useEffect } from 'react';
import {
  createBookingAction,
  checkSellerCodeAction,
  previewCouponAction,
  type CouponPreview,
} from './actions';
import { captureLeadAction } from './lead-actions';
import { REF_CODE_RE, normalizeRefCode } from '@/lib/seller-ref';
import TurnstileWidget from '@/components/TurnstileWidget';
import { analytics } from '@/lib/analytics';
import { isValidCpf, normalizeCpf } from '@/lib/cpf';
import { useCookieConsent } from '@/lib/use-cookie-consent';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// kind: inteira (adulto) | meia (6–10 anos, paga metade) | free (até 5
// anos, não paga mas ocupa vaga — exige uma inteira na mesma reserva).
type PassengerKind = 'inteira' | 'meia' | 'free';
type Passenger = { full_name: string; document: string; kind: PassengerKind };

type Props = {
  scheduleId: string;
  unitPriceCents: number;
  /**
   * 'per_passenger' (escuna): total = unitPrice × passengers.
   * 'per_slot' (lancha privativa): total = unitPrice (boat rental, fixed).
   */
  pricingMode: 'per_passenger' | 'per_slot';
  maxPassengers: number;
  /** Código do vendedor vindo do cookie do link /v/<code> (já validado). */
  defaultSellerCode?: string;
  defaultSellerName?: string | null;
};

const PRICE_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export default function CheckoutForm({
  scheduleId,
  unitPriceCents,
  pricingMode,
  maxPassengers,
  defaultSellerCode = '',
  defaultSellerName = null,
}: Props) {
  const [contact, setContact] = useState({
    fullName: '',
    email: '',
    phone: '',
    cpf: '',
  });
  const [passengers, setPassengers] = useState<Passenger[]>([
    { full_name: '', document: '', kind: 'inteira' },
  ]);
  const [notes, setNotes] = useState('');
  // Código de indicação do vendedor — pré-preenchido pelo cookie do link
  // /v/<code>; se o cliente digitar outro, o digitado vence. Validação ao
  // vivo só pra pegar erro de digitação: código inválido não trava a compra
  // (o servidor ignora).
  const [sellerCode, setSellerCode] = useState(defaultSellerCode);
  const [sellerCheck, setSellerCheck] = useState<
    { state: 'idle' } | { state: 'ok'; name: string } | { state: 'bad' }
  >(defaultSellerName ? { state: 'ok', name: defaultSellerName } : { state: 'idle' });

  // Cupom de desconto — preview 100% server-side (mesma função SQL da
  // criação da reserva). `appliedCode` dispara o cálculo; o effect refaz o
  // preview quando a composição de passageiros muda (o desconto pode mudar,
  // ex. nth_pessoa). Se o cupom deixar de valer, mostra o motivo e o submit
  // simplesmente não envia o cupom.
  const [couponInput, setCouponInput] = useState('');
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [couponPreview, setCouponPreview] = useState<CouponPreview | null>(null);
  // "Validando…" = cupom aplicado mas o preview ainda não voltou — derivado,
  // sem setState síncrono no effect (regra react-hooks/set-state-in-effect).
  const couponPending = appliedCode !== null && couponPreview === null;

  const inteiras = passengers.filter((p) => p.kind === 'inteira').length;
  const meias = passengers.filter((p) => p.kind === 'meia').length;
  const frees = passengers.filter((p) => p.kind === 'free').length;

  useEffect(() => {
    if (!appliedCode) return;
    let alive = true;
    previewCouponAction({ scheduleId, code: appliedCode, inteiras, meias })
      .then((res) => {
        if (!alive) return;
        setCouponPreview(res.ok ? res.preview : null);
      })
      .catch(() => {
        // Erro de rede: mantém o estado atual; o submit re-valida no servidor.
      });
    return () => {
      alive = false;
    };
  }, [appliedCode, inteiras, meias, scheduleId]);

  const couponOk = appliedCode !== null && couponPreview?.valido === true;
  const finalTotalCents = couponOk ? couponPreview.total_liquido_cents : null;

  const aplicarCupom = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponPreview(null);
    setAppliedCode(code);
  };

  const removerCupom = () => {
    setAppliedCode(null);
    setCouponPreview(null);
    setCouponInput('');
  };

  const handleSellerCodeBlur = () => {
    const code = normalizeRefCode(sellerCode);
    if (!code) {
      setSellerCheck({ state: 'idle' });
      return;
    }
    if (!REF_CODE_RE.test(code)) {
      setSellerCheck({ state: 'bad' });
      return;
    }
    void checkSellerCodeAction(code)
      .then((res) =>
        setSellerCheck(res.valid && res.name ? { state: 'ok', name: res.name } : { state: 'bad' })
      )
      .catch(() => setSellerCheck({ state: 'idle' }));
  };
  // Opt-in de e-mail marketing. null = usuário ainda não mexeu → herda a
  // preferência "E-mails de ofertas" do banner de cookies (pré-marca).
  const consent = useCookieConsent();
  const [marketingChoice, setMarketingChoice] = useState<boolean | null>(null);
  const marketingOptIn = marketingChoice ?? consent?.marketing ?? false;
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const handleTurnstileToken = useCallback((t: string | null) => setTurnstileToken(t), []);

  // Dedup de lead capture por email — não dispara 2x pro mesmo valor na
  // mesma sessão (typing → tab → typing → tab continuaria gerando 1 lead só).
  const capturedEmailRef = useRef<string | null>(null);

  const handleEmailBlur = () => {
    const email = contact.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return;
    if (capturedEmailRef.current === email) return;
    capturedEmailRef.current = email;
    analytics.generateLead('checkout_recapture');
    // Fire-and-forget — não bloqueia o submit nem mostra feedback.
    void captureLeadAction({
      email,
      fullName: contact.fullName.trim() || undefined,
      phone: contact.phone.trim() || undefined,
      source: 'checkout_abandon',
    }).catch(() => {
      // Best-effort. Re-permite captura se falhou (talvez tenha mais sorte
      // no próximo blur com mesma string).
      capturedEmailRef.current = null;
    });
  };

  // Mesma conta do servidor (create_booking_pending): inteira = preço
  // cheio, meia = metade (divisão inteira), free = R$ 0 (mas ocupa vaga).
  const meiaCents = Math.floor(unitPriceCents / 2);
  const total =
    pricingMode === 'per_slot'
      ? unitPriceCents
      : unitPriceCents * inteiras + meiaCents * meias;

  const updatePassenger = (idx: number, patch: Partial<Passenger>) => {
    setPassengers((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!contact.fullName.trim() || !contact.email.trim() || !contact.phone.trim()) {
      setError('Preencha nome, e-mail e telefone do responsável.');
      return;
    }
    if (!isValidCpf(contact.cpf)) {
      setError('CPF inválido. Confira os números digitados.');
      return;
    }
    if (passengers.some((p) => !p.full_name.trim())) {
      setError('Informe o nome de cada passageiro.');
      return;
    }
    // Regra: criança grátis (até 5 anos) só embarca acompanhada de um
    // adulto com passagem inteira na mesma reserva.
    if (frees > 0 && inteiras === 0) {
      setError(
        'Criança grátis (até 5 anos) precisa de um adulto (passagem inteira) na mesma reserva.'
      );
      return;
    }
    if (!turnstileToken) {
      setError('Aguarde a verificação anti-spam carregar.');
      return;
    }

    analytics.beginCheckout(scheduleId, (finalTotalCents ?? total) / 100, passengers.length);

    startTransition(async () => {
      const result = await createBookingAction({
        scheduleId,
        email: contact.email,
        fullName: contact.fullName,
        phone: contact.phone,
        cpf: normalizeCpf(contact.cpf),
        notes: notes || undefined,
        passengers: passengers.map((p) => ({
          full_name: p.full_name,
          document: p.document || undefined,
          is_child: p.kind === 'meia',
          is_free: p.kind === 'free',
        })),
        turnstileToken,
        marketingOptIn,
        sellerCode: sellerCode.trim() || undefined,
        // Só envia o cupom quando o preview confirmou — cupom que deixou de
        // valer (ex. tirou um passageiro) não trava a reserva.
        couponCode: couponOk ? (appliedCode ?? undefined) : undefined,
      });
      // On success, server action redirects (this branch only runs on error)
      if (result && !result.ok) {
        setError(result.error);
      }
    });
  };

  const inputClass =
    'w-full border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2.5 text-[var(--color-charcoal-900)] placeholder:text-[var(--color-charcoal-400)] focus:outline-none focus:border-[var(--color-red-600)] focus:ring-2 focus:ring-[var(--color-red-100)] transition-colors';

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <section className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6 sm:p-8">
        <span className="block text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--color-red-600)] mb-1.5">
          Etapa 1
        </span>
        <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--color-charcoal-900)] mb-5">
          Dados do responsável
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Nome completo" required>
            <input
              type="text"
              required
              value={contact.fullName}
              onChange={(e) => setContact({ ...contact, fullName: e.target.value })}
              className={inputClass}
            />
          </Field>
          <Field label="E-mail" required>
            <input
              type="email"
              autoComplete="email"
              required
              value={contact.email}
              onChange={(e) => setContact({ ...contact, email: e.target.value })}
              onBlur={handleEmailBlur}
              className={inputClass}
            />
          </Field>
          <Field label="Telefone (com DDD)" required>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              value={contact.phone}
              onChange={(e) => setContact({ ...contact, phone: e.target.value })}
              className={inputClass}
              placeholder="(22) 99999-9999"
            />
          </Field>
          {/* Obrigatório: a adquirente (Stone/Pagar.me) recusa PIX e cartão
              sem o documento do cliente. */}
          <Field label="CPF" required>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              required
              value={contact.cpf}
              onChange={(e) => setContact({ ...contact, cpf: e.target.value })}
              className={inputClass}
              placeholder="123.456.789-00"
            />
          </Field>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6 sm:p-8">
        <div className="flex justify-between items-start mb-5 gap-3">
          <div>
            <span className="block text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--color-red-600)] mb-1.5">
              Etapa 2
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--color-charcoal-900)]">
              Passageiros ({passengers.length})
            </h2>
          </div>
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--color-charcoal-200)] p-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                setPassengers((p) => (p.length > 1 ? p.slice(0, -1) : p))
              }
              disabled={passengers.length <= 1}
              aria-label="Remover passageiro"
              className="w-8 h-8 rounded-full text-[var(--color-charcoal-700)] hover:bg-[var(--color-charcoal-50)] disabled:opacity-30 disabled:hover:bg-transparent transition-colors text-lg leading-none"
            >
              −
            </button>
            <span className="w-6 text-center text-sm font-semibold text-[var(--color-charcoal-900)]">
              {passengers.length}
            </span>
            <button
              type="button"
              onClick={() =>
                setPassengers((p) =>
                  p.length < maxPassengers
                    ? [...p, { full_name: '', document: '', kind: 'inteira' as const }]
                    : p
                )
              }
              disabled={passengers.length >= maxPassengers}
              aria-label="Adicionar passageiro"
              className="w-8 h-8 rounded-full text-[var(--color-charcoal-700)] hover:bg-[var(--color-charcoal-50)] disabled:opacity-30 disabled:hover:bg-transparent transition-colors text-lg leading-none"
            >
              +
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {passengers.map((p, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[var(--color-charcoal-100)] bg-[var(--color-charcoal-50)] p-4 sm:p-5"
            >
              <p className="text-[10px] font-bold tracking-[0.18em] uppercase text-[var(--color-charcoal-500)] mb-3">
                Passageiro {idx + 1}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Field label="Nome completo" required>
                  <input
                    type="text"
                    required
                    value={p.full_name}
                    onChange={(e) => updatePassenger(idx, { full_name: e.target.value })}
                    className={inputClass}
                  />
                </Field>
                <Field label="Documento (opcional)">
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={p.document}
                    onChange={(e) => updatePassenger(idx, { document: e.target.value })}
                    className={inputClass}
                  />
                </Field>
              </div>
              <div className="mt-3 max-w-sm">
                <Field label="Tipo de passagem">
                  <select
                    value={p.kind}
                    onChange={(e) =>
                      updatePassenger(idx, { kind: e.target.value as PassengerKind })
                    }
                    className={`${inputClass} bg-white`}
                  >
                    <option value="inteira">Inteira (a partir de 11 anos)</option>
                    <option value="meia">Meia — criança de 6 a 10 anos</option>
                    <option value="free">Grátis — criança até 5 anos</option>
                  </select>
                </Field>
                {p.kind === 'free' && (
                  <p className="text-xs text-[var(--color-charcoal-500)] mt-1.5">
                    Não paga, mas ocupa uma vaga — e precisa de um adulto com
                    passagem inteira na mesma reserva.
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6 sm:p-8">
        <div className="mb-4">
          <Field label="Cupom de desconto (opcional)">
            <div className="flex items-stretch gap-2 max-w-md">
              <input
                type="text"
                autoComplete="off"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    aplicarCupom();
                  }
                }}
                disabled={appliedCode !== null}
                className={`${inputClass} uppercase disabled:bg-[var(--color-charcoal-50)]`}
              />
              {appliedCode === null ? (
                <button
                  type="button"
                  onClick={aplicarCupom}
                  disabled={couponPending || !couponInput.trim()}
                  className="shrink-0 rounded-lg bg-[var(--color-charcoal-900)] hover:bg-black text-white text-sm font-semibold px-4 transition-colors disabled:opacity-50"
                >
                  {couponPending ? 'Validando…' : 'Aplicar'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={removerCupom}
                  className="shrink-0 rounded-lg border border-[var(--color-charcoal-200)] text-[var(--color-charcoal-700)] text-sm font-semibold px-4 hover:border-[var(--color-charcoal-400)] transition-colors"
                >
                  Remover
                </button>
              )}
            </div>
          </Field>
          {couponOk && couponPreview && (
            <p className="text-xs text-emerald-700 mt-1.5">
              ✓ Cupom {appliedCode} aplicado
              {couponPreview.descricao ? ` — ${couponPreview.descricao}` : ''}: −{' '}
              {PRICE_FORMATTER.format(couponPreview.desconto_cents / 100)}
            </p>
          )}
          {appliedCode !== null && !couponPending && couponPreview && !couponPreview.valido && (
            <p className="text-xs text-[var(--color-red-700)] mt-1.5">
              {couponPreview.motivo ?? 'Cupom inválido.'}
            </p>
          )}
        </div>
        <div className="mb-4">
          <Field label="Código do vendedor (opcional)">
            <input
              type="text"
              autoComplete="off"
              value={sellerCode}
              onChange={(e) => {
                setSellerCode(e.target.value.toUpperCase());
                setSellerCheck({ state: 'idle' });
              }}
              onBlur={handleSellerCodeBlur}
              className={`${inputClass} uppercase max-w-xs`}
            />
          </Field>
          {sellerCheck.state === 'ok' && (
            <p className="text-xs text-emerald-700 mt-1.5">
              ✓ Vendedor: {sellerCheck.name}
            </p>
          )}
          {sellerCheck.state === 'bad' && (
            <p className="text-xs text-[var(--color-charcoal-500)] mt-1.5">
              Código não encontrado — confira com quem te indicou (a compra
              segue normal sem ele).
            </p>
          )}
        </div>
        <Field label="Observações (opcional)">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className={inputClass}
            placeholder="Restrições alimentares, idade das crianças, dúvidas..."
          />
        </Field>
        <label className="flex items-start gap-2.5 mt-4 text-sm text-[var(--color-charcoal-700)] cursor-pointer">
          <input
            type="checkbox"
            checked={marketingOptIn}
            onChange={(e) => setMarketingChoice(e.target.checked)}
            className="mt-0.5 w-4 h-4 shrink-0 rounded border-[var(--color-charcoal-300)] accent-[var(--color-red-600)]"
          />
          <span>
            Quero receber ofertas e novidades da Nautitour por e-mail.{' '}
            <span className="text-[var(--color-charcoal-500)]">
              Opcional — você cancela em 1 clique a qualquer momento.
            </span>
          </span>
        </label>
        <p className="mt-3 text-xs text-[var(--color-charcoal-500)] leading-relaxed">
          Ao reservar, você concorda em receber as comunicações da sua reserva
          (confirmação, ticket, lembretes e avisos de alteração) por e-mail e
          WhatsApp nos contatos informados.
        </p>
      </section>

      <section className="rounded-2xl bg-[var(--color-charcoal-900)] text-white p-6 sm:p-8">
        <div className="flex justify-between items-center mb-3 text-sm text-white/70">
          {pricingMode === 'per_slot' ? (
            <span>
              Lancha privativa — {passengers.length}{' '}
              {passengers.length === 1 ? 'pessoa' : 'pessoas'} (preço fixo)
            </span>
          ) : (
            <span>
              {[
                inteiras > 0
                  ? `${inteiras} inteira${inteiras === 1 ? '' : 's'} × ${PRICE_FORMATTER.format(unitPriceCents / 100)}`
                  : null,
                meias > 0
                  ? `${meias} meia${meias === 1 ? '' : 's'} × ${PRICE_FORMATTER.format(meiaCents / 100)}`
                  : null,
                frees > 0 ? `${frees} grátis (até 5 anos)` : null,
              ]
                .filter(Boolean)
                .join(' + ')}
            </span>
          )}
        </div>
        {couponOk && couponPreview && (
          <div className="flex justify-between items-center mb-3 text-sm">
            <span className="text-white/70">Cupom {appliedCode}</span>
            <span className="font-semibold text-emerald-400">
              − {PRICE_FORMATTER.format(couponPreview.desconto_cents / 100)}
            </span>
          </div>
        )}
        <div className="flex justify-between items-baseline">
          <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-white/60">
            Total
          </span>
          <span className="font-sans text-3xl sm:text-4xl font-black text-[var(--color-red-300)] leading-none">
            {PRICE_FORMATTER.format((finalTotalCents ?? total) / 100)}
          </span>
        </div>
      </section>

      <TurnstileWidget onToken={handleTurnstileToken} action="checkout" />

      {error && (
        <div className="rounded-xl bg-[var(--color-red-50)] border border-[var(--color-red-100)] text-[var(--color-red-900)] p-4 text-sm">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending || !turnstileToken}
        className="w-full px-6 py-4 bg-[var(--color-red-600)] hover:bg-[var(--color-red-700)] text-white text-base font-semibold rounded-full disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-[var(--shadow-2)]"
      >
        {isPending ? 'Reservando...' : 'Confirmar reserva'}
      </button>
      <p className="text-xs text-center text-[var(--color-charcoal-500)]">
        A reserva ficará pendente de pagamento. Você será redirecionado para a tela de
        confirmação com seu código.
      </p>
    </form>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-[var(--color-charcoal-700)] mb-1.5">
        {label}
        {required && <span className="text-[var(--color-red-600)]"> *</span>}
      </span>
      {children}
    </label>
  );
}
