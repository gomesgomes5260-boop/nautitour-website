'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { completePassengerNamesAction } from './actions';

const inputClass =
  'w-full border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2.5 text-[var(--color-charcoal-900)] placeholder:text-[var(--color-charcoal-400)] focus:outline-none focus:border-[var(--color-red-600)] focus:ring-2 focus:ring-[var(--color-red-100)] transition-colors';

export default function NamesForm({
  code,
  slots,
}: {
  code: string;
  slots: Array<{ id: string; label: string }>;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await completePassengerNamesAction({
        code,
        names: slots.map((s) => ({
          id: s.id,
          fullName: (values[s.id] ?? '').trim(),
        })),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDone(true);
    });
  };

  if (done) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center space-y-3">
        <CheckCircle2 size={44} className="mx-auto text-emerald-600" />
        <h2 className="text-xl font-bold text-emerald-900">
          Nomes salvos! Sua reserva está pronta pro embarque.
        </h2>
        <Link
          href={`/ticket/${encodeURIComponent(code)}`}
          className="inline-block rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-6 py-3 transition-colors"
        >
          Ver meu ticket de embarque
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-5 space-y-4"
    >
      {slots.map((slot) => (
        <label key={slot.id} className="block">
          <span className="block text-sm font-medium text-[var(--color-charcoal-700)] mb-1.5">
            {slot.label}
          </span>
          <input
            type="text"
            required
            minLength={3}
            maxLength={120}
            autoComplete="off"
            placeholder="Nome completo"
            value={values[slot.id] ?? ''}
            onChange={(e) =>
              setValues((v) => ({ ...v, [slot.id]: e.target.value }))
            }
            className={inputClass}
          />
        </label>
      ))}

      {error && (
        <p className="rounded-lg bg-[var(--color-red-50)] border border-[var(--color-red-100)] text-[var(--color-red-900)] text-sm p-3">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-[var(--color-red-600)] text-white text-sm font-semibold py-3 hover:bg-[var(--color-red-700)] transition-colors disabled:opacity-50"
      >
        {pending ? 'Salvando…' : 'Salvar nomes'}
      </button>
    </form>
  );
}
