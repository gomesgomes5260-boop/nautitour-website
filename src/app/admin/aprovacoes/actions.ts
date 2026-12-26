'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isOwnerUser } from '@/lib/admin';

/**
 * Decide uma solicitação de mudança de neto (migration 053).
 *
 * SÓ O OWNER decide — operador nem vê os botões, mas o gate aqui é o que
 * vale. Aprovar aplica o novo neto no vendedor na mesma hora.
 */
export async function decideNetoRequestAction(
  requestId: string,
  decision: 'approve' | 'reject',
  note?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!requestId) return { ok: false, error: 'Solicitação inválida' };
  if (decision !== 'approve' && decision !== 'reject') {
    return { ok: false, error: 'Decisão inválida' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/admin/aprovacoes');
  if (!(await isOwnerUser(user.id))) {
    return { ok: false, error: 'Só o admin pode aprovar ou recusar mudanças de neto.' };
  }

  const admin = createAdminClient();
  const { data: req } = await admin
    .from('seller_neto_requests')
    .select('id, seller_id, status, requested_neto_cents')
    .eq('id', requestId)
    .maybeSingle();
  if (!req) return { ok: false, error: 'Solicitação não encontrada' };
  if (req.status !== 'pending') {
    return { ok: false, error: 'Essa solicitação já foi decidida.' };
  }

  if (decision === 'approve') {
    const { error: updErr } = await admin
      .from('sellers')
      .update({
        neto_value_cents: req.requested_neto_cents,
        updated_at: new Date().toISOString(),
      })
      .eq('id', req.seller_id);
    if (updErr) {
      console.error('[decideNetoRequestAction] seller update error', updErr);
      return { ok: false, error: 'Falha ao aplicar o novo neto no vendedor.' };
    }
  }

  const meta = user.user_metadata as { full_name?: string } | undefined;
  const deciderName = meta?.full_name?.trim() || user.email || 'Admin';
  const { error: reqErr } = await admin
    .from('seller_neto_requests')
    .update({
      status: decision === 'approve' ? 'approved' : 'rejected',
      decided_by: user.id,
      decided_by_name: deciderName,
      decided_at: new Date().toISOString(),
      decision_note: note?.trim() || null,
    })
    .eq('id', req.id)
    .eq('status', 'pending');
  if (reqErr) {
    console.error('[decideNetoRequestAction] request update error', reqErr);
    return { ok: false, error: 'Neto aplicado, mas falhou ao fechar a solicitação — recarregue.' };
  }

  revalidatePath('/admin/aprovacoes');
  revalidatePath('/admin/vendedores');
  revalidatePath(`/admin/vendedores/${req.seller_id}`);
  return { ok: true };
}
