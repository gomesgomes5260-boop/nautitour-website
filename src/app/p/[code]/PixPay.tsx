'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Check, Clock } from 'lucide-react';
import { gerarPixAction } from './actions';

type Pix = { qrCode: string; qrCodeUrl?: string };

const HOUR_FMT = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
});

export default function PixPay({
  bookingCode,
  holdExpiresAt,
}: {
  bookingCode: string;
  holdExpiresAt: string;
}) {
  const router = useRouter();
  const [pix, setPix] = useState<Pix | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();
  const requested = useRef(false);

  // Gera o PIX automaticamente ao abrir a página (idempotente no servidor:
  // reabrir o link devolve o MESMO QR, válido até o fim do hold).
  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    startTransition(async () => {
      const res = await gerarPixAction(bookingCode);
      if (res.ok) setPix({ qrCode: res.qrCode, qrCodeUrl: res.qrCodeUrl });
      else setError(res.error);
    });
  }, [bookingCode]);

  // Com o PIX na tela, consulta o status a cada 5s — quando o webhook
  // confirmar o pagamento, a página do server re-renderiza no estado
  // "reserva completa".
  useEffect(() => {
    if (!pix) return;
    const interval = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(interval);
  }, [pix, router]);

  const handleCopy = async () => {
    if (!pix?.qrCode) return;
    try {
      await navigator.clipboard.writeText(pix.qrCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard indisponível — o cliente ainda pode selecionar o texto
    }
  };

  if (error) {
    return (
      <div className="space-y-3">
        <div className="rounded-xl bg-[var(--color-red-50)] border border-[var(--color-red-100)] text-[var(--color-red-900)] p-4 text-sm">
          {error}
        </div>
        <button
          onClick={() => {
            setError(null);
            requested.current = false;
            startTransition(async () => {
              requested.current = true;
              const res = await gerarPixAction(bookingCode);
              if (res.ok) setPix({ qrCode: res.qrCode, qrCodeUrl: res.qrCodeUrl });
              else setError(res.error);
            });
          }}
          className="w-full px-6 py-3.5 bg-[var(--color-red-600)] hover:bg-[var(--color-red-700)] text-white text-sm font-semibold rounded-full transition-colors"
        >
          Tentar de novo
        </button>
      </div>
    );
  }

  if (!pix) {
    return (
      <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-8 text-center text-sm text-[var(--color-charcoal-500)]">
        {isPending ? 'Gerando seu PIX…' : 'Carregando…'}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {pix.qrCodeUrl && (
        <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6 flex justify-center">
          {/* qr_code_url é uma imagem hospedada pela Pagar.me */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pix.qrCodeUrl} alt="QR Code PIX" width={240} height={240} />
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-[var(--color-charcoal-700)] mb-1.5">
          Ou copie o código PIX (copia e cola)
        </label>
        <div className="flex gap-2">
          <input
            readOnly
            value={pix.qrCode}
            className="flex-1 border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2.5 font-mono text-xs text-[var(--color-charcoal-700)] bg-white"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-[var(--color-red-600)] text-[var(--color-red-600)] hover:bg-[var(--color-red-50)] transition-colors"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copiado!' : 'Copiar'}
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-4 flex items-start gap-3">
        <span className="flex items-center justify-center w-9 h-9 rounded-full bg-[var(--color-red-50)] text-[var(--color-red-600)] shrink-0">
          <Clock size={16} />
        </span>
        <p className="text-sm text-[var(--color-charcoal-700)] leading-relaxed">
          Sua vaga está guardada até{' '}
          <strong>{HOUR_FMT.format(new Date(holdExpiresAt))}</strong> (horário
          de Búzios). Assim que o pagamento cair, esta página confirma sozinha
          — você não precisa fazer mais nada.
        </p>
      </div>
    </div>
  );
}
