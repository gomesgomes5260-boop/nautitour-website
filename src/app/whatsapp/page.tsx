import type { Metadata } from 'next';
import Logo from '@/components/Logo';
import WaRedirect from './WaRedirect';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Fale com a Nautitour no WhatsApp',
  description:
    'Atendimento da Nautitour — passeios de barco em Armação dos Búzios. Você será direcionado pro nosso WhatsApp.',
  robots: { index: false, follow: false },
};

/**
 * Landing de campanha (Google Ads → WhatsApp), pedido do dono 22/dez: o
 * clique do anúncio cai aqui, a página mostra a marca por ~1s e segue pro
 * WhatsApp da LOJA (7880, fora do rodízio) via /api/wa — que registra o
 * clique em whatsapp_clicks (KPI do admin), com a campanha na origem.
 *
 * Aceita ?c=<campanha> (vira source ads-<campanha>) e ignora com elegância
 * gclid/utm_* do Google. Não é página-ponte vazia: tem marca, texto e botão
 * (o redirect automático é conveniência, não a única saída).
 */
export default function WhatsappLandingPage() {
  return (
    <main className="min-h-screen flex items-center justify-center px-6 text-white bg-[radial-gradient(240px_160px_at_80%_0%,rgba(32,192,152,0.38),transparent_70%),linear-gradient(160deg,#072A2E_0%,#075A5E_55%,#09959C_100%)]">
      <div className="max-w-sm w-full text-center">
        <div className="flex justify-center mb-8">
          <Logo variant="white" />
        </div>
        <h1
          className="font-display font-semibold tracking-tight mb-3"
          style={{ fontSize: 'clamp(1.5rem, 5vw, 2rem)', lineHeight: 1.15 }}
        >
          Passeios de barco em Búzios
        </h1>
        <p className="text-sm text-[#9FD3D6] mb-8">
          Estamos te direcionando pro nosso WhatsApp pra fazer sua reserva…
        </p>
        <WaRedirect />
        <p className="text-[11px] text-[#9FD3D6]/70 mt-10">
          Nautitour — Armação dos Búzios, RJ
        </p>
      </div>
    </main>
  );
}
