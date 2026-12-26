'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setCouponAtivoAction, deleteCouponAction } from './actions';

export default function CouponRowActions({
  id,
  code,
  ativo,
  usos,
}: {
  id: string;
  code: string;
  ativo: boolean;
  usos: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  function roda(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setErr(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setErr(res.error ?? 'Erro');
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
          disabled={pending}
          onClick={() => roda(() => setCouponAtivoAction(id, !ativo))}
          className={`text-xs font-semibold hover:underline disabled:opacity-50 ${
            ativo ? 'text-[var(--color-charcoal-500)]' : 'text-emerald-700'
          }`}
        >
          {ativo ? 'Desativar' : 'Reativar'}
        </button>
        {usos === 0 && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (confirm(`Apagar o cupom ${code}? Ele nunca foi usado.`)) {
                roda(() => deleteCouponAction(id));
              }
            }}
            className="text-xs font-semibold text-[var(--color-red-600)] hover:underline disabled:opacity-50"
          >
            Apagar
          </button>
        )}
      </span>
      {err && <span className="text-[11px] text-[var(--color-red-700)]">{err}</span>}
    </span>
  );
}
