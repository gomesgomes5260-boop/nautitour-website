'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Link2, Copy, RefreshCw } from 'lucide-react';
import { rotateInviteAction } from './actions';

export default function SellerInviteCard({
  url,
  validUntilLabel,
  uses,
}: {
  url: string;
  validUntilLabel: string;
  uses: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function copy() {
    setErr(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErr('Não foi possível copiar — selecione o link e copie manualmente.');
    }
  }

  const waText = encodeURIComponent(
    `Olá! Faça seu cadastro de vendedor Nautitour por este link: ${url}`
  );

  function revoke() {
    if (
      !window.confirm(
        'Revogar o link atual e gerar um novo? Quem tiver o link antigo não vai mais conseguir se cadastrar.'
      )
    ) {
      return;
    }
    setErr(null);
    startTransition(async () => {
      const res = await rotateInviteAction();
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setCopied(false);
      router.refresh();
    });
  }

  return (
    <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6">
      <div className="flex items-center gap-2 mb-1">
        <Link2 className="h-4 w-4 text-[var(--color-red-600)]" aria-hidden />
        <h2 className="font-bold text-[var(--color-charcoal-900)]">
          Link de cadastro de vendedor
        </h2>
      </div>
      <p className="text-sm text-[var(--color-charcoal-500)] mb-4">
        Qualquer vendedor que se cadastrar por este link entra com o neto
        padrão da loja.
      </p>

      <div className="rounded-lg border border-[var(--color-charcoal-100)] bg-[var(--color-charcoal-50)] px-3 py-2 font-mono text-xs text-[var(--color-charcoal-700)] break-all select-all mb-3">
        {url}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1.5 bg-[var(--color-red-600)] text-white text-sm font-semibold px-4 py-1.5 rounded hover:opacity-90"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden />
          {copied ? 'Copiado!' : 'Copiar'}
        </button>
        <a
          href={`https://wa.me/?text=${waText}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 border border-emerald-300 bg-emerald-50 text-emerald-800 text-sm font-semibold px-4 py-1.5 rounded hover:bg-emerald-100"
        >
          Enviar no WhatsApp
        </a>
        <button
          type="button"
          onClick={revoke}
          disabled={pending}
          className="inline-flex items-center gap-1.5 border border-[var(--color-charcoal-200)] text-[var(--color-charcoal-700)] text-sm font-semibold px-4 py-1.5 rounded hover:bg-[var(--color-charcoal-50)] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${pending ? 'animate-spin' : ''}`}
            aria-hidden
          />
          {pending ? 'Gerando…' : 'Revogar e gerar novo'}
        </button>
      </div>

      <p className="text-xs text-[var(--color-charcoal-500)]">
        Válido até {validUntilLabel} — renova sozinho ·{' '}
        {uses === 1 ? '1 cadastro' : `${uses} cadastros`} por este link
      </p>
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
    </div>
  );
}
