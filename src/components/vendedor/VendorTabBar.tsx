'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, BarChart3, Plus, Wallet, User, ScanLine } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/**
 * Tab bar fixa do hub do vendedor (mobile-first): pílula branca flutuante com
 * Início / Vendas / botão central de nova venda / Comissões / Perfil.
 */

type Tab = {
  href: string;
  label: string;
  Icon: LucideIcon;
  /** prefixo que marca a aba como ativa (default: igual ao href exato) */
  isActive: (pathname: string) => boolean;
};

const TABS: Tab[] = [
  {
    href: '/vendedor',
    label: 'Início',
    Icon: Home,
    isActive: (p) => p === '/vendedor',
  },
  {
    href: '/vendedor/reservas',
    label: 'Vendas',
    Icon: BarChart3,
    isActive: (p) => p.startsWith('/vendedor/reservas') && !p.startsWith('/vendedor/reservas/nova'),
  },
  {
    href: '/vendedor/comissoes',
    label: 'Comissões',
    Icon: Wallet,
    isActive: (p) => p.startsWith('/vendedor/comissoes'),
  },
  {
    href: '/vendedor/perfil',
    label: 'Perfil',
    Icon: User,
    isActive: (p) => p.startsWith('/vendedor/perfil'),
  },
];

export default function VendorTabBar({ sailorOnly = false }: { sailorOnly?: boolean }) {
  const pathname = usePathname() ?? '/vendedor';

  const renderTab = ({ href, label, Icon, isActive }: Tab) => {
    const active = isActive(pathname);
    return (
      <Link
        key={href}
        href={href}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        className={`flex w-12 h-12 items-center justify-center rounded-2xl transition-colors ${
          active ? 'bg-[#0B3135]' : 'hover:bg-[#EFEFED]'
        }`}
      >
        <Icon size={21} className={active ? 'text-[#E9E6DF]' : 'text-[#9A9A9A]'} />
      </Link>
    );
  };

  return (
    <nav
      aria-label="Navegação do vendedor"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50"
    >
      <div className="flex items-center gap-1 rounded-full bg-white p-2 shadow-[0_10px_30px_rgba(20,20,20,0.10)]">
        {sailorOnly ? (
          // Marinheiro (28/dez): hub só-scanner — uma aba única de check-in.
          renderTab({
            href: '/vendedor/checkin',
            label: 'Check-in',
            Icon: ScanLine,
            isActive: (p) => p.startsWith('/vendedor/checkin'),
          })
        ) : (
          <>
        {renderTab(TABS[0])}
        {renderTab(TABS[1])}
        <Link
          href="/vendedor/reservas/nova"
          aria-label="Nova venda"
          className="flex w-12 h-12 items-center justify-center rounded-2xl bg-[#C00010] hover:bg-[#A0000D] transition-colors shadow-[0_6px_16px_rgba(192,0,16,0.35)]"
        >
          <Plus size={24} className="text-white" />
        </Link>
        {renderTab(TABS[2])}
        {renderTab(TABS[3])}
          </>
        )}
      </div>
    </nav>
  );
}
