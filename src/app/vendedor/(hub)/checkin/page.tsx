import Link from 'next/link';
import { Users } from 'lucide-react';
import Scanner from '@/app/admin/scan/Scanner';

export const dynamic = 'force-dynamic';

/**
 * Check-in do operador no hub: scanner QR (mesma action do /admin/scan —
 * o 1º embarque registra a comissão do vendedor). Gate isAdminUser no
 * layout do route group (staff).
 */
export default function CheckinPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          Check-in de embarque
        </h1>
        <p className="text-sm text-[#8A8A8A] mt-1">
          Escaneie o QR do ticket ou digite o código. O 1º embarque da reserva
          registra a comissão do vendedor.
        </p>
      </div>

      <Scanner />

      <Link
        href="/vendedor/checkin/passageiros"
        className="flex items-center justify-center gap-2 rounded-xl border border-black/5 bg-white px-4 py-3 text-sm font-semibold text-[#0B3135] hover:border-black/15"
      >
        <Users size={16} aria-hidden />
        Ver planilha de passageiros de hoje
      </Link>
    </div>
  );
}
