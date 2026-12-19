'use client';

import { useState } from 'react';

/**
 * Gráfico interativo de vendas do hub do vendedor: barras por dia do mês
 * (pax vendidos por dia, pelo created_at da reserva). Sem lib de gráfico —
 * divs puras. Os 3 meses chegam agregados do server, então a troca de mês
 * não recarrega nada.
 */

export type ChartMonth = {
  /** chave "YYYY-MM" */
  key: string;
  /** rótulo curto, ex. "dez" */
  label: string;
  /** pax vendidos por dia (índice 0 = dia 1) */
  days: number[];
};

export default function SalesChart({ months }: { months: ChartMonth[] }) {
  const [monthIdx, setMonthIdx] = useState(0);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const month = months[monthIdx] ?? months[0];
  if (!month) return null;

  const max = Math.max(1, ...month.days);
  const total = month.days.reduce((a, b) => a + b, 0);

  function pickMonth(i: number) {
    setMonthIdx(i);
    setSelectedDay(null);
  }

  return (
    <div className="mt-5">
      {/* Seletor de mês */}
      <div className="flex items-center gap-1.5">
        {months.map((m, i) => (
          <button
            key={m.key}
            type="button"
            onClick={() => pickMonth(i)}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold capitalize transition-colors ${
              i === monthIdx
                ? 'bg-white text-[#0B3135]'
                : 'bg-white/10 text-[#9FD3D6] hover:bg-white/20'
            }`}
          >
            {m.label}
          </button>
        ))}
        <span className="ml-auto text-[11px] text-[#9FD3D6]">
          {total} pax no mês
        </span>
      </div>

      {/* Barras */}
      <div className="relative mt-3">
        {selectedDay !== null && (
          <div
            className="absolute -top-9 z-10 -translate-x-1/2 rounded-lg bg-[#041d20] px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg whitespace-nowrap pointer-events-none"
            style={{
              left: `${((selectedDay + 0.5) / month.days.length) * 100}%`,
            }}
          >
            dia {selectedDay + 1} · {month.days[selectedDay]} pax
          </div>
        )}
        <div className="flex items-end gap-[2px] h-24" role="img" aria-label={`Pax vendidos por dia em ${month.label}`}>
          {month.days.map((v, i) => {
            const selected = selectedDay === i;
            const h = v > 0 ? Math.max(8, Math.round((v / max) * 100)) : 4;
            const alpha = v > 0 ? 0.35 + 0.55 * (v / max) : 0.14;
            return (
              <button
                key={i}
                type="button"
                aria-label={`Dia ${i + 1}: ${v} pax`}
                onClick={() => setSelectedDay(selected ? null : i)}
                className="flex-1 flex items-end h-full group min-w-0"
              >
                <span
                  className="w-full rounded-full transition-all"
                  style={{
                    height: `${h}%`,
                    backgroundColor: selected
                      ? '#FFFFFF'
                      : `rgba(222,245,241,${alpha.toFixed(2)})`,
                  }}
                />
              </button>
            );
          })}
        </div>
        <div className="mt-1.5 flex justify-between text-[10px] text-[#9FD3D6]/70">
          <span>1</span>
          <span>{Math.ceil(month.days.length / 2)}</span>
          <span>{month.days.length}</span>
        </div>
      </div>
    </div>
  );
}
