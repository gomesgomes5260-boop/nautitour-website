'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { registerStorePaymentAction } from './actions';

const METHODS = [
  { value: 'cash', label: 'Dinheiro' },
  { value: 'pix', label: 'PIX' },
  { value: 'credit_card', label: 'Cartão' },
] as const;

const PRICE = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

/**
 * "Cliente pagou o restante na loja": registra o valor recebido (default =
 * o que falta) como pagamento pago em `payments`. A reserva passa a
 * aparecer como paga integral (ou com o novo saldo restante) no painel.
 */
export default function RegisterStorePaymentButton({
  bookingCode,
  dueCents,
}: {
  bookingCode: string;
  dueCents: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState((dueCents / 100).toFixed(2));
  const [method, setMethod] = useState<'cash' | 'pix' | 'credit_card'>('cash');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    const cents = Math.round(parseFloat(amount.replace(',', '.')) * 100);
    if (!Number.isFinite(cents) || cents <= 0) {
      setError('Informe um valor válido.');
      return;
    }
    startTransition(async () => {
      const res = await registerStorePaymentAction(bookingCode, cents, method);
      if (res.ok) {
        setOpen(false);
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2 rounded-full transition-colors"
      >
        💰 Registrar pagamento na loja
      </button>
    );
  }

  return (
    <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-4 space-y-3">
      <p className="text-xs text-[var(--color-charcoal-700)]">
        Falta <strong>{PRICE.format(dueCents / 100)}</strong>. Registre o que o
        cliente pagou agora na loja:
      </p>
      <div>
        <label className="block text-xs font-medium text-[var(--color-charcoal-700)] mb-1">
          Valor recebido (R$)
        </label>
        <input
          type="text"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-[var(--color-charcoal-700)] mb-1">
          Como pagou
        </label>
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value as typeof method)}
          className="w-full border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2 text-sm bg-white"
        >
          {METHODS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </div>
      {error && <p className="text-xs text-[var(--color-red-700)]">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={submit}
          disabled={pending}
          className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold px-4 py-2 rounded-full transition-colors"
        >
          {pending ? 'Registrando…' : 'Confirmar recebimento'}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          disabled={pending}
          className="text-sm text-[var(--color-charcoal-500)] px-3 hover:text-[var(--color-charcoal-900)]"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
