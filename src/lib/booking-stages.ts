/**
 * Estágios da reserva pro VENDEDOR acompanhar por onde andam os passageiros
 * (pedido do dono, 21/dez): criada → nomes → pagamento → check-in →
 * em passeio → concluído.
 *
 * Tudo derivado de colunas que já existem — nada de estado novo no banco:
 * - pagamento: status sai de pending_payment quando o PIX confirma (venda
 *   manual já nasce confirmada com o sinal em mãos);
 * - nomes: booking_passengers.is_placeholder (migration 054);
 * - check-in: bookings.checked_in_at;
 * - em passeio/concluído: relógio × departure_at + duração do passeio
 *   (escuna = 2h30), então "concluído" vira verdade sozinho 2h30 depois
 *   da saída, sem ninguém precisar marcar nada.
 */

export type BookingStage = {
  key: 'criada' | 'nomes' | 'pagamento' | 'checkin' | 'passeio' | 'concluido';
  label: string;
  done: boolean;
  /** primeiro estágio ainda não concluído — o "onde estamos" da timeline */
  current: boolean;
  detail?: string;
};

export function computeBookingStages(input: {
  status: string;
  pendingNames: number;
  checkedInAt: string | null;
  departureAt: string | null;
  durationMinutes: number | null;
  /** injetável nos testes; default = agora */
  now?: Date;
}): BookingStage[] {
  const now = input.now ?? new Date();
  const departure = input.departureAt ? new Date(input.departureAt) : null;
  const durationMs = (input.durationMinutes ?? 150) * 60_000;
  const tripEnd = departure ? new Date(departure.getTime() + durationMs) : null;

  const paid = input.status !== 'pending_payment';
  const namesOk = input.pendingNames === 0;
  const checkedIn = !!input.checkedInAt;
  const tripDone = checkedIn && !!tripEnd && now >= tripEnd;
  // "No barco agora": entre 30 min antes da saída e o fim do passeio.
  const onTrip =
    checkedIn &&
    !tripDone &&
    !!departure &&
    now.getTime() >= departure.getTime() - 30 * 60_000;

  const stages: BookingStage[] = [
    { key: 'criada', label: 'Reserva criada', done: true, current: false },
    {
      key: 'nomes',
      label: 'Nomes dos passageiros',
      done: namesOk,
      current: false,
      detail: namesOk
        ? undefined
        : `${input.pendingNames} nome${input.pendingNames === 1 ? '' : 's'} faltando — o cliente completa pelo link`,
    },
    {
      key: 'pagamento',
      label: 'Pagamento confirmado',
      done: paid,
      current: false,
      detail: paid ? undefined : 'aguardando o PIX do restante',
    },
    {
      key: 'checkin',
      label: 'Check-in no píer',
      done: checkedIn,
      current: false,
      detail: !checkedIn && !namesOk ? 'bloqueado até completar os nomes' : undefined,
    },
    {
      key: 'passeio',
      label: 'Em passeio',
      done: tripDone,
      current: false,
      detail: onTrip ? 'no barco agora 🌊' : undefined,
    },
    {
      key: 'concluido',
      label: 'Passeio concluído',
      done: tripDone,
      current: false,
      detail: tripDone
        ? 'comissão fecha no apanhado das 18h'
        : undefined,
    },
  ];

  const firstOpen = stages.find((s) => !s.done);
  if (firstOpen) firstOpen.current = true;
  return stages;
}
