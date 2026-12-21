'use client';

import { useState } from 'react';

/**
 * Botões de envio do link de completar nomes (/ticket/[code]/nomes):
 * copiar pro clipboard + abrir conversa no WhatsApp do cliente com a
 * mensagem pronta.
 */
export default function SendNamesLink({
  url,
  customerPhone,
  customerFirstName,
  bookingCode,
}: {
  url: string;
  customerPhone: string | null;
  customerFirstName: string | null;
  bookingCode: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard indisponível (http, permissão) — sem feedback, o link
      // continua visível na tela pra copiar na mão
    }
  }

  let digits = (customerPhone ?? '').replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  const hasPhone = digits.length >= 10;

  const nome = customerFirstName?.trim();
  const msg = `${nome ? `Olá ${nome}!` : 'Olá!'} Falta só completar os nomes dos passageiros da reserva ${bookingCode} da Nautitour 🙂 É rapidinho, direto do celular: ${url} — sem os nomes o embarque não é liberado.`;

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={copy}
        className="rounded-xl border border-amber-300 bg-white text-amber-900 text-xs font-semibold py-2 px-4 hover:bg-amber-100 transition-colors"
      >
        {copied ? 'Copiado!' : 'Copiar link'}
      </button>
      {hasPhone && (
        <a
          href={`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl bg-[#25D366] hover:bg-[#1DA851] text-white text-xs font-semibold py-2 px-4 transition-colors"
        >
          Enviar no WhatsApp
        </a>
      )}
    </div>
  );
}
