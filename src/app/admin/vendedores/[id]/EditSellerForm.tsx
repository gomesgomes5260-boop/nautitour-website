'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateSellerAction } from '../actions';
import { buildSellerLink } from '@/lib/seller-ref';

const inputClass =
  'w-full border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2 text-sm text-[var(--color-charcoal-900)] focus:outline-none focus:border-[var(--color-red-600)] focus:ring-2 focus:ring-[var(--color-red-100)] transition-colors';

const labelClass =
  'block text-xs font-semibold text-[var(--color-charcoal-500)] mb-1';

export type SellerForEdit = {
  id: string;
  role: 'agency' | 'seller';
  agency_id: string | null;
  full_name: string;
  phone: string | null;
  neto_value_cents: number;
  pix_key: string | null;
  ref_code: string | null;
  active: boolean;
  can_owe: boolean;
  can_request_pickup: boolean;
};

export default function EditSellerForm({
  seller,
  agencies,
  isOwner,
  canGrantPickup = false,
  pendingNetoRequest,
}: {
  seller: SellerForEdit;
  agencies: Array<{ id: string; full_name: string }>;
  /** Owner muda o neto direto; operador só abre solicitação. */
  isOwner: boolean;
  /**
   * Pode AUTORIZAR pickup em outros (regra 28/dez): owner, ou operador que é
   * ele próprio autorizado. Pra quem não pode, o toggle nem aparece (e o
   * servidor também barra).
   */
  canGrantPickup?: boolean;
  pendingNetoRequest: {
    requestedNetoCents: number;
    requestedByName: string;
  } | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const [fullName, setFullName] = useState(seller.full_name);
  const [role, setRole] = useState<'agency' | 'seller'>(seller.role);
  const [phone, setPhone] = useState(seller.phone ?? '');
  const [agencyId, setAgencyId] = useState(seller.agency_id ?? '');
  const [netoBRL, setNetoBRL] = useState(
    (seller.neto_value_cents / 100).toFixed(2).replace('.', ',')
  );
  const [pixKey, setPixKey] = useState(seller.pix_key ?? '');
  const [refCode, setRefCode] = useState(seller.ref_code ?? '');
  const [canOwe, setCanOwe] = useState(seller.can_owe);
  const [canRequestPickup, setCanRequestPickup] = useState(seller.can_request_pickup);

  function save() {
    setErr(null);
    setOk(null);
    const netoValueCents = Math.round((Number(netoBRL.replace(',', '.')) || 0) * 100);
    startTransition(async () => {
      const res = await updateSellerAction({
        id: seller.id,
        fullName,
        phone: phone || null,
        agencyId: seller.role === 'seller' ? agencyId || null : undefined,
        netoValueCents,
        pixKey: pixKey || null,
        refCode: refCode.trim() ? refCode : undefined,
        canOwe,
        // Só quem pode autorizar envia a chave — pros demais nem vai no
        // payload (o servidor barraria de qualquer jeito).
        canRequestPickup: canGrantPickup ? canRequestPickup : undefined,
        // Role só vai quando o owner mudou (operador nem vê o seletor).
        role: isOwner && role !== seller.role ? role : undefined,
      });
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setOk(
        res.netoRequested
          ? 'Alterações salvas. A mudança de neto virou SOLICITAÇÃO — aguarda aprovação do admin em Aprovações.'
          : 'Alterações salvas.'
      );
      router.refresh();
    });
  }

  function toggleActive() {
    const verb = seller.active ? 'Desativar' : 'Reativar';
    if (!confirm(`${verb} ${seller.full_name}? ${seller.active ? 'Ele perde o acesso ao painel de vendedor.' : ''}`)) {
      return;
    }
    setErr(null);
    setOk(null);
    startTransition(async () => {
      const res = await updateSellerAction({ id: seller.id, active: !seller.active });
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setOk(seller.active ? 'Vendedor desativado.' : 'Vendedor reativado.');
      router.refresh();
    });
  }

  return (
    <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>Nome completo</label>
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Telefone</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={inputClass}
          />
        </div>
        {isOwner && (
          <div>
            <label className={labelClass}>Tipo (role)</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'agency' | 'seller')}
              className={inputClass}
            >
              <option value="seller">Vendedor</option>
              <option value="agency">Agência</option>
            </select>
            <p className="text-[11px] text-[var(--color-charcoal-400)] mt-1">
              Agência enxerga as vendas dos vendedores vinculados a ela. Só o
              admin muda o tipo; agência com vendedores vinculados não vira
              vendedor.
            </p>
          </div>
        )}
        {seller.role === 'seller' && (
          <div>
            <label className={labelClass}>Agência</label>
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
        <div>
          <label className={labelClass}>Neto por inteira (R$)</label>
          <input
            inputMode="decimal"
            value={netoBRL}
            onChange={(e) => setNetoBRL(e.target.value)}
            className={inputClass}
          />
          <p className="text-[11px] text-[var(--color-charcoal-400)] mt-1">
            Valor devido à empresa por passageiro inteira. Meia paga metade.
            Comissão do vendedor = total da venda − neto.
            {!isOwner && (
              <>
                {' '}
                <strong className="text-amber-700">
                  Mudar o neto precisa de aprovação do admin
                </strong>{' '}
                — ao salvar um valor diferente, vai uma solicitação pra aba
                Aprovações.
              </>
            )}
          </p>
          {pendingNetoRequest && (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2">
              Solicitação pendente: mudar pra{' '}
              <strong>
                {(pendingNetoRequest.requestedNetoCents / 100)
                  .toFixed(2)
                  .replace('.', ',')}
              </strong>{' '}
              (pedido de {pendingNetoRequest.requestedByName}) — aguardando o
              admin em Aprovações.
            </p>
          )}
        </div>
        <div>
          <label className={labelClass}>Chave PIX (comissão)</label>
          <input
            value={pixKey}
            onChange={(e) => setPixKey(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Código do vendedor (link de vendas)</label>
          <input
            value={refCode}
            onChange={(e) => setRefCode(e.target.value.toUpperCase())}
            className={`${inputClass} uppercase font-mono`}
            placeholder="Ex.: KALINE"
          />
          <p className="text-[11px] text-[var(--color-charcoal-400)] mt-1 break-all">
            Link compartilhável: {buildSellerLink(refCode.trim() || seller.ref_code || '…')}.
            Compra feita pelo site com esse código já entra vinculada a este
            vendedor. Se o código já for de outro vendedor, aparece
            “indisponível”.
          </p>
        </div>
        <div className="md:col-span-2">
          <label className="flex items-start gap-2 text-sm text-[var(--color-charcoal-900)]">
            <input
              type="checkbox"
              checked={canOwe}
              onChange={(e) => setCanOwe(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <span className="font-semibold">Pode ficar devendo</span>
              <span className="block text-[11px] text-[var(--color-charcoal-400)] mt-0.5">
                Nas vendas com cobrança online (PIX agora / link), o vendedor
                pode receber na mão <strong>acima da comissão</strong> dele — a
                diferença entra como dívida com a loja no 1º check-in (acerto
                em Comissões). Desligado, a parte na mão é limitada à
                comissão.
              </span>
            </span>
          </label>
        </div>
        {canGrantPickup && (
          <div className="md:col-span-2">
            <label className="flex items-start gap-2 text-sm text-[var(--color-charcoal-900)]">
              <input
                type="checkbox"
                checked={canRequestPickup}
                onChange={(e) => setCanRequestPickup(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <span className="font-semibold">Pode solicitar pega (pickup)</span>
                <span className="block text-[11px] text-[var(--color-charcoal-400)] mt-0.5">
                  Libera o campo de pega/pickup nas pousadas nas vendas deste
                  vendedor — e deixa ele autorizar outros. Desligado (padrão),
                  ele não consegue pedir transfer.
                </span>
              </span>
            </label>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 mt-6 pt-4 border-t border-[var(--color-charcoal-100)]">
        <button
          type="button"
          onClick={save}
          disabled={pending || fullName.trim().length < 3}
          className="rounded-xl bg-[var(--color-red-600)] text-white text-sm font-semibold py-2.5 px-5 hover:bg-[var(--color-red-700)] transition-colors disabled:opacity-50"
        >
          {pending ? 'Salvando…' : 'Salvar alterações'}
        </button>
        <button
          type="button"
          onClick={toggleActive}
          disabled={pending}
          className={`text-sm font-semibold ${
            seller.active
              ? 'text-[var(--color-red-600)] hover:underline'
              : 'text-emerald-700 hover:underline'
          }`}
        >
          {seller.active ? 'Desativar vendedor' : 'Reativar vendedor'}
        </button>
      </div>

      {err && <p className="text-sm text-[var(--color-red-700)] mt-3">{err}</p>}
      {ok && <p className="text-sm text-emerald-700 mt-3">{ok}</p>}
    </div>
  );
}
