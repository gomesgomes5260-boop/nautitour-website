'use client';

/**
 * Toggle estilo iPhone (preferência do dono, 28/dez): em telas
 * administrativas de usuário, permissões usam switch, não checkbox.
 * Checkbox comum continua ok em formulários de sim/não (ex.: "só
 * quantidades" na Nova Reserva).
 */
export default function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="min-w-0 text-sm text-[var(--color-charcoal-900)]">
        <span className="font-semibold">{label}</span>
        {description && (
          <span className="block text-[11px] text-[var(--color-charcoal-400)] mt-0.5 leading-relaxed">
            {description}
          </span>
        )}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-[28px] w-[48px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50 ${
          checked ? 'bg-[#34C759]' : 'bg-black/15'
        }`}
      >
        <span
          className={`absolute top-[2px] left-[2px] h-[24px] w-[24px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.2)] transition-transform duration-200 ${
            checked ? 'translate-x-[20px]' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
