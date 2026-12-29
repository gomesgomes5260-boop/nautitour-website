// Envio de WhatsApp via OpenWA (EASY API self-hosted — VPS Hostinger).
//
// Envs: OPENWA_URL (ex.: https://srv1973208.hstgr.cloud) + OPENWA_KEY.
// Sem as envs, tudo vira no-op silencioso (padrão do projeto: dev local
// funciona sem). Nenhuma função daqui lança: erro é logado e o fluxo
// principal (reserva, cron) segue — mesmo contrato dos e-mails.

const SEND_TIMEOUT_MS = 10_000;

function getConfig(): { url: string; key: string } | null {
  const url = process.env.OPENWA_URL?.replace(/\/$/, '');
  const key = process.env.OPENWA_KEY;
  if (!url || !key) return null;
  return { url, key };
}

/** True quando o envio por WhatsApp está configurado neste ambiente. */
export function isWhatsAppConfigured(): boolean {
  return getConfig() !== null;
}

/**
 * Normaliza um telefone BR digitado livre pro chatId do WhatsApp
 * (`55DDDNÚMERO@c.us`). Aceita com/sem +55, com máscara, etc.
 * Retorna null se não der pra montar um número plausível.
 */
export function waChatId(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  let digits = rawPhone.replace(/\D/g, '');
  if (!digits) return null;
  // 0 de operadora/discagem à esquerda (ex.: 022 99999-9999).
  digits = digits.replace(/^0+/, '');
  if (digits.startsWith('55') && digits.length >= 12 && digits.length <= 13) {
    return `${digits}@c.us`;
  }
  // DDD + número (10 = fixo/celular antigo, 11 = celular com 9).
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}@c.us`;
  }
  // Internacional já com código do país (12+ dígitos sem 55).
  if (digits.length >= 12 && digits.length <= 15) {
    return `${digits}@c.us`;
  }
  return null;
}

/**
 * True quando já houve conversa com esse número nas últimas `windowHours`
 * horas (mensagem enviada OU recebida), consultando as mensagens carregadas
 * na sessão do OpenWA. Usado pra pular a saudação ("Olá! Aqui é da...")
 * quando o papo já está rolando. Best-effort: qualquer falha retorna false
 * (= manda com saudação, o comportamento antigo).
 */
export async function hasRecentWaConversation(
  rawPhone: string | null | undefined,
  windowHours = 24
): Promise<boolean> {
  const config = getConfig();
  if (!config) return false;
  const chatId = waChatId(rawPhone);
  if (!chatId) return false;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
    const res = await fetch(
      `${config.url}/api/messages/getAll?chatId=${encodeURIComponent(chatId)}`,
      { headers: { api_key: config.key }, signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return false;
    const json = (await res.json().catch(() => null)) as {
      data?: Array<{ t?: number }> | string;
    } | null;
    if (!Array.isArray(json?.data)) return false;
    const cutoff = Date.now() - windowHours * 60 * 60 * 1000;
    return json.data.some(
      (m) => typeof m?.t === 'number' && m.t * 1000 > cutoff
    );
  } catch {
    return false;
  }
}

/**
 * Envia texto pro telefone informado. Best-effort: retorna false (e loga)
 * em qualquer falha — número inválido, env ausente, timeout, erro da API.
 */
export async function sendWhatsAppText(
  rawPhone: string | null | undefined,
  content: string
): Promise<boolean> {
  const to = waChatId(rawPhone);
  if (!to) return false;
  return sendWhatsAppToChat(to, content);
}

/**
 * Envia pra um chatId JÁ RESOLVIDO (ex.: grupo `...@g.us`) — sem a
 * normalização de telefone. Mesmo contrato best-effort do sendWhatsAppText.
 */
export async function sendWhatsAppToChat(
  to: string,
  content: string
): Promise<boolean> {
  const config = getConfig();
  if (!config) return false;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
    const res = await fetch(`${config.url}/api/messages/sendText`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', api_key: config.key },
      body: JSON.stringify({ args: { to, content } }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      console.error('[openwa] sendText HTTP', res.status, await res.text().catch(() => ''));
      return false;
    }
    const json = (await res.json().catch(() => null)) as { success?: boolean } | null;
    if (!json?.success) {
      console.error('[openwa] sendText failed', JSON.stringify(json).slice(0, 300));
      return false;
    }
    return true;
  } catch (err) {
    console.error('[openwa] sendText error', err);
    return false;
  }
}
