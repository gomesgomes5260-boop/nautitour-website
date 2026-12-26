// Mensagens de WhatsApp transacionais da Nautitour — com VARIAÇÃO de texto.
//
// Cada builder sorteia saudação/frases/fechamento a cada chamada, pra envios
// em sequência (ex.: mudança de horário pra 40 reservas) não saírem idênticos
// — padrão mais natural e menos cara de rajada pro antisspam do WhatsApp.
// Conteúdo continua 100% transacional (código, link, data).
//
// `greet: false` (regra do dono, 22/dez): quando já houve conversa recente
// com o número (ver hasRecentWaConversation em openwa.ts), a mensagem pula a
// saudação/apresentação ("Olá! Aqui é da...") e vai direto ao assunto.

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function hi(firstName?: string | null): string {
  const name = (firstName ?? '').trim().split(/\s+/)[0];
  const forms = name
    ? [`Olá, ${name}!`, `Oi, ${name}!`, `${name}, tudo bem?`]
    : ['Olá!', 'Oi, tudo bem?', 'Olá, tudo certo?'];
  return pick(forms);
}

/** Linha de saudação com nome + emoji, seguida de linha em branco. */
function hiLines(firstName?: string | null): string[] {
  return [`${hi(firstName)} 👋`, ''];
}

function closing(): string {
  return pick([
    'Qualquer dúvida é só responder esta mensagem. 🙏',
    'Precisando de algo, é só responder por aqui. 🙏',
    'Ficou com dúvida? Responde aqui que a gente ajuda. 🤝',
  ]);
}

function seeYou(): string {
  return pick([
    'Chegue com 30 minutos de antecedência. Até lá! 🌊',
    'Lembra de chegar uns 30 minutinhos antes. Te esperamos! 🌊',
    'Pedimos que chegue 30 minutos antes da saída. Até breve! ⚓',
  ]);
}

/** Reserva criada pelo vendedor — modo PIX (falta pagar o restante). */
export function waSellerBookingPix(p: {
  firstName: string;
  code: string;
  payUrl: string;
  greet?: boolean;
}): string {
  return [
    ...(p.greet === false
      ? []
      : [
          `${hi(p.firstName)} ${pick(['Aqui é da *Nautitour* 🚤', 'Somos da *Nautitour* 🚤', 'Aqui quem fala é a *Nautitour* ⛵'])}`,
          '',
        ]),
    pick([
      `Sua reserva *${p.code}* está quase confirmada — falta pagar o restante no PIX:`,
      `Falta só um passo pra garantir a reserva *${p.code}*: o pagamento do restante no PIX:`,
      `Pra confirmar sua reserva *${p.code}*, finalize o restante no PIX:`,
    ]),
    p.payUrl,
    '',
    pick([
      '⏳ A vaga fica guardada por 1 hora (30 minutos quando o passeio é no mesmo dia).',
      '⏳ Atenção: seguramos a vaga por 1 hora (30 minutos se o passeio for hoje).',
    ]),
  ].join('\n');
}

/** Reserva criada pelo vendedor — paga na mão (confirmada direto). */
export function waSellerBookingConfirmed(p: {
  firstName: string;
  code: string;
  ticketUrl: string;
  greet?: boolean;
}): string {
  return [
    ...(p.greet === false
      ? []
      : [
          `${hi(p.firstName)} ${pick(['Aqui é da *Nautitour* 🚤', 'Somos da *Nautitour* 🚤', 'Aqui quem fala é a *Nautitour* ⛵'])}`,
          '',
        ]),
    pick([
      `Sua reserva *${p.code}* está confirmada! 🎉`,
      `Reserva *${p.code}* confirmada com sucesso! 🎉`,
      `Tudo certo: sua reserva *${p.code}* está garantida! ✅`,
    ]),
    `${pick(['Seu ticket de embarque:', 'Aqui está o seu ticket de embarque:', 'Ticket com QR de embarque:'])} ${p.ticketUrl}`,
  ].join('\n');
}

