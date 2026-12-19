'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Check, Pencil, Send } from 'lucide-react';
import { updateMyRefCodeAction } from '../actions';
import { buildSellerLink } from '@/lib/seller-ref';

/**
 * Card "Seu código" do perfil do vendedor: código grande (identificador
 * permanente das vendas no site, uso ilimitado), link /v/<code> com Copiar e
 * Enviar (WhatsApp), e edição do próprio código.
 */
export default function ShareLinkCard({ initialCode }: { initialCode: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [code, setCode] = useState(initialCode);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initialCode ?? '');
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const link = code ? buildSellerLink(code) : null;
  const waHref = link
    ? `https://wa.me/?text=${encodeURIComponent(
        `Reserve seu passeio em Búzios comigo: ${link}`
      )}`
    : null;

  async function copiar() {
    if (!link) return;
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
    <section className="rounded-[28px] bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-[#141414]">Seu código</h2>
        <span className="rounded-full bg-[rgba(9,149,156,0.12)] px-2.5 py-0.5 text-[10px] font-semibold text-[#075A5E]">
          uso ilimitado
        </span>
      </div>

      {!editing ? (
        <div className="mt-3 flex items-center gap-3">
          <p className="font-mono text-3xl font-bold tracking-tight text-[#141414] break-all">
            {code ?? '—'}
          </p>
          <button
            type="button"
            onClick={() => {
              setDraft(code ?? '');
              setEditing(true);
              setErr(null);
            }}
            aria-label="Editar código"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFEFED] text-[#8A8A8A] hover:text-[#141414] transition-colors"
          >
            <Pencil size={13} />
          </button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value.toUpperCase())}
            className="w-40 rounded-xl border border-[#D8D8D5] bg-white px-3 py-2 font-mono text-sm uppercase text-[#141414] focus:outline-none focus:border-[#075A5E] focus:ring-2 focus:ring-[rgba(9,149,156,0.15)] transition-colors"
            placeholder="SEUCODIGO"
          />
          <button
            type="button"
            onClick={salvar}
            disabled={pending || draft.trim().length < 2}
            className="rounded-full bg-[#0B3135] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#072A2E] disabled:opacity-50"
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
            className="text-xs font-semibold text-[#8A8A8A] hover:text-[#141414]"
          >
            Cancelar
          </button>
        </div>
      )}
      {err && <p className="mt-2 text-xs font-semibold text-[#C00010]">{err}</p>}

      <p className="mt-2 text-xs text-[#8A8A8A]">
        A compra que o cliente fizer pelo site com seu link já entra como venda
        sua — a comissão é registrada no embarque.
      </p>

      {link && (
        <>
          <div className="mt-3 rounded-2xl bg-[#EFEFED] px-4 py-3">
            <p className="break-all font-mono text-xs text-[#141414]">{link}</p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={copiar}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0B3135] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#072A2E]"
            >
              {copied ? <Check size={13} className="text-[#20C098]" /> : <Copy size={13} />}
              {copied ? 'Copiado!' : 'Copiar'}
            </button>
            <a
              href={waHref ?? '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[rgba(9,149,156,0.12)] px-4 py-2.5 text-xs font-bold text-[#075A5E] transition-colors hover:bg-[rgba(9,149,156,0.2)]"
            >
              <Send size={13} />
              Enviar
            </a>
          </div>
        </>
      )}
    </section>
  );
}
