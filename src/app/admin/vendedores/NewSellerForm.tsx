'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createSellerAction, linkOperatorAsSellerAction } from './actions';

const inputClass =
  'w-full border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2 text-sm text-[var(--color-charcoal-900)] focus:outline-none focus:border-[var(--color-red-600)] focus:ring-2 focus:ring-[var(--color-red-100)] transition-colors';

const labelClass =
  'block text-xs font-semibold text-[var(--color-charcoal-500)] mb-1';

export default function NewSellerForm({
  agencies,
  operators,
  isOwner,
}: {
  agencies: Array<{ id: string; full_name: string }>;
  operators: Array<{ userId: string; email: string }>;
  /** Só o owner cria com neto diferente do padrão; operador cria no padrão. */
  isOwner: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [openForm, setOpenForm] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  // 'novo' cria conta nova (terceirizado); 'equipe' vincula a conta de um
  // operador existente como vendedor da loja (mesmo login pros dois papéis).
  const [mode, setMode] = useState<'novo' | 'equipe'>('novo');
  const [operatorUserId, setOperatorUserId] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'agency' | 'seller'>('seller');
  const [agencyId, setAgencyId] = useState('');
  const [netoBRL, setNetoBRL] = useState('');
  const [pixKey, setPixKey] = useState('');

  function resetFields() {
    setEmail('');
    setPassword('');
    setFullName('');
    setPhone('');
    setNetoBRL('');
    setPixKey('');
    setOperatorUserId('');
  }

  function submit() {
    setErr(null);
    setOk(null);
    const netoValueCents = Math.round((Number(netoBRL.replace(',', '.')) || 0) * 100);
    startTransition(async () => {
      const res =
        mode === 'equipe'
          ? await linkOperatorAsSellerAction({
              userId: operatorUserId,
              fullName,
              phone: phone || null,
              netoValueCents,
              pixKey: pixKey || null,
            })
          : await createSellerAction({
              email,
              password,
              fullName,
              phone: phone || null,
              role,
              agencyId: role === 'seller' && agencyId ? agencyId : null,
              netoValueCents,
              pixKey: pixKey || null,
            });
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setOk(
        mode === 'equipe'
          ? `Operador vinculado como vendedor: ${fullName}`
          : `Vendedor criado: ${fullName}`
      );
      resetFields();
      setOpenForm(false);
      router.refresh();
    });
  }

  const canSubmit =
    mode === 'equipe'
      ? !!operatorUserId && fullName.trim().length >= 3
      : !!email.trim() && !!fullName.trim() && password.length >= 8;

  return (
    <div>
      {!openForm && (
        <button
          type="button"
          onClick={() => setOpenForm(true)}
          className="rounded-xl bg-[var(--color-red-600)] text-white text-sm font-semibold py-2.5 px-5 hover:bg-[var(--color-red-700)] transition-colors"
        >
          Novo vendedor
        </button>
      )}

      {openForm && (
        <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6">
          <h3 className="text-sm font-bold text-[var(--color-charcoal-900)] mb-4">
            Novo vendedor / agência
          </h3>

          {/* Terceirizado (conta nova) × operador da equipe (conta existente) */}
          <div className="inline-flex rounded-full border border-[var(--color-charcoal-200)] p-0.5 mb-4 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode('novo')}
              className={`rounded-full px-3 py-1.5 transition-colors ${
                mode === 'novo'
                  ? 'bg-[var(--color-charcoal-900)] text-white'
                  : 'text-[var(--color-charcoal-500)] hover:text-[var(--color-charcoal-900)]'
              }`}
            >
              Conta nova (terceirizado)
            </button>
            <button
              type="button"
              onClick={() => setMode('equipe')}
              className={`rounded-full px-3 py-1.5 transition-colors ${
                mode === 'equipe'
                  ? 'bg-[var(--color-charcoal-900)] text-white'
                  : 'text-[var(--color-charcoal-500)] hover:text-[var(--color-charcoal-900)]'
              }`}
            >
              Operador da equipe
            </button>
          </div>

          {mode === 'equipe' && (
            <p className="text-xs text-[var(--color-charcoal-500)] mb-4">
              Usa a conta que o operador já tem: ele continua fazendo check-in
              no scan e passa a registrar vendas no painel do vendedor, com
              comissão calculada pelo neto abaixo.
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {mode === 'equipe' && (
              <div>
                <label className={labelClass}>Operador *</label>
                <select
                  value={operatorUserId}
                  onChange={(e) => setOperatorUserId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Selecione…</option>
                  {operators.map((o) => (
                    <option key={o.userId} value={o.userId}>
                      {o.email}
                    </option>
                  ))}
                </select>
                {operators.length === 0 && (
                  <p className="text-[11px] text-[var(--color-charcoal-500)] mt-1">
                    Todos os operadores já estão vinculados como vendedores.
                  </p>
                )}
              </div>
            )}
            <div>
              <label className={labelClass}>Nome completo *</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={inputClass}
                placeholder="Nome do vendedor"
              />
            </div>
            <div>
              <label className={labelClass}>Telefone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputClass}
                placeholder="(22) 99999-9999"
              />
            </div>
            {mode === 'novo' && (
              <>
                <div>
                  <label className={labelClass}>E-mail (login) *</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                    placeholder="email@exemplo.com"
                  />
                </div>
                <div>
                  <label className={labelClass}>Senha temporária * (mín. 8)</label>
                  <input
                    type="text"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputClass}
                    placeholder="Senha inicial do vendedor"
                  />
                </div>
                <div>
                  <label className={labelClass}>Tipo</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'agency' | 'seller')}
                    className={inputClass}
                  >
                    <option value="seller">Vendedor</option>
                    <option value="agency">Agência</option>
                  </select>
                </div>
                {role === 'seller' && (
                  <div>
                    <label className={labelClass}>Agência (opcional)</label>
                    <select
                      value={agencyId}
                      onChange={(e) => setAgencyId(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Independente</option>
                      {agencies.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}
            {isOwner ? (
              <div>
                <label className={labelClass}>Neto por inteira (R$)</label>
                <input
                  inputMode="decimal"
                  value={netoBRL}
                  onChange={(e) => setNetoBRL(e.target.value)}
                  className={inputClass}
                  placeholder="Ex.: 100,00 — meia paga metade"
                />
              </div>
            ) : (
              <div>
                <label className={labelClass}>Neto por inteira</label>
                <p className="text-xs text-[var(--color-charcoal-500)] border border-dashed border-[var(--color-charcoal-200)] rounded-lg px-3 py-2.5">
                  Entra com o <strong>neto padrão</strong> da loja. Pra mudar
                  depois, salve a alteração no detalhe do vendedor — vira
                  solicitação pro admin aprovar em Aprovações.
                </p>
              </div>
            )}
            <div>
              <label className={labelClass}>Chave PIX (comissão)</label>
              <input
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                className={inputClass}
                placeholder="CPF, e-mail, telefone ou aleatória"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 mt-5">
            <button
              type="button"
              onClick={submit}
              disabled={pending || !canSubmit}
              className="rounded-xl bg-[var(--color-red-600)] text-white text-sm font-semibold py-2.5 px-5 hover:bg-[var(--color-red-700)] transition-colors disabled:opacity-50"
            >
              {pending
                ? 'Salvando…'
                : mode === 'equipe'
                  ? 'Vincular operador'
                  : 'Criar vendedor'}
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