/** Bloco extra: faltam os nomes dos passageiros (voucher por quantidade). */
export function waNamesPendingBlock(p: { namesUrl: string }): string {
  return [
    '',
    pick([
      '✍️ Falta completar os nomes dos passageiros — leva 1 minuto:',
      '✍️ Só falta preencher os nomes dos passageiros (1 minutinho):',
      '✍️ Pra finalizar, complete os nomes dos passageiros aqui:',
    ]),
    p.namesUrl,
    '',
    pick([
      'Sem todos os nomes, o QR não libera o embarque.',
      'O embarque só é liberado com todos os nomes preenchidos.',
    ]),
  ].join('\n');
}

/** Pagamento confirmado (webhook/cartão) — manda o ticket. */
export function waPaymentConfirmed(p: {
  firstName: string;
  code: string;
  when: string;
  pierLine: string | null;
  ticketUrl: string;
}): string {
  return [
    pick([
      `✅ Pagamento confirmado${p.firstName ? `, ${p.firstName}` : ''}! Sua reserva *${p.code}* na *Nautitour* está garantida. 🚤`,
      `✅ Recebemos seu pagamento${p.firstName ? `, ${p.firstName}` : ''}! Reserva *${p.code}* confirmada na *Nautitour*. 🚤`,
      `🎉 Tudo certo${p.firstName ? `, ${p.firstName}` : ''}! Pagamento aprovado e reserva *${p.code}* garantida na *Nautitour*.`,
    ]),
    '',
    `🗓️ Saída: ${p.when}`,
    ...(p.pierLine ? [p.pierLine] : []),
    `🎫 ${pick(['Seu ticket (QR de embarque):', 'Ticket de embarque:', 'Apresente este ticket no embarque:'])} ${p.ticketUrl}`,
    '',
    seeYou(),
  ].join('\n');
}

/** Lembrete D-1. */
export function waReminder(p: {
  firstName: string;
  tourName: string;
  when: string;
  pierLine: string | null;
  ticketUrl: string;
  greet?: boolean;
}): string {
  return [
    ...(p.greet === false
      ? [
          pick([
            `🗓️ Lembrete: seu passeio *${p.tourName}* é amanhã — ${p.when}.`,
            `🗓️ Passando pra lembrar: amanhã é o seu passeio *${p.tourName}*, ${p.when}.`,
          ]),
        ]
      : [
          pick([
            '🚤 *Nautitour* — lembrete do seu passeio!',
            '⛵ *Nautitour* — seu passeio está chegando!',
            '🌊 *Nautitour* — amanhã tem passeio!',
          ]),
          '',
          pick([
            `${hi(p.firstName)} Seu passeio *${p.tourName}* é amanhã: ${p.when}.`,
            `${hi(p.firstName)} Passando pra lembrar: amanhã é o seu passeio *${p.tourName}* — ${p.when}.`,
          ]),
        ]),
    ...(p.pierLine ? [p.pierLine] : []),
    `🎫 ${pick(['Seu ticket (QR de embarque):', 'Ticket de embarque:'])} ${p.ticketUrl}`,
    '',
    seeYou(),
  ].join('\n');
}

/** Reserva cancelada. */
export function waBookingCancelled(p: {
  firstName: string;
  code: string;
  tourName: string;
  whenSuffix: string; // ex.: ' (sáb, 02/01, 09:30)' ou ''
  hadPaid: boolean;
  greet?: boolean;
}): string {
  const lead = p.greet === false ? '' : `${hi(p.firstName)} `;
  return [
    pick([
      `${lead}Sua reserva *${p.code}* do passeio *${p.tourName}*${p.whenSuffix} foi *cancelada*.`,
      `${lead}Confirmando: a reserva *${p.code}* (*${p.tourName}*${p.whenSuffix}) foi *cancelada*.`,
    ]),
    '',
    ...(p.hadPaid
      ? [
          pick([
            'O valor pago será estornado pelo mesmo meio de pagamento.',
            'O estorno do valor pago será feito pelo mesmo meio de pagamento.',
          ]),
          '',
        ]
      : []),
    closing(),
  ].join('\n');
}

