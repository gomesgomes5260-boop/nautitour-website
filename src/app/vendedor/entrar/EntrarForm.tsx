'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { loginAction } from '@/app/login/actions';

const inputClass =
  'w-full border border-[#E3E3E0] rounded-xl px-3.5 py-3 text-[#141414] bg-white placeholder:text-[#B0B0AC] focus:outline-none focus:border-[#075A5E] focus:ring-2 focus:ring-[#075A5E]/15 transition-colors';

export default function EntrarForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await loginAction({ email, password, redirectTo: '/vendedor' });
      if (result && !result.ok) setError(result.error);
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[28px] bg-white p-6 sm:p-8 space-y-4 shadow-[0_10px_30px_rgba(20,20,20,0.06)]"
    >
      <label className="block">
        <span className="block text-sm font-medium text-[#55544E] mb-1.5">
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
        <span className="block text-sm font-medium text-[#55544E] mb-1.5">
          Senha
        </span>
        <input
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
        />
      </label>

      {error && (
        <div className="rounded-xl bg-[var(--color-red-50)] border border-[var(--color-red-100)] text-[var(--color-red-900)] p-3 text-sm">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full px-6 py-3.5 bg-[#C00010] hover:bg-[var(--color-red-700)] text-white text-base font-semibold rounded-full disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-[0_8px_20px_rgba(192,0,16,0.25)]"
      >
        {isPending ? 'Entrando…' : 'Entrar no hub'}
      </button>

      <p className="text-center text-sm pt-1">
        <Link
          href="/esqueci-senha"
          className="text-[#075A5E] font-semibold hover:underline"
        >
          Esqueci minha senha
        </Link>
      </p>
    </form>
  );
}
