'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { decideNetoRequestAction } from './actions';

export default function DecisionButtons({
  requestId,
  sellerName,
  fromLabel,
  toLabel,
}: {
  requestId: string;
  sellerName: string;
  fromLabel: string;
  toLabel: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  function decide(decision: 'approve' | 'reject') {
    const verb = decision === 'approve' ? 'APROVAR' : 'RECUSAR';
    if (
      !confirm(
        `${verb} a mudança de neto de ${sellerName}: ${fromLabel} → ${toLabel}?`
      )
    ) {
      return;
    }
    setErr(null);
    startTransition(async () => {
      const res = await decideNetoRequestAction(requestId, decision);
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="inline-flex items-center gap-3">
        <button
          type="button"
          onClick={() => decide('approve')}
          disabled={pending}
          className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-50 whitespace-nowrap"
        >
          {pending ? 'Salvando…' : 'Aprovar'}
        </button>
        <button
          type="button"
          onClick={() => decide('reject')}
          disabled={pending}
          className="text-xs font-semibold text-[var(--color-red-600)] hover:underline disabled:opacity-50 whitespace-nowrap"
        >
          Recusar
        </button>
      </span>
      {err && <span className="text-xs text-[var(--color-red-700)]">{err}</span>}
    </span>
  );
}
