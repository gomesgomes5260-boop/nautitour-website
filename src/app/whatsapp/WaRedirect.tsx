'use client';

import { useEffect, useRef } from 'react';

/**
 * Redirect automático da landing /whatsapp: monta a URL do /api/wa com a
 * campanha (?c=…) e navega sozinho após ~1,2s — tempo da marca aparecer.
 * O botão fica como saída manual (e pro Google não ver página sem ação).
 * O href é atualizado via ref (DOM direto) pra não cair no erro nº 7 do
 * CLAUDE.md (react-hooks/set-state-in-effect).
 */
export default function WaRedirect() {
  const linkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const campaign = (params.get('c') ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .slice(0, 40);
    const url = `/api/wa?s=${campaign ? `ads-${campaign}` : 'ads'}`;
    if (linkRef.current) linkRef.current.href = url;
    const timer = setTimeout(() => {
      window.location.replace(url);
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <a
      ref={linkRef}
      href="/api/wa?s=ads"
      className="inline-flex items-center justify-center gap-2 w-full rounded-full bg-[#25D366] px-6 py-4 text-base font-bold text-[#073B2A] shadow-[0_10px_30px_rgba(0,0,0,0.25)] hover:brightness-105"
    >
      {/* Ícone do WhatsApp (lucide 1.8 não tem ícones de marca) */}
      <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
        <path d="M12.04 2c-5.46 0-9.9 4.43-9.9 9.88 0 1.74.46 3.45 1.32 4.95L2.05 22l5.3-1.38a9.9 9.9 0 0 0 4.69 1.19h.01c5.45 0 9.89-4.43 9.89-9.88 0-2.64-1.03-5.12-2.9-6.99A9.82 9.82 0 0 0 12.04 2Zm0 17.8h-.01a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.24-8.23 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.23 8.23Zm4.52-6.16c-.25-.13-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.17.25-.64.8-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.47-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.16-.48-.29Z" />
      </svg>
      Abrir WhatsApp agora
    </a>
  );
}
