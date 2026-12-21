'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { editScheduleAction } from './actions';

/**
 * Vagas emprestadas: soma vagas extras na capacidade DESTA saída
 * (barco emprestado / segunda embarcação). Atalho rápido — por baixo
 * usa o mesmo editScheduleAction do formulário de edição da saída.
 */
export default function AddSeatsButton({
  scheduleId,
  capacity,
}: {
  scheduleId: string;
  capacity: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState('');
  const [err, setErr] = useState<string | null>(null);

  function addSeats() {
    setErr(null);
    const n = parseInt(value.replace('+', ''), 10);
    if (!Number.isInteger(n) || n < 1 || n > 200) {
      setErr('Informe de 1 a 200 vagas.');
      return;
    }
    if (
      !confirm(
        `Adicionar ${n} vagas emprestadas? Capacidade vai de ${capacity} pra ${capacity + n}.`
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await editScheduleAction({
        scheduleId,
        capacity: capacity + n,
        notifyCustomers: false,
      });
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setValue('');
      router.refresh();
    });
  }

  return (
    <span className="inline-flex flex-col gap-1 align-middle">
      <span className="inline-flex items-center gap-2">
        <input
          inputMode="numeric"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="+10"
          className="w-[70px] border border-[var(--color-charcoal-200)] rounded-lg px-2 py-1.5 text-xs text-[var(--color-charcoal-900)] focus:outline-none focus:border-[var(--color-red-600)] transition-colors"
        />
        <button
          type="button"
          onClick={addSeats}
          disabled={pending}
          className="rounded-lg border border-[var(--color-charcoal-200)] text-xs font-semibold px-3 py-1.5 text-[var(--color-charcoal-700)] hover:border-[var(--color-charcoal-400)] transition-colors disabled:opacity-50"
        >
          {pending ? 'Adicionando…' : 'Adicionar vagas'}
        </button>
        <span className="text-[10px] text-[var(--color-charcoal-400)]">
          barco emprestado? some as vagas aqui
        </span>
      </span>
      {err && <span className="text-[11px] text-[var(--color-red-700)]">{err}</span>}
    </span>
  );
}
