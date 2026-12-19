'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil } from 'lucide-react';
import { updateMyProfileAction, type ProfileFields } from './actions';

/**
 * Card "Dados" do perfil: Nome / WhatsApp / Chave PIX com edição inline por
 * linha (uma linha em edição por vez). Neto é renderizado pelo server
 * component (sem edição — tabelado pela loja).
 */

type Field = keyof ProfileFields;

const FIELD_META: Record<Field, { label: string; placeholder: string; inputMode?: 'tel' }> = {
  full_name: { label: 'Nome', placeholder: 'Seu nome completo' },
  phone: { label: 'WhatsApp', placeholder: 'DDD + número', inputMode: 'tel' },
  pix_key: { label: 'Chave PIX (comissão)', placeholder: 'CPF, celular, e-mail ou aleatória' },
};

export default function ProfileDataCard({
  initial,
}: {
  initial: { full_name: string; phone: string | null; pix_key: string | null };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState(initial);
  const [editing, setEditing] = useState<Field | null>(null);
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState<string | null>(null);

  function startEdit(field: Field) {
    setEditing(field);
    setDraft(values[field] ?? '');
    setErr(null);
  }

  function save(field: Field) {
    setErr(null);
    startTransition(async () => {
      const res = await updateMyProfileAction({ [field]: draft });
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setValues((v) => ({ ...v, [field]: draft.trim() || null }));
      setEditing(null);
      router.refresh();
    });
  }

  const renderRow = (field: Field) => {
    const meta = FIELD_META[field];
    const value = values[field];
    const isEditing = editing === field;
    return (
      <div key={field} className="py-3 first:pt-0 last:pb-0">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-[#8A8A8A]">{meta.label}</p>
            {!isEditing && (
              <p className="mt-0.5 truncate text-sm font-semibold text-[#141414]">
                {value || <span className="font-normal text-[#8A8A8A]">não informado</span>}
              </p>
            )}
          </div>
          {!isEditing && (
            <button
              type="button"
              onClick={() => startEdit(field)}
              aria-label={`Editar ${meta.label}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFEFED] text-[#8A8A8A] transition-colors hover:text-[#141414]"
            >
              <Pencil size={13} />
            </button>
          )}
        </div>
        {isEditing && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={meta.placeholder}
              inputMode={meta.inputMode}
              autoFocus
              className="w-full min-w-0 flex-1 rounded-xl border border-[#D8D8D5] bg-white px-3 py-2 text-sm text-[#141414] transition-colors focus:border-[#075A5E] focus:outline-none focus:ring-2 focus:ring-[rgba(9,149,156,0.15)]"
            />
            <button
              type="button"
              onClick={() => save(field)}
              disabled={pending}
              className="rounded-full bg-[#0B3135] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#072A2E] disabled:opacity-50"
            >
              {pending ? 'Salvando…' : 'Salvar'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setErr(null);
              }}
              disabled={pending}
              className="text-xs font-semibold text-[#8A8A8A] hover:text-[#141414]"
            >
              Cancelar
            </button>
            {err && <p className="w-full text-xs font-semibold text-[#C00010]">{err}</p>}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="divide-y divide-[#EFEFED]">
      {renderRow('full_name')}
      {renderRow('phone')}
      {renderRow('pix_key')}
    </div>
  );
}
