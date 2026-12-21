'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUser } from '@/lib/admin';
import { REF_CODE_RE, normalizeRefCode } from '@/lib/seller-ref';
import { rotateInvite } from '@/lib/seller-invites';
import type { Database } from '@/lib/supabase/database.types';

type SellerUpdate = Database['public']['Tables']['sellers']['Update'];

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/admin/vendedores');
  if (!(await isAdminUser(user.id))) {
    throw new Error('Sem permissão');
  }
  return user;
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Revoga o convite de cadastro atual e gera um novo imediatamente. */
export async function rotateInviteAction(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const user = await requireAdmin();
  try {
    await rotateInvite(user.id);
  } catch (e) {
    console.error('[rotateInviteAction]', e);
    return { ok: false, error: 'Falha ao gerar o novo link — tente de novo.' };
  }
  revalidatePath('/admin/vendedores');
  return { ok: true };
}

async function assertActiveAgency(agencyId: string): Promise<string | null> {
  const c = createAdminClient();
  const { data } = await c
    .from('sellers')
    .select('id, role, active')
    .eq('id', agencyId)
    .maybeSingle();
  if (!data || data.role !== 'agency' || !data.active) {
    return 'Agência inválida ou inativa';
  }
  return null;
}

export async function createSellerAction(input: {
  email: string;
  password: string;
  fullName: string;
  phone: string | null;
  role: 'agency' | 'seller';
  agencyId: string | null;
  netoValueCents: number;
  pixKey: string | null;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  if (!EMAIL_RE.test(email)) return { ok: false, error: 'E-mail inválido' };
  if (input.password.length < 8) {
    return { ok: false, error: 'Senha precisa de pelo menos 8 caracteres' };
  }
  if (fullName.length < 3) return { ok: false, error: 'Nome muito curto' };
  if (input.role !== 'agency' && input.role !== 'seller') {
    return { ok: false, error: 'Tipo inválido' };
  }
  if (!Number.isInteger(input.netoValueCents) || input.netoValueCents < 0) {
    return { ok: false, error: 'Valor neto inválido' };
  }
  const agencyId = input.role === 'agency' ? null : input.agencyId || null;
  if (agencyId) {
    const agencyErr = await assertActiveAgency(agencyId);
    if (agencyErr) return { ok: false, error: agencyErr };
  }

  await requireAdmin();
  const c = createAdminClient();

  // Cria a conta de auth com senha temporária definida pelo admin.
  // O vendedor troca depois via /esqueci-senha se quiser.
  const { data: created, error: authErr } = await c.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (authErr || !created?.user) {
    console.error('[createSellerAction] auth error', authErr);
    const msg = authErr?.message?.includes('already')
      ? 'Este e-mail já tem conta no site. Vincular conta existente a vendedor ainda não é suportado — use outro e-mail.'
      : (authErr?.message ?? 'Falha ao criar usuário');
    return { ok: false, error: msg };
  }

  const { data: seller, error: insErr } = await c
    .from('sellers')
    .insert({
      user_id: created.user.id,
      role: input.role,
      agency_id: agencyId,
      full_name: fullName,
      phone: input.phone?.trim() || null,
      neto_value_cents: input.netoValueCents,
      pix_key: input.pixKey?.trim() || null,
    })
    .select('id')
    .single();
  if (insErr || !seller) {
    console.error('[createSellerAction] insert error', insErr);
    // Sem seller, a conta de auth criada agora ficaria órfã — desfaz.
    await c.auth.admin.deleteUser(created.user.id).catch((e) => {
      console.error('[createSellerAction] rollback deleteUser failed', e);
    });
    return { ok: false, error: insErr?.message ?? 'Falha ao criar vendedor' };
  }

  revalidatePath('/admin/vendedores');
  return { ok: true, id: seller.id };
}

/**
 * Vincula um OPERADOR já existente (tabela admins) como vendedor da equipe:
 * mesma conta de login passa a existir também em `sellers`, com neto e chave
 * PIX próprios. Ele vende pelo /vendedor, continua fazendo check-in no
 * /admin/scan e a comissão dele entra em /admin/comissoes igual à dos
 * terceirizados. Os gates são independentes (admins ⟂ sellers), então nada
 * de privilégio muda — só soma os dois papéis na mesma conta.
 */
export async function linkOperatorAsSellerAction(input: {
  userId: string;
  fullName: string;
  phone: string | null;
  netoValueCents: number;
  pixKey: string | null;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const fullName = input.fullName.trim();
  if (!input.userId) return { ok: false, error: 'Selecione o operador' };
  if (fullName.length < 3) return { ok: false, error: 'Nome muito curto' };
  if (!Number.isInteger(input.netoValueCents) || input.netoValueCents < 0) {
    return { ok: false, error: 'Valor neto inválido' };
  }

  await requireAdmin();
  const c = createAdminClient();

  // Só conta que está em `admins` pode ser vinculada por aqui — evita
  // transformar conta de cliente em vendedor sem querer.
  const { data: adminRow } = await c
    .from('admins')
    .select('user_id')
    .eq('user_id', input.userId)
    .maybeSingle();
  if (!adminRow) return { ok: false, error: 'Essa conta não é de um operador' };

  const { data: existing } = await c
    .from('sellers')
    .select('id, active')
    .eq('user_id', input.userId)
    .maybeSingle();
  if (existing) {
    return {
      ok: false,
      error: existing.active
        ? 'Esse operador já é vendedor'
        : 'Esse operador já tem cadastro de vendedor (inativo) — reative no detalhe dele',
    };
  }

  const { data: seller, error: insErr } = await c
    .from('sellers')
    .insert({
      user_id: input.userId,
      role: 'seller',
      agency_id: null,
      full_name: fullName,
      phone: input.phone?.trim() || null,
      neto_value_cents: input.netoValueCents,
      pix_key: input.pixKey?.trim() || null,
    })
    .select('id')
    .single();
  if (insErr || !seller) {
    console.error('[linkOperatorAsSellerAction] insert error', insErr);
    return { ok: false, error: insErr?.message ?? 'Falha ao vincular operador' };
  }

  revalidatePath('/admin/vendedores');
  return { ok: true, id: seller.id };
}

export async function updateSellerAction(input: {
  id: string;
  fullName?: string;
  phone?: string | null;
  agencyId?: string | null;
  netoValueCents?: number;
  pixKey?: string | null;
  refCode?: string;
  active?: boolean;
  /** Pode receber na mão acima da comissão e ficar devendo a diferença. */
  canOwe?: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!input.id) return { ok: false, error: 'Vendedor inválido' };

  await requireAdmin();
  const c = createAdminClient();

  const { data: current } = await c
    .from('sellers')
    .select('id, role')
    .eq('id', input.id)
    .maybeSingle();
  if (!current) return { ok: false, error: 'Vendedor não encontrado' };

  const patch: SellerUpdate = { updated_at: new Date().toISOString() };

  if (input.fullName !== undefined) {
    const name = input.fullName.trim();
    if (name.length < 3) return { ok: false, error: 'Nome muito curto' };
    patch.full_name = name;
  }
  if (input.phone !== undefined) patch.phone = input.phone?.trim() || null;
  if (input.pixKey !== undefined) patch.pix_key = input.pixKey?.trim() || null;
  if (input.active !== undefined) patch.active = input.active;
  if (input.canOwe !== undefined) patch.can_owe = input.canOwe;
  if (input.refCode !== undefined) {
    const code = normalizeRefCode(input.refCode);
    if (!REF_CODE_RE.test(code)) {
      return {
        ok: false,
        error: 'Código inválido — use 2 a 20 letras/números (hífen permitido).',
      };
    }
    patch.ref_code = code;
  }
  if (input.netoValueCents !== undefined) {
    if (!Number.isInteger(input.netoValueCents) || input.netoValueCents < 0) {
      return { ok: false, error: 'Valor neto inválido' };
    }
    patch.neto_value_cents = input.netoValueCents;
  }
  if (input.agencyId !== undefined) {
    if (current.role === 'agency' && input.agencyId) {
      return { ok: false, error: 'Agência não pode pertencer a outra agência' };
    }
    if (input.agencyId) {
      if (input.agencyId === input.id) {
        return { ok: false, error: 'Vendedor não pode ser a própria agência' };
      }
      const agencyErr = await assertActiveAgency(input.agencyId);
      if (agencyErr) return { ok: false, error: agencyErr };
    }
    patch.agency_id = input.agencyId || null;
  }

  const { error } = await c.from('sellers').update(patch).eq('id', input.id);
  if (error) {
    console.error('[updateSellerAction]', error);
    // UNIQUE em sellers.ref_code: código já pertence a outro vendedor.
    if (error.code === '23505') {
      return { ok: false, error: 'Código indisponível — já está em uso por outro vendedor.' };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath('/admin/vendedores');
  revalidatePath(`/admin/vendedores/${input.id}`);
  return { ok: true };
}

export async function exportSellerReportXlsxAction(filters: {
  sellerId: string;
  from?: string;
  to?: string;
}): Promise<
  { ok: true; base64: string; filename: string } | { ok: false; error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/admin/vendedores');
  if (!(await isAdminUser(user.id))) return { ok: false, error: 'Sem permissão' };

  const { parseDateRange } = await import('@/lib/date-range');
  const range = parseDateRange(filters.from, filters.to);

  const admin = createAdminClient();
  const { data: seller } = await admin
    .from('sellers')
    .select('full_name')
    .eq('id', filters.sellerId)
    .maybeSingle();
  if (!seller) return { ok: false, error: 'Vendedor não encontrado' };

  const { getSellerReport } = await import('./[id]/report-data');
  const report = await getSellerReport(filters.sellerId, range);

  const DT = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const { buildXlsxBase64 } = await import('@/lib/xlsx');
  const base64 = await buildXlsxBase64([
    {
      name: 'Resumo',
      columns: [{ header: 'Métrica', width: 30 }, { header: 'Valor', width: 22 }],
      rows: [
        ['Vendedor', seller.full_name],
        ['Período', `${range.from} a ${range.to}`],
        ['Reservas (não canceladas)', report.totals.bookings],
        ['Passageiros', report.totals.pax],
        ['Valor das reservas (R$)', report.totals.totalCents / 100],
        ['Sinal recebido (R$)', report.totals.paidCents / 100],
        ['Comissão paga (R$)', report.totals.commissionSentCents / 100],
        ['Comissão a receber (R$)', report.totals.commissionPendingCents / 100],
      ],
    },
    {
      name: 'Vendas',
      columns: [
        { header: 'Reserva', width: 14 },
        { header: 'Criada em', width: 18 },
        { header: 'Saída', width: 18 },
        { header: 'Tour', width: 26 },
        { header: 'Cliente', width: 26 },
        { header: 'Pax', width: 8 },
        { header: 'Total (R$)', width: 14, money: true },
        { header: 'Sinal (R$)', width: 14, money: true },
        { header: 'Status', width: 14 },
        { header: 'Comissão (R$)', width: 14, money: true },
        { header: 'Comissão status', width: 16 },
      ],
      rows: report.rows.map((r) => [
        r.bookingCode,
        DT.format(new Date(r.createdAt)),
        r.departureAt ? DT.format(new Date(r.departureAt)) : '',
        r.tourName,
        r.customerName,
        r.pax,
        r.totalCents / 100,
        r.paidCents / 100,
        r.status,
        r.payoutCents != null ? r.payoutCents / 100 : null,
        r.payoutStatus === 'sent'
          ? 'paga'
          : r.payoutStatus === 'pending' || r.payoutStatus === 'failed'
            ? 'a receber'
            : '',
      ]),
    },
  ]);

  return {
    ok: true,
    base64,
    filename: `vendedor-${seller.full_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${range.from}-a-${range.to}.xlsx`,
  };
}
