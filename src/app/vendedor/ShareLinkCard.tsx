'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Check, Pencil } from 'lucide-react';
import { updateMyRefCodeAction } from './actions';
import { buildSellerLink } from '@/lib/seller-ref';

/**
 * Card "Seu link de vendas" do painel do vendedor: link compartilhável
 * (/v/<code>) com copiar, e edição do próprio código — uso ilimitado, é o
 * identificador permanente das vendas desse vendedor no site.
 */
export default function ShareLinkCard({ initialCode }: { initialCode: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [code, setCode] = useState(initialCode);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initialCode);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const link = buildSellerLink(code);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setErr('Não consegui copiar — selecione o link e copie manualmente.');
    }
  }

  function salvar() {
    setErr(null);
    startTransition(async () => {
      const res = await updateMyRefCodeAction(draft);
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setCode(res.code);
      setDraft(res.code);
      setEditing(false);
      router.refresh();
    });
  }

  return (
    <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[var(--color-charcoal-900)]">
            Seu link de vendas
          </h2>
          <p className="text-xs text-[var(--color-charcoal-500)] mt-1">
            Compartilhe com o cliente: a compra que ele fizer pelo site com seu
            código já entra como venda sua e a comissão é registrada no embarque.
            O código não expira e vale pra quantas vendas vierem.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm text-[var(--color-charcoal-900)] bg-[var(--color-charcoal-50)] border border-[var(--color-charcoal-100)] rounded-lg px-3 py-2 break-all">
          {link}
        </span>
        <button
          type="button"
          onClick={copiar}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-charcoal-900)] text-white text-xs font-bold px-3 py-2 hover:bg-black transition-colors"
        >
          {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
          {copied ? 'Copiado!' : 'Copiar link'}
        </button>
      </div>

      <div className="mt-3">
        {!editing ? (
          <button
            type="button"
            onClick={() => {
              setDraft(code);
              setEditing(true);
              setErr(null);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-charcoal-500)] hover:text-[var(--color-charcoal-900)]"
          >
            <Pencil size={12} />
            Editar código ({code})
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value.toUpperCase())}
              className="w-44 border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2 text-sm font-mono uppercase text-[var(--color-charcoal-900)] focus:outline-none focus:border-[var(--color-red-600)] focus:ring-2 focus:ring-[var(--color-red-100)] transition-colors"
              placeholder="SEUCODIGO"
            />
            <button
              type="button"
              onClick={salvar}
              disabled={pending || draft.trim().length < 2}
              className="rounded-full bg-[var(--color-red-600)] hover:bg-[var(--color-red-700)] text-white text-xs font-bold px-4 py-2 transition-colors disabled:opacity-50"
            >
              {pending ? 'Salvando…' : 'Salvar'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setErr(null);
              }}
              disabled={pending}
              className="text-xs text-[var(--color-charcoal-500)] hover:text-[var(--color-charcoal-900)]"
            >
              Cancelar
            </button>
          </div>
        )}
        {err && <p className="text-xs font-semibold text-[var(--color-red-700)] mt-2">{err}</p>}
      </div>
    </div>
  );
}
