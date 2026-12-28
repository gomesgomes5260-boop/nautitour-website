'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';
import { createSailorAction, removeSailorAction } from './actions';

const inputClass =
  'w-full border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2 text-sm text-[var(--color-charcoal-900)] focus:outline-none focus:border-[var(--color-red-600)] focus:ring-2 focus:ring-[var(--color-red-100)] transition-colors';
const labelClass = 'block text-xs font-semibold text-[var(--color-charcoal-500)] mb-1';

/** Form de criação de marinheiro (conta só-scanner). */
export function NewSailorForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function submit() {
    setErr(null);
    startTransition(async () => {
      const res = await createSailorAction({ fullName, email, password });
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setFullName('');
      setEmail('');
      setPassword('');
      setOpen(false);
      router.refresh();
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-xl bg-[#C00010] hover:bg-[#A0000D] text-white text-sm font-semibold py-2.5 px-5 transition-colors"
      >
        <Plus size={15} /> Novo marinheiro
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-black/5 bg-white p-4 space-y-3">
      <p className="text-sm font-bold text-[#141414]">Novo marinheiro</p>
      <div>
        <label className={labelClass}>Nome *</label>
        <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>E-mail de login *</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass}
          autoComplete="off"
        />
      </div>
      <div>
        <label className={labelClass}>Senha temporária * (mín. 8)</label>
        <input
          type="text"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
          autoComplete="off"
        />
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={submit}
          disabled={pending || fullName.trim().length < 3 || !email || password.length < 8}
          className="rounded-xl bg-[#C00010] hover:bg-[#A0000D] text-white text-sm font-semibold py-2.5 px-5 transition-colors disabled:opacity-50"
        >
          {pending ? 'Criando…' : 'Criar marinheiro'}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-sm font-semibold text-[#8A8A8A] hover:underline"
        >
          Cancelar
        </button>
      </div>
      {err && <p className="text-sm text-[var(--color-red-700)]">{err}</p>}
      <p className="text-[11px] text-[#8A8A8A] leading-relaxed">
        O marinheiro entra em <strong>vendedor.nautitour.com.br</strong> com
        esse e-mail e senha e cai direto no scanner de check-in — ele não vê
        mais nada do hub nem do painel.
      </p>
    </div>
  );
}

/** Remove o acesso de um marinheiro. */
export function RemoveSailorButton({
  userId,
  name,
}: {
  userId: string;
  name: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  function run() {
    if (!confirm(`Remover o acesso de ${name}? Ele não consegue mais abrir o scanner.`)) return;
    setErr(null);
    startTransition(async () => {
      const res = await removeSailorAction({ userId });
      if (!res.ok) {
        setErr(res.error);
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
        aria-label={`Remover ${name}`}
        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-red-600)] hover:underline disabled:opacity-50"
      >
        <Trash2 size={13} /> {pending ? 'Removendo…' : 'Remover acesso'}
      </button>
      {err && <p className="text-xs text-[var(--color-red-700)] mt-1">{err}</p>}
    </div>
  );
}
