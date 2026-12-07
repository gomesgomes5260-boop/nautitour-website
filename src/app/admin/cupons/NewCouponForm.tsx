'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createCouponAction } from './actions';

const inputClass =
  'w-full border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2 text-sm text-[var(--color-charcoal-900)] focus:outline-none focus:border-[var(--color-red-600)] focus:ring-2 focus:ring-[var(--color-red-100)] transition-colors';
const labelClass = 'block text-xs font-semibold text-[var(--color-charcoal-500)] mb-1';

const TIPO_LABEL: Record<string, string> = {
  percent_total: '% sobre o total',
  valor_total: 'R$ fixo no total',
  valor_por_pessoa: 'R$ por pessoa',
  preco_por_pessoa: 'Preço promocional por pessoa',
  nth_pessoa: 'Regra progressiva (ex.: a 3ª sai pela metade)',
};

export default function NewCouponForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [openForm, setOpenForm] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [descricao, setDescricao] = useState('');
  const [tipo, setTipo] = useState('percent_total');
  const [percent, setPercent] = useState('');
  const [valorBRL, setValorBRL] = useState('');
  const [nthBeneficio, setNthBeneficio] = useState<'percent' | 'valor'>('percent');
  const [nth, setNth] = useState('3');
  const [nthRepete, setNthRepete] = useState(true);
  const [minPax, setMinPax] = useState('1');
  const [minInteiras, setMinInteiras] = useState('0');
  const [validoDe, setValidoDe] = useState('');
  const [validoAte, setValidoAte] = useState('');
  const [maxUsos, setMaxUsos] = useState('');

  const usaPercent = tipo === 'percent_total' || (tipo === 'nth_pessoa' && nthBeneficio === 'percent');
  const usaValor = !usaPercent && tipo !== 'percent_total';

  function submit() {
    setErr(null);
    setOk(null);
    const valorCents = Math.round((Number(valorBRL.replace(',', '.')) || 0) * 100);
    startTransition(async () => {
      const res = await createCouponAction({
        code,
        descricao,
        tipo,
        percent: usaPercent ? Number(percent.replace(',', '.')) || null : null,
        valorCents: usaValor && valorCents > 0 ? valorCents : null,
        nth: tipo === 'nth_pessoa' ? Number(nth) || null : null,
        nthRepete,
        minPax: Number(minPax) || 1,
        minInteiras: Number(minInteiras) || 0,
        validoDe,
        validoAte,
        maxUsos: maxUsos.trim() ? Number(maxUsos) || null : null,
      });
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setOk(`Cupom ${code.trim().toUpperCase()} criado.`);
      setCode('');
      setDescricao('');
      setPercent('');
      setValorBRL('');
      setMaxUsos('');
      setValidoDe('');
      setValidoAte('');
      setOpenForm(false);
      router.refresh();
    });
  }

  return (
    <div>
      {!openForm && (
        <button
          type="button"
          onClick={() => setOpenForm(true)}
          className="rounded-xl bg-[var(--color-red-600)] text-white text-sm font-semibold py-2.5 px-5 hover:bg-[var(--color-red-700)] transition-colors"
        >
          Novo cupom
        </button>
      )}

      {openForm && (
        <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6">
          <h3 className="text-sm font-bold text-[var(--color-charcoal-900)] mb-4">Novo cupom</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Código *</label>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className={`${inputClass} uppercase font-mono`}
                placeholder="Ex.: PROMO10"
              />
            </div>
            <div>
              <label className={labelClass}>Descrição (aparece pro cliente)</label>
              <input
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                className={inputClass}
                placeholder="Ex.: 10% de desconto de lançamento"
              />
            </div>
            <div>
              <label className={labelClass}>Matemática</label>
              <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={inputClass}>
                {Object.entries(TIPO_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            {tipo === 'nth_pessoa' && (
              <>
                <div>
                  <label className={labelClass}>A cada quantas inteiras? *</label>
                  <input
                    inputMode="numeric"
                    value={nth}
                    onChange={(e) => setNth(e.target.value)}
                    className={inputClass}
                    placeholder="Ex.: 3 = a 3ª ganha o benefício"
                  />
                  <label className="flex items-center gap-2 mt-2 text-xs text-[var(--color-charcoal-700)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={nthRepete}
                      onChange={(e) => setNthRepete(e.target.checked)}
                      className="w-4 h-4 rounded accent-[var(--color-red-600)]"
                    />
                    Repete em grupos (6 inteiras = 2 benefícios)
                  </label>
                </div>
                <div>
                  <label className={labelClass}>Benefício dessa inteira</label>
                  <select
                    value={nthBeneficio}
                    onChange={(e) => setNthBeneficio(e.target.value as 'percent' | 'valor')}
                    className={inputClass}
                  >
                    <option value="percent">% de desconto na passagem</option>
                    <option value="valor">R$ de desconto na passagem</option>
                  </select>
                </div>
              </>
            )}

            {usaPercent && (
              <div>
                <label className={labelClass}>Percentual (%) *</label>
                <input
                  inputMode="decimal"
                  value={percent}
                  onChange={(e) => setPercent(e.target.value)}
                  className={inputClass}
                  placeholder="Ex.: 10 ou 50"
                />
              </div>
            )}
            {usaValor && (
              <div>
                <label className={labelClass}>
                  {tipo === 'preco_por_pessoa' ? 'Preço promocional por inteira (R$) *' : 'Valor (R$) *'}
                </label>
                <input
                  inputMode="decimal"
                  value={valorBRL}
                  onChange={(e) => setValorBRL(e.target.value)}
                  className={inputClass}
                  placeholder="Ex.: 10,00"
                />
              </div>
            )}

            <div>
              <label className={labelClass}>Mínimo de passageiros</label>
              <input
                inputMode="numeric"
                value={minPax}
                onChange={(e) => setMinPax(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Mínimo de inteiras</label>
              <input
                inputMode="numeric"
                value={minInteiras}
                onChange={(e) => setMinInteiras(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Vale a partir de (opcional)</label>
              <input
                type="datetime-local"
                value={validoDe}
                onChange={(e) => setValidoDe(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Vale até (opcional)</label>
              <input
                type="datetime-local"
                value={validoAte}
                onChange={(e) => setValidoAte(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Limite de usos (vazio = ilimitado)</label>
              <input
                inputMode="numeric"
                value={maxUsos}
                onChange={(e) => setMaxUsos(e.target.value)}
                className={inputClass}
                placeholder="Ex.: 50"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 mt-5">
            <button
              type="button"
              onClick={submit}
              disabled={pending || code.trim().length < 3}
              className="rounded-xl bg-[var(--color-red-600)] text-white text-sm font-semibold py-2.5 px-5 hover:bg-[var(--color-red-700)] transition-colors disabled:opacity-50"
            >
              {pending ? 'Criando…' : 'Criar cupom'}
            </button>
            <button
              type="button"
              onClick={() => setOpenForm(false)}
              disabled={pending}
              className="text-sm text-[var(--color-charcoal-500)] hover:text-[var(--color-charcoal-900)]"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {err && <p className="text-sm text-[var(--color-red-700)] mt-3">{err}</p>}
      {ok && <p className="text-sm text-emerald-700 mt-3">{ok}</p>}
    </div>
  );
}
