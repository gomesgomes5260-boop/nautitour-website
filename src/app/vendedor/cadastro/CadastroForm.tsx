'use client';

import { useCallback, useState, useTransition } from 'react';
import TurnstileWidget from '@/components/TurnstileWidget';
import { sellerSelfSignupAction } from './actions';

const inputClass =
  'w-full border border-[var(--color-charcoal-200)] rounded-lg px-3 py-2.5 text-[var(--color-charcoal-900)] placeholder:text-[var(--color-charcoal-400)] focus:outline-none focus:border-[var(--color-red-600)] focus:ring-2 focus:ring-[var(--color-red-100)] transition-colors';

export default function CadastroForm({ token }: { token: string }) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pixKey, setPixKey] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [isPending, startTransition] = useTransition();

  const onToken = useCallback((t: string | null) => setTurnstileToken(t), []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('A senha precisa ter pelo menos 8 caracteres.');
      return;
    }
    startTransition(async () => {
      const result = await sellerSelfSignupAction({
        token,
        fullName,
        phone,
        email,
        password,
        pixKey,
        termsAccepted,
        turnstileToken,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Cookie de sessão já setado pela action — entra direto no painel.
      setDone(true);
      window.location.href = '/vendedor';
    });
  };

  if (done) {
    return (
      <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 p-4 text-sm">
        Cadastro concluído! Entrando no seu painel...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <label className="block">
        <span className="block text-sm font-medium text-[var(--color-charcoal-700)] mb-1.5">
          Nome completo
        </span>
        <input
          type="text"
          required
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className={inputClass}
        />
      </label>

      <label className="block">
        <span className="block text-sm font-medium text-[var(--color-charcoal-700)] mb-1.5">
          WhatsApp (com DDD)
        </span>
        <input
          type="tel"
          required
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className={inputClass}
          placeholder="(22) 99999-9999"
        />
      </label>

      <label className="block">
        <span className="block text-sm font-medium text-[var(--color-charcoal-700)] mb-1.5">
          E-mail
        </span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass}
        />
      </label>

      <label className="block">
        <span className="block text-sm font-medium text-[var(--color-charcoal-700)] mb-1.5">
          Senha{' '}
          <span className="text-[var(--color-charcoal-400)] font-normal">
            (mín. 8 caracteres)
          </span>
        </span>
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
        />
      </label>

      <label className="block">
        <span className="block text-sm font-medium text-[var(--color-charcoal-700)] mb-1.5">
          Chave PIX{' '}
          <span className="text-[var(--color-charcoal-400)] font-normal">
            (opcional — pra receber sua comissão)
          </span>
        </span>
        <input
          type="text"
          value={pixKey}
          onChange={(e) => setPixKey(e.target.value)}
          className={inputClass}
          placeholder="CPF, celular, e-mail ou chave aleatória"
        />
      </label>

      <label className="flex items-start gap-2.5 text-sm text-[var(--color-charcoal-700)]">
        <input
          type="checkbox"
          required
          checked={termsAccepted}
          onChange={(e) => setTermsAccepted(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          Li e aceito o{' '}
          <a
            href="/vendedor/termos"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--color-red-600)] underline"
          >
            Termo do Vendedor Parceiro
          </a>{' '}
          — trabalho como autônomo, sem vínculo empregatício, e os impostos
          sobre a minha comissão são responsabilidade minha.
        </span>
      </label>

      <TurnstileWidget onToken={onToken} action="seller-signup" />

      {error && (
        <div className="rounded-xl bg-[var(--color-red-50)] border border-[var(--color-red-100)] text-[var(--color-red-900)] p-3 text-sm">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full px-6 py-3 bg-[var(--color-red-600)] hover:bg-[var(--color-red-700)] text-white text-base font-semibold rounded-full disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-[var(--shadow-2)]"
      >
        {isPending ? 'Cadastrando...' : 'Criar meu cadastro'}
      </button>
    </form>
  );
}