/** Estorno processado. */
export function waRefundProcessed(p: {
  firstName: string;
  code: string;
  tourName: string;
  amount: string; // já formatado
  partial: boolean;
  greet?: boolean;
}): string {
  const lead = p.greet === false ? '' : `${hi(p.firstName)} `;
  return [
    pick([
      `💸 ${lead}O estorno${p.partial ? ' parcial' : ''} da sua reserva *${p.code}* (${p.tourName}) foi processado: *${p.amount}*.`,
      `💸 ${lead}Processamos o estorno${p.partial ? ' parcial' : ''} de *${p.amount}* da reserva *${p.code}* (${p.tourName}).`,
    ]),
    '',
    pick([
      'O prazo pra aparecer na sua conta depende do banco/cartão (PIX costuma ser no mesmo dia).',
      'PIX costuma cair no mesmo dia; cartão depende do prazo da operadora.',
    ]),
    '',
    closing(),
  ].join('\n');
}

/** Mudança de local de embarque. */
export function waPierChanged(p: {
  code: string;
  tourName: string;
  whenSuffix: string;
  pierName: string;
  address: string | null;
  mapsUrl: string | null;
  firstName?: string | null;
  greet?: boolean;
}): string {
  return [
    ...(p.greet === false ? [] : hiLines(p.firstName)),
    pick([
      `📍 *Mudança no local de embarque* — reserva *${p.code}*`,
      `📍 *Atenção: novo local de embarque* — reserva *${p.code}*`,
    ]),
    '',
    pick([
      `O embarque do seu passeio *${p.tourName}*${p.whenSuffix} agora é no *${p.pierName}*${p.address ? ` — ${p.address}` : ''}. ✅`,
      `Seu passeio *${p.tourName}*${p.whenSuffix} passou a embarcar no *${p.pierName}*${p.address ? ` — ${p.address}` : ''}. ✅`,
    ]),
    ...(p.mapsUrl ? ['', `🗺️ Como chegar: ${p.mapsUrl}`] : []),
  ].join('\n');
}

/** Mudança de horário da saída. */
export function waScheduleChanged(p: {
  code: string;
  tourName: string;
  oldWhen: string;
  newWhen: string;
  ticketUrl: string;
  firstName?: string | null;
  greet?: boolean;
}): string {
  return [
    ...(p.greet === false ? [] : hiLines(p.firstName)),
    pick([
      `🗓️ *Mudança de horário* — reserva *${p.code}*`,
      `🗓️ *Novo horário do seu passeio* — reserva *${p.code}*`,
    ]),
    '',
    pick([
      `Seu passeio *${p.tourName}* mudou de ${p.oldWhen} para *${p.newWhen}*. ✅`,
      `A saída do passeio *${p.tourName}* foi remarcada: de ${p.oldWhen} pra *${p.newWhen}*. ✅`,
    ]),
    '',
    pick([
      'O resto da reserva continua igual.',
      'Tudo o mais da sua reserva segue como estava.',
    ]),
    '',
    `🎫 Seu ticket continua o mesmo: ${p.ticketUrl}`,
  ].join('\n');
}

/** Saída cancelada (clima/Marinha). */
export function waScheduleCancelled(p: {
  code: string;
  tourName: string;
  whenSuffix: string; // ex.: ' de sáb, 02/01, 09:30' ou ''
  reason: string;
  contactLabel: string; // 'Fulano (seu vendedor)' | 'nossa equipe'
  waUrl: string;
  firstName?: string | null;
  greet?: boolean;
}): string {
  return [
    ...(p.greet === false ? [] : hiLines(p.firstName)),
    `⚠️ *Saída cancelada* — reserva *${p.code}*`,
    '',
    pick([
      `Infelizmente a saída do passeio *${p.tourName}*${p.whenSuffix} foi cancelada${p.reason ? ` (${p.reason})` : ''}. 🙏`,
      `Precisamos cancelar a saída do passeio *${p.tourName}*${p.whenSuffix}${p.reason ? ` (${p.reason})` : ''}. Pedimos desculpas pelo transtorno. 🙏`,
    ]),
    '',
    pick([
      `💬 Pra reagendar ou falar com ${p.contactLabel}, é só responder esta mensagem ou chamar: ${p.waUrl}`,
      `💬 Vamos te ajudar a reagendar — responda esta mensagem ou fale com ${p.contactLabel}: ${p.waUrl}`,
    ]),
  ].join('\n');
}
