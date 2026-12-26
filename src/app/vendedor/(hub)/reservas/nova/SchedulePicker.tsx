'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ScheduleOption } from './NovaReservaForm';

/**
 * Seletor de saída em CALENDÁRIO (pedido do dono, 22/dez): o vendedor toca
 * no dia e os horários disponíveis aparecem embaixo como botões. Substitui
 * o <select> gigante de datas.
 *
 * Dias/horas em BRT (UTC-3 fixo, sem DST desde 2019 — mesma regra dos
 * helpers do DateScheduleSelector do site).
 */

const BRT_MS = 3 * 3600_000;
const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const TIME = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
});
const MONTH_LABEL = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** "YYYY-MM-DD" do instante em BRT. */
function brtDayKey(iso: string): string {
  const d = new Date(new Date(iso).getTime() - BRT_MS);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export default function SchedulePicker({
  schedules,
  value,
  onChange,
}: {
  schedules: ScheduleOption[];
  value: string;
  onChange: (scheduleId: string) => void;
}) {
  // Agrupa as saídas por dia (BRT), já ordenadas por horário.
  const byDay = useMemo(() => {
    const map = new Map<string, ScheduleOption[]>();
    for (const s of [...schedules].sort(
      (a, b) => new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime()
    )) {
      const key = brtDayKey(s.departureAt);
      const list = map.get(key);
      if (list) list.push(s);
      else map.set(key, [s]);
    }
    return map;
  }, [schedules]);

  const selected = schedules.find((s) => s.id === value) ?? null;
  const [selectedDay, setSelectedDay] = useState<string | null>(
    selected ? brtDayKey(selected.departureAt) : null
  );

  // Mês exibido: o do dia selecionado, senão o do primeiro dia disponível,
  // senão o mês atual (BRT).
  const firstKey = selectedDay ?? byDay.keys().next().value ?? brtDayKey(new Date().toISOString());
  const [monthCursor, setMonthCursor] = useState<{ y: number; m: number }>(() => ({
    y: Number(firstKey.slice(0, 4)),
    m: Number(firstKey.slice(5, 7)) - 1,
  }));

  const daysInMonth = new Date(Date.UTC(monthCursor.y, monthCursor.m + 1, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(monthCursor.y, monthCursor.m, 1)).getUTCDay();
  const cells: Array<{ day: number; key: string; available: boolean } | null> = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) {
    const key = `${monthCursor.y}-${String(monthCursor.m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cells.push({ day, key, available: byDay.has(key) });
  }

  function moveMonth(delta: number) {
    setMonthCursor((c) => {
      const m = c.m + delta;
      const y = c.y + Math.floor(m / 12);
      return { y, m: ((m % 12) + 12) % 12 };
    });
  }

  const daySchedules = selectedDay ? (byDay.get(selectedDay) ?? []) : [];

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-[var(--color-charcoal-100)] p-3">
        <div className="flex items-center justify-between mb-2">
          <button
            type="button"
            onClick={() => moveMonth(-1)}
            aria-label="Mês anterior"
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--color-charcoal-50)]"
          >
            <ChevronLeft size={16} />
          </button>
          <p className="text-sm font-bold capitalize">
            {MONTH_LABEL.format(new Date(Date.UTC(monthCursor.y, monthCursor.m, 1)))}
          </p>
          <button
            type="button"
            onClick={() => moveMonth(1)}
            aria-label="Próximo mês"
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--color-charcoal-50)]"
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((w, i) => (
            <span
              key={`${w}-${i}`}
              className="text-[10px] font-bold uppercase text-[var(--color-charcoal-400)] py-1"
            >
              {w}
            </span>
          ))}
          {cells.map((cell, i) =>
            cell === null ? (
              <span key={`empty-${i}`} />
            ) : (
              <button
                key={cell.key}
                type="button"
                disabled={!cell.available}
                onClick={() => {
                  setSelectedDay(cell.key);
                  // Troca de dia limpa o horário escolhido (se era de outro dia).
                  if (selected && brtDayKey(selected.departureAt) !== cell.key) onChange('');
                }}
                className={`h-9 rounded-lg text-sm font-semibold transition-colors ${
                  selectedDay === cell.key
                    ? 'bg-[var(--color-charcoal-900)] text-white'
                    : cell.available
                      ? 'bg-[var(--color-red-50)] text-[var(--color-red-900)] hover:bg-[var(--color-red-100)]'
                      : 'text-[var(--color-charcoal-300)] cursor-not-allowed'
                }`}
              >
                {cell.day}
              </button>
            )
          )}
        </div>
      </div>

      {selectedDay && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-charcoal-500)] mb-2">
            Horários disponíveis
          </p>
          {daySchedules.length === 0 ? (
            <p className="text-sm text-[var(--color-charcoal-500)]">
              Nenhuma saída nesse dia.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {daySchedules.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onChange(s.id)}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                    value === s.id
                      ? 'border-[var(--color-charcoal-900)] bg-[var(--color-charcoal-900)] text-white'
                      : 'border-[var(--color-charcoal-100)] bg-white hover:border-[var(--color-charcoal-300)]'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">
                      {TIME.format(new Date(s.departureAt))} · {s.tourName}
                      {s.isTest ? ' (TESTE)' : ''}
                    </span>
                    <span
                      className={`block text-xs mt-0.5 ${
                        value === s.id ? 'text-white/70' : 'text-[var(--color-charcoal-500)]'
                      }`}
                    >
                      {s.perSlot ? 'barco inteiro' : `${s.seatsAvailable} vagas`}
                      {s.unitPriceCents != null
                        ? ` · ${PRICE.format(s.unitPriceCents / 100)}${s.perSlot ? '' : '/pessoa'}`
                        : ''}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 h-4 w-4 rounded-full border-2 ${
                      value === s.id
                        ? 'border-white bg-white'
                        : 'border-[var(--color-charcoal-300)]'
                    }`}
                    aria-hidden
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
