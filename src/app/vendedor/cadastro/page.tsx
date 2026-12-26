import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { validateInviteToken, getDefaultNetoCents } from '@/lib/seller-invites';
import Logo from '@/components/Logo';
import CadastroForm from './CadastroForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cadastro de vendedor — Nautitour',
  robots: { index: false, follow: false },
};

const BRL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

/**
 * Página PÚBLICA de cadastro de vendedor terceirizado, acessada pelo link
 * de convite multiuso que o operador envia (/vendedor/cadastro?t=<uuid>).
 * Fica fora do route group (hub) de propósito — sem gate de login.
 */
export default async function CadastroVendedorPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const { t } = await searchParams;
  const check = await validateInviteToken(t ?? '');

  // Cadastro é SÓ por convite e não pode parecer uma página do site: sem
  // token, token malformado ou que nunca existiu → 404, como se a rota não
  // existisse. A mensagem amigável fica só pra quem recebeu um link real
  // que expirou ou foi revogado.
  if (!check.ok && check.reason === 'invalid') notFound();

  if (!check.ok) {
    return (
      <Shell>
        <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6 sm:p-8 text-center shadow-[var(--shadow-1)]">
          <h1 className="font-display text-xl font-semibold text-[var(--color-charcoal-900)] mb-3">
            Link inativo
          </h1>
          <p className="text-sm text-[var(--color-charcoal-600)]">
            Este link de cadastro não está mais ativo. Peça um novo link ao
            operador da Nautitour.
          </p>
        </div>
      </Shell>
    );
  }

  const netoCents = await getDefaultNetoCents();

  return (
    <Shell>
      <div className="text-center mb-8">
        <span className="block text-[10px] sm:text-xs font-bold tracking-[0.2em] uppercase text-[var(--color-red-600)] mb-3">
          Equipe de vendas
        </span>
        <h1
          className="font-display text-[var(--color-charcoal-900)] font-semibold tracking-tight mb-3"
          style={{
            fontSize: 'clamp(1.75rem, 5vw, 2.5rem)',
            lineHeight: '1.1',
            letterSpacing: '-0.02em',
          }}
        >
          Cadastro de vendedor
        </h1>
        <p className="text-sm text-[var(--color-charcoal-500)]">
          Crie sua conta e comece a vender os passeios da Nautitour.
        </p>
      </div>

      <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white p-6 sm:p-8 shadow-[var(--shadow-1)]">
        <div className="rounded-xl bg-[var(--color-charcoal-50)] border border-[var(--color-charcoal-100)] p-3.5 text-sm text-[var(--color-charcoal-700)] mb-5">
          Você entra com o neto tabelado da loja:{' '}
          <strong>{BRL.format(netoCents / 100)} por inteira</strong> (meia =
          metade). Sua comissão = valor da venda − neto.
        </div>
        <CadastroForm token={t!} />
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[var(--color-charcoal-50)] px-4 py-10 sm:py-14">
      <div className="max-w-md mx-auto">
        <div className="flex justify-center mb-8">
          <Logo size="md" href="/" priority />
        </div>
        {children}
      </div>
    </main>
  );
}
