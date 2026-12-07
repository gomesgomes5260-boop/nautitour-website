'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { markPayoutPaidAction } from './actions';
import {
  PAYOUT_METHODS,
  PAYOUT_METHOD_LABEL,
  type PayoutMethod,
} from '@/lib/payout-methods';

export default function MarkPaidButton({
  payoutId,
  sellerName,
  amountLabel,
}: {
  payoutId: string;
  sellerName: string;
  amountLabel: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [method, setMethod] = useState<PayoutMethod>('pix');

  function markPaid() {
    if (
      !confirm(
        `Confirmar que a comissão de ${amountLabel} de ${sellerName} já foi paga em ${PAYOUT_METHOD_LABEL[method]}?`
      )
    ) {
      return;
    }
    setErr(null);
    startTransition(async () => {
      const res = await markPayoutPaidAction(payoutId, method);
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <span className="inline-flex items-center gap-2">
      <select
        value={method}
        onChange={(e) => setMethod(e.target.value as PayoutMethod)}
        disabled={pending}
        aria-label="Forma de pagamento"
        className="border border-[var(--color-charcoal-200)] rounded-lg px-1.5 py-1 text-xs text-[var(--color-charcoal-700)] bg-white focus:outline-none focus:border-[var(--color-red-600)]"
      >
        {PAYOUT_METHODS.map((m) => (
          <option key={m} value={m}>
            {PAYOUT_METHOD_LABEL[m]}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={markPaid}
        disabled={pending}
        className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-50 whitespace-nowrap"
      >
        {pending ? 'Salvando…' : 'Marcar como pago'}
      </button>
      {err && <span className="text-xs text-[var(--color-red-700)]">{err}</span>}
    </span>
  );
}
