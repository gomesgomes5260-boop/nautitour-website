-- 066: aviso de reserva no grupo de WhatsApp dos operadores (29/dez).
--
-- O site manda uma mensagem POR RESERVA no grupo da equipe:
--   * 8h (São Paulo): todas as reservas com passeio NAQUELE dia;
--   * compra no dia pro MESMO dia: cai no grupo na hora do pagamento;
--   * compra pra outro dia: só no dia do passeio (nunca na compra).
--
-- A coluna group_notified_at é a marca idempotente: o cron e o gatilho
-- imediato disputam via claim atômico (update ... where is null), então
-- compra do dia paga antes das 8h NÃO duplica.
--
-- A feature nasce DESLIGADA: sem a env OPENWA_GROUP_ID nada é enviado.

alter table bookings add column if not exists group_notified_at timestamptz;

create index if not exists bookings_group_notified_idx
  on bookings (tour_schedule_id)
  where group_notified_at is null;
