'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ScanLine, Users, ClipboardCheck } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/**
 * Tab bar do MODO OPERADOR do hub (mesma pílula flutuante do VendorTabBar):
 * Check-in (scanner) / Passageiros (saídas de hoje) / Aprovações (só owner).
 */

type Tab = {
  href: string;
  label: string;
  Icon: LucideIcon;
  isActive: (pathname: string) => boolean;
};

const TABS: Tab[] = [
  {
    href: '/vendedor/checkin',
    label: 'Check-in',
    Icon: ScanLine,
    isActive: (p) => p === '/vendedor/checkin',
  },
  {
    href: '/vendedor/checkin/passageiros',
    label: 'Passageiros',
    Icon: Users,
    isActive: (p) => p.startsWith('/vendedor/checkin/'),
  },
  {
    href: '/vendedor/aprovacoes',
    label: 'Aprovações',
    Icon: ClipboardCheck,
    isActive: (p) => p.startsWith('/vendedor/aprovacoes'),
  },
];

export default function StaffTabBar({ showApprovals }: { showApprovals: boolean }) {
  const pathname = usePathname() ?? '/vendedor/checkin';
  const tabs = showApprovals ? TABS : TABS.slice(0, 2);

  return (
    <nav
      aria-label="Navegação do operador"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 print:hidden"
    >
      <div className="flex items-center gap-1 rounded-full bg-white p-2 shadow-[0_10px_30px_rgba(20,20,20,0.10)]">
        {tabs.map(({ href, label, Icon, isActive }) => {
          const active = isActive(pathname);
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              className={`flex h-12 items-center justify-center gap-1.5 rounded-2xl px-4 transition-colors ${
                active ? 'bg-[#0B3135]' : 'hover:bg-[#EFEFED]'
              }`}
            >
              <Icon size={19} className={active ? 'text-[#E9E6DF]' : 'text-[#9A9A9A]'} />
              <span
                className={`text-xs font-semibold ${
                  active ? 'text-[#E9E6DF]' : 'text-[#9A9A9A]'
                }`}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
