'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUser, isOwnerUser } from '@/lib/admin';
import type { Database } from '@/lib/supabase/database.types';

type CouponTipo = Database['public']['Enums']['coupon_tipo'];

const TIPOS: CouponTipo[] = [
  'percent_total',
  'valor_total',
  'valor_por_pessoa',
  'preco_por_pessoa',
  'nth_pessoa',
];
const CODE_RE = /^[A-Z0-9][A-Z0-9-]{2,29}$/;

// Criação/edição de cupom é decisão de preço — gate de OWNER (decisão 29/out:
// "só owner ou Claude no planejamento de e-mail marketing"). Operador só lê.
async function requireOwnerId(): Promise<string> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/admin/cupons');
  if (!(await isAdminUser(user.id))) throw new Error('Sem permissão');
  if (!(await isOwnerUser(user.id))) throw new Error('Só o owner mexe em cupons');
  return user.id;
}

export type CouponInput = {
  code: string;
  descricao: string;
  tipo: string;
  /** Percentual (percent_total ou nth_pessoa com %). */
  percent: number | null;
  /** Valor em centavos (valor_total, valor_por_pessoa, preco_por_pessoa ou nth_pessoa com R$). */
  valorCents: number | null;
  nth: number | null;
  nthRepete: boolean;
  minPax: number;
  minInteiras: number;
  /** datetime-local (BRT) ou '' — Búzios é UTC-3 fixo. */
  validoDe: string;
  validoAte: string;
  maxUsos: number | null;
};

function parseCoupon(input: CouponInput):
  | { error: string; row?: undefined }
  | {
      error?: undefined;
      row: Database['public']['Tables']['discount_coupons']['Insert'];
    } {
  const code = input.code.trim().toUpperCase();
  if (!CODE_RE.test(code)) {
    return { error: 'Código inválido — 3 a 30 letras/números (hífen permitido).' };
  }
  const tipo = input.tipo as CouponTipo;
  if (!TIPOS.includes(tipo)) return { error: 'Tipo inválido.' };

  const percent =
    input.percent != null && Number.isFinite(input.percent) ? input.percent : null;
  const valorCents =
    input.valorCents != null && Number.isInteger(input.valorCents) ? input.valorCents : null;

  if (tipo === 'percent_total') {
    if (!percent || percent <= 0 || percent > 100) {
      return { error: 'Informe o percentual (1 a 100).' };
    }
  } else if (tipo === 'nth_pessoa') {
    if (!input.nth || input.nth < 2) {
      return { error: 'Informe a partir de qual inteira o benefício vale (mínimo 2).' };
    }
    const temPct = !!percent && percent > 0;
    const temValor = !!valorCents && valorCents > 0;
    if (temPct === temValor) {
      return { error: 'Na regra progressiva, preencha OU o percentual OU o valor em R$.' };
    }
    if (temPct && (percent! <= 0 || percent! > 100)) {
      return { error: 'Percentual precisa estar entre 1 e 100.' };
    }
  } else {
    if (!valorCents || valorCents <= 0) {
      return { error: 'Informe o valor em R$.' };
    }
  }

  if (!Number.isInteger(input.minPax) || input.minPax < 1) {
    return { error: 'Mínimo de passageiros precisa ser 1 ou mais.' };
  }
  if (!Number.isInteger(input.minInteiras) || input.minInteiras < 0) {
    return { error: 'Mínimo de inteiras inválido.' };
  }
  if (input.maxUsos != null && (!Number.isInteger(input.maxUsos) || input.maxUsos < 1)) {
    return { error: 'Limite de usos inválido (deixe vazio pra ilimitado).' };
  }

  // datetime-local sem fuso → Búzios é UTC-3 fixo (regra do CLAUDE.md)
  const validoDe = input.validoDe ? new Date(`${input.validoDe}:00-03:00`).toISOString() : null;
  const validoAte = input.validoAte ? new Date(`${input.validoAte}:00-03:00`).toISOString() : null;
  if (validoDe && validoAte && validoDe >= validoAte) {
    return { error: 'A validade termina antes de começar.' };
  }

  const usaPercent = tipo === 'percent_total' || (tipo === 'nth_pessoa' && percent != null && percent > 0);
  return {
    row: {
      code,
      descricao: input.descricao.trim() || null,
      tipo,
      percent: usaPercent ? percent : null,
      valor_cents: usaPercent ? null : valorCents,
      nth: tipo === 'nth_pessoa' ? input.nth : null,
      nth_repete: input.nthRepete,
      min_pax: input.minPax,
      min_inteiras: input.minInteiras,
      valido_de: validoDe,
      valido_ate: validoAte,
      max_usos: input.maxUsos,
    },
  };
}

export async function createCouponAction(
  input: CouponInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await requireOwnerId();
  const parsed = parseCoupon(input);
  if (parsed.error !== undefined) return { ok: false, error: parsed.error };

  const admin = createAdminClient();
  const { error } = await admin
    .from('discount_coupons')
    .insert({ ...parsed.row, created_by: userId });
  if (error) {
    console.error('[createCouponAction]', error);
    return {
      ok: false,
      error: error.code === '23505' ? 'Já existe um cupom com esse código.' : error.message,
    };
  }
  revalidatePath('/admin/cupons');
  return { ok: true };
}

export async function setCouponAtivoAction(
  id: string,
  ativo: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireOwnerId();
  const admin = createAdminClient();
  const { error } = await admin
    .from('discount_coupons')
    .update({ ativo })
    .eq('id', id);
  if (error) {
    console.error('[setCouponAtivoAction]', error);
    return { ok: false, error: error.message };
  }
  revalidatePath('/admin/cupons');
  return { ok: true };
}

/** Apaga só cupom nunca usado — com uso, desative (histórico fica). */
export async function deleteCouponAction(
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireOwnerId();
  const admin = createAdminClient();
  const { data: coupon } = await admin
    .from('discount_coupons')
    .select('id, usos')
    .eq('id', id)
    .maybeSingle();
  if (!coupon) return { ok: false, error: 'Cupom não encontrado' };
  if (coupon.usos > 0) {
    return { ok: false, error: 'Cupom já foi usado — desative em vez de apagar.' };
  }
  const { error } = await admin.from('discount_coupons').delete().eq('id', id);
  if (error) {
    console.error('[deleteCouponAction]', error);
    return { ok: false, error: error.message };
  }
  revalidatePath('/admin/cupons');
  return { ok: true };
}
