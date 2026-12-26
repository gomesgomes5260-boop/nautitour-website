'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { checkInBookingAction } from '../../scan/actions';

/**
 * "Marcar embarque concluído" direto no detalhe da reserva — pro caso do
 * cliente que embarcou sem ter o QR escaneado. Usa a MESMA action do
 * scanner/manifesto: check-in idempotente (reserva vira concluída) e
 * registro da comissão do vendedor no primeiro check-in.
 */
export default function MarkBoardedButton({ bookingCode }: { bookingCode: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    if (
      !confirm(
        `Confirmar que o embarque da reserva ${bookingCode} foi concluído?\n\nA reserva vira "Concluída" e, se for venda de vendedor, a comissão é registrada em Comissões.`
      )
    )
      return;
    setError(null);
    startTransition(async () => {
      const res = await checkInBookingAction(bookingCode);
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
        className="w-full bg-[var(--color-charcoal-900)] hover:bg-black text-white text-sm font-semibold px-4 py-2 rounded-full transition-colors disabled:opacity-60"
      >
        {pending ? 'Confirmando…' : '✅ Marcar embarque concluído'}
      </button>
      {error && (
        <p className="text-xs text-[var(--color-red-700)] mt-1.5">{error}</p>
      )}
    </div>
  );
}
