import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUser, isOwnerUser } from '@/lib/admin';
import NewCouponForm from './NewCouponForm';
import CouponRowActions from './CouponRowActions';

export const dynamic = 'force-dynamic';

const PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const DATE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

type Coupon = {
  id: string;
  code: string;
  descricao: string | null;
  tipo: string;
  percent: number | null;
  valor_cents: number | null;
  nth: number | null;
  nth_repete: boolean;
  min_pax: number;
  min_inteiras: number;
  valido_de: string | null;
  valido_ate: string | null;
  max_usos: number | null;
  usos: number;
  ativo: boolean;
  created_at: string;
};

/** Resumo humano da matemática do cupom (uma linha na tabela). */
function resumo(c: Coupon): string {
  switch (c.tipo) {
    case 'percent_total':
      return `${Number(c.percent)}% sobre o total`;
    case 'valor_total':
      return `${PRICE.format((c.valor_cents ?? 0) / 100)} off no total`;
    case 'valor_por_pessoa':
      return `${PRICE.format((c.valor_cents ?? 0) / 100)} off por inteira (meia leva metade)`;
    case 'preco_por_pessoa':
      return `inteira sai por ${PRICE.format((c.valor_cents ?? 0) / 100)} (meia = metade)`;
    case 'nth_pessoa': {
      const beneficio = c.percent != null
        ? `${Number(c.percent)}% off`
        : `${PRICE.format((c.valor_cents ?? 0) / 100)} off`;
      return `a ${c.nth}ª inteira ganha ${beneficio}${c.nth_repete ? ' (repete em grupos)' : ' (1 vez)'}`;
    }
    default:
      return c.tipo;
  }
}

function validade(c: Coupon): string {
  if (!c.valido_de && !c.valido_ate) return 'Sempre';
  const de = c.valido_de ? DATE.format(new Date(c.valido_de)) : '…';
  const ate = c.valido_ate ? DATE.format(new Date(c.valido_ate)) : '…';
  return `${de} → ${ate}`;
}

export default async function AdminCuponsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/admin/cupons');
  if (!(await isAdminUser(user.id))) redirect('/');
  const isOwner = await isOwnerUser(user.id);

  const admin = createAdminClient();
  const { data } = await admin
    .from('discount_coupons')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  const cupons = (data ?? []) as Coupon[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--color-charcoal-900)]">Cupons de desconto</h1>
        <p className="text-sm text-[var(--color-charcoal-500)] mt-1">
          O cliente digita o cupom no checkout e o site aplica a matemática no
          preço de tabela — tudo calculado no servidor. Cupom de reserva que
          expira sem pagar devolve o uso sozinho.
          {!isOwner && ' Criação e edição são do owner — aqui você consulta.'}
        </p>
      </div>

      {isOwner && <NewCouponForm />}

      <div className="rounded-2xl border border-[var(--color-charcoal-100)] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[var(--color-charcoal-50)] text-left text-[10px] uppercase tracking-[0.12em] text-[var(--color-charcoal-500)]">
              <tr>
                <th className="px-4 py-3 font-bold">Código</th>
                <th className="px-4 py-3 font-bold">Regra</th>
                <th className="px-4 py-3 font-bold">Condições</th>
                <th className="px-4 py-3 font-bold">Validade</th>
                <th className="px-4 py-3 font-bold">Usos</th>
                <th className="px-4 py-3 font-bold">Status</th>
                {isOwner && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody>
              {cupons.length === 0 && (
                <tr>
                  <td
                    colSpan={isOwner ? 7 : 6}
                    className="px-4 py-10 text-center text-[var(--color-charcoal-500)]"
                  >
                    Nenhum cupom ainda{isOwner ? ' — crie o primeiro em "Novo cupom".' : '.'}
                  </td>
                </tr>
              )}
              {cupons.map((c) => (
                <tr key={c.id} className="border-t border-[var(--color-charcoal-100)]">
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs font-bold text-[var(--color-charcoal-900)]">
                      {c.code}
                    </span>
                    {c.descricao && (
                      <span className="block text-xs text-[var(--color-charcoal-500)]">
                        {c.descricao}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[var(--color-charcoal-700)]">{resumo(c)}</td>
                  <td className="px-4 py-3 text-xs text-[var(--color-charcoal-500)]">
                    {c.min_pax > 1 && <span className="block">mín. {c.min_pax} passageiros</span>}
                    {c.min_inteiras > 0 && <span className="block">mín. {c.min_inteiras} inteiras</span>}
                    {c.min_pax <= 1 && c.min_inteiras === 0 && '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--color-charcoal-500)]">
                    {validade(c)}
                  </td>
                  <td className="px-4 py-3 text-[var(--color-charcoal-700)]">
                    {c.usos}
                    {c.max_usos != null ? ` / ${c.max_usos}` : ''}
                  </td>
                  <td className="px-4 py-3">
                    {c.ativo ? (
                      <span className="inline-block rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 px-2.5 py-0.5 text-xs font-semibold">
                        Ativo
                      </span>
                    ) : (
                      <span className="inline-block rounded-full bg-[var(--color-charcoal-50)] border border-[var(--color-charcoal-200)] text-[var(--color-charcoal-500)] px-2.5 py-0.5 text-xs font-semibold">
                        Inativo
                      </span>
                    )}
                  </td>
                  {isOwner && (
                    <td className="px-4 py-3 text-right">
                      <CouponRowActions id={c.id} code={c.code} ativo={c.ativo} usos={c.usos} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
