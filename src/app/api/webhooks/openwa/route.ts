import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

// Webhook do OpenWA (VPS): cada mensagem do WhatsApp da loja — recebida e
// enviada — chegaria aqui e viraria uma linha em `wa_messages` (migration
// 056). ⚠️ INERTE hoje: a imagem v5 da EASY API aceita a flag `--webhook`
// mas não implementa o envio ("webhook registration parity is not yet
// restored" nos logs). O espelho é preenchido por PULL via função SQL
// `wa_sync()` (migration 057), rodada sob demanda pelo canal Claude de
// atendimento. A rota fica pronta caso uma imagem futura volte a entregar
// eventos. Auth: query `k` tem que bater com OPENWA_KEY (a mesma chave
// compartilhada site↔servidor). Best-effort: resposta sempre rápida, falha
// de banco não derruba nada (o espelho é auxiliar, o WhatsApp é a fonte).

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type WaWebhookPayload = {
  event?: string;
  data?: {
    id?: string;
    body?: string;
    type?: string;
    t?: number; // epoch em segundos
    from?: string;
    to?: string;
    fromMe?: boolean;
    chatId?: string | { _serialized?: string };
  };
};

export async function POST(req: NextRequest) {
  const key = process.env.OPENWA_KEY;
  if (!key) return NextResponse.json({ ok: false }, { status: 503 });
  if (req.nextUrl.searchParams.get('k') !== key) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let payload: WaWebhookPayload;
  try {
    payload = (await req.json()) as WaWebhookPayload;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  // Só mensagens (onMessage = recebidas; onAnyMessage inclui enviadas).
  // Dedupe entre os dois eventos pelo unique de wa_message_id.
  if (payload.event !== 'onMessage' && payload.event !== 'onAnyMessage') {
    return NextResponse.json({ ok: true, skipped: 'event' });
  }
  const d = payload.data;
  if (!d?.id || !d.t) return NextResponse.json({ ok: true, skipped: 'shape' });

  const chatId =
    (typeof d.chatId === 'string' ? d.chatId : d.chatId?._serialized) ??
    (d.fromMe ? d.to : d.from) ??
    '';
  // Só conversas 1:1 (clientes). Grupos (@g.us) e status ficam de fora.
  if (!chatId.endsWith('@c.us')) {
    return NextResponse.json({ ok: true, skipped: 'chat' });
  }

  const type = d.type ?? 'chat';
  const body =
    type === 'chat' ? (d.body ?? '').slice(0, 4000) : `[${type}]`;

  try {
    const admin = createAdminClient();
    await admin.from('wa_messages').upsert(
      {
        wa_message_id: d.id,
        chat_id: chatId,
        from_me: !!d.fromMe,
        body,
        message_type: type,
        wa_timestamp: new Date(d.t * 1000).toISOString(),
      },
      { onConflict: 'wa_message_id', ignoreDuplicates: true }
    );
  } catch (err) {
    console.error('[openwa webhook] insert', err);
  }

  return NextResponse.json({ ok: true });
}
