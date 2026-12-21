'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { settleSellerDebtAction } from './actions';

export default function SettleDebtButton({
  debtId,
  sellerName,
  amountLabel,
}: {
  debtId: string;
  sellerName: string;
  amountLabel: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  function settle() {
    if (
      !confirm(
        `Confirmar que ${sellerName} já acertou a dívida de ${amountLabel} com a loja?`
      )
    ) {
      return;
    }
    setErr(null);
    startTransition(async () => {
      const res = await settleSellerDebtAction(debtId);
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={settle}
        disabled={pending}
        className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-50 whitespace-nowrap"
      >
        {pending ? 'Salvando…' : 'Marcar como acertada'}
      </button>
      {err && <span className="text-xs text-[var(--color-red-700)]">{err}</span>}
    </span>
  );
}
