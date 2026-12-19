'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateDefaultNetoAction } from './actions';

const PRICE = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

type Mode = 'nenhum' | 'tabelados' | 'todos';

const MODES: { value: Mode; label: string; hint: string }[] = [
  {
    value: 'nenhum',
    label: 'Só o padrão (novos vendedores)',
    hint: 'Quem já está cadastrado mantém o neto atual.',
  },
  {
    value: 'tabelados',
    label: 'Também os vendedores que estão no valor antigo',
    hint: 'Quem tem neto negociado (diferente do padrão antigo) não muda.',
  },
  {
    value: 'todos',
    label: 'Todos os vendedores',
    hint: 'Sobrescreve inclusive netos negociados individualmente.',
  },
];

export default function DefaultNetoForm({
  currentCents,
}: {
  currentCents: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [valueBRL, setValueBRL] = useState((currentCents / 100).toFixed(2));
  const [mode, setMode] = useState<Mode>('nenhum');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const parsedCents = valueBRL.trim()
    ? Math.round(parseFloat(valueBRL.replace(',', '.')) * 100)
    : NaN;
  const changed = Number.isInteger(parsedCents) && parsedCents !== currentCents;

  function save() {
    setErr(null);
    setOk(null);
    if (!Number.isInteger(parsedCents) || parsedCents < 0) {
      setErr('Valor inválido');
      return;
    }
    if (parsedCents === currentCents) {
      setErr('O valor é igual ao padrão atual — nada a salvar.');
      return;
    }
    startTransition(async () => {
      const res = await updateDefaultNetoAction({
        netoCents: parsedCents,
        mode,
      });
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setOk(
        mode === 'nenhum'
          ? 'Padrão atualizado. Vendedores existentes mantêm o neto atual.'
          : `Padrão atualizado. ${res.sellersUpdated} ${
              res.sellersUpdated === 1
                ? 'vendedor atualizado'
                : 'vendedores atualizados'
            }.`
      );
      setMode('nenhum');
      router.refresh();
    });
  }

  return (
    <div className="border border-gray-200 rounded p-4">
      <div className="mb-3 text-sm text-[var(--color-charcoal-900)]">
        <span className="text-xs text-gray-500 uppercase block">
          Valor atual
        </span>
        <strong>{PRICE.format(currentCents / 100)}</strong> por inteira · meia
        = metade
      </div>

      <div className="mb-3 max-w-xs">
        <label className="block text-xs text-gray-600 mb-1">
          Novo neto padrão (R$ por inteira)
        </label>
        <input
          type="text"
          inputMode="decimal"
          value={valueBRL}
          onChange={(e) => setValueBRL(e.target.value)}
          placeholder="ex: 100.00"
          className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm font-mono"
        />
      </div>

      {changed && (
        <fieldset className="mb-3">
          <legend className="text-xs text-gray-600 mb-1.5">
            Aplicar o novo valor a quem?
          </legend>
          <div className="space-y-1.5">
            {MODES.map((m) => (
              <label
                key={m.value}
                className="flex items-start gap-2 text-sm cursor-pointer"
              >
                <input
                  type="radio"
                  name="neto-mode"
                  value={m.value}
                  checked={mode === m.value}
                  onChange={() => setMode(m.value)}
                  className="mt-0.5"
                />
                <span>
                  <strong>{m.label}</strong>{' '}
                  <span className="text-gray-600">({m.hint})</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={pending || !changed}
          className="bg-[var(--color-red-600)] text-white text-sm px-4 py-1.5 rounded hover:opacity-90 disabled:opacity-50"
        >
          {pending ? 'Salvando…' : 'Salvar'}
        </button>
        {err && <span className="text-sm text-red-700">{err}</span>}
        {ok && <span className="text-sm text-green-700">{ok}</span>}
      </div>
    </div>
  );
}
