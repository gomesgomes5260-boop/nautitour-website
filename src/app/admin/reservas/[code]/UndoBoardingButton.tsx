'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { undoBoardingAction } from '../../scan/actions';

/**
 * Desfaz um embarque marcado por engano (regra 28/dez: o status do check-in
 * "pode ser alterado manualmente pelo admin, lá nas reservas"). A reserva
 * volta pra "Confirmada". A comissão já registrada no 1º check-in NÃO é
 * desfeita automaticamente (acerto em Comissões, se precisar).
 */
export default function UndoBoardingButton({ bookingCode }: { bookingCode: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    if (
      !confirm(
        `Desfazer o embarque da reserva ${bookingCode}?\n\nEla volta pra "Confirmada" (o QR libera o check-in de novo). Se a comissão do vendedor já foi registrada, ela NÃO é desfeita.`
      )
    )
      return;
    setError(null);
    startTransition(async () => {
      const res = await undoBoardingAction(bookingCode);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div>
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className="w-full border border-[var(--color-charcoal-300)] text-[var(--color-charcoal-700)] hover:bg-[var(--color-charcoal-50)] text-sm font-semibold px-4 py-2 rounded-full transition-colors disabled:opacity-60"
      >
        {pending ? 'Desfazendo…' : '↩️ Desfazer embarque'}
      </button>
      {error && (
        <p className="text-xs text-[var(--color-red-700)] mt-1.5">{error}</p>
      )}
    </div>
  );
}
