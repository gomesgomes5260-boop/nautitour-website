import { NextRequest, NextResponse } from 'next/server';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUser } from '@/lib/admin';

// PDF da lista de passageiros da saída (hub do operador). O botão
// "Imprimir" antigo usava window.print(), que não faz nada no iPhone/PWA
// (reclamação do dono, 26/dez) — agora abre uma aba com um PDF de verdade,
// que o iOS exibe e compartilha/salva nativamente.
//
// Formato pedido pelo dono: LISTA PADRÃO, um nome embaixo do outro
// (numeração corrida), mantendo o agrupamento por reserva (linha de
// cabeçalho da reserva antes dos nomes dela) — nada "ramificado".

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const WHEN = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const DAY = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
});

// WinAnsi (fontes padrão do PDF) não cobre tudo — troca o que não dá
// por aproximações seguras pra não quebrar a geração por causa de um emoji.
function safe(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/[^\x00-\xFF\u0152\u0153\u2013\u2014\u2018\u2019\u201C\u201D]/g, '?');
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ scheduleId: string }> }
) {
  const { scheduleId } = await params;

  // Mesmo gate das ferramentas de operação do hub: admins/operadores.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !(await isAdminUser(user.id))) {
    return new NextResponse('Sem permissão', { status: 403 });
  }

  const admin = createAdminClient();
  const { data: schedule } = await admin
    .from('tour_schedules')
    .select('id, departure_at, tour:tours ( name ), pier:embarkation_piers ( name )')
    .eq('id', scheduleId)
    .maybeSingle();
  if (!schedule) return new NextResponse('Saída não encontrada', { status: 404 });

  const { data: bookings } = await admin
    .from('bookings')
    .select(
      `
      booking_code, passenger_count, checked_in_at,
      customer:customers ( full_name, phone ),
      seller:sellers ( full_name ),
      passengers:booking_passengers ( full_name, is_child, is_free, is_placeholder )
      `
    )
    .eq('tour_schedule_id', scheduleId)
    .in('status', ['confirmed', 'completed'])
    .order('booking_code');

  type Row = {
    booking_code: string;
    passenger_count: number;
    checked_in_at: string | null;
    customer:
      | { full_name: string | null; phone: string | null }
      | { full_name: string | null; phone: string | null }[]
      | null;
    seller: { full_name: string } | { full_name: string }[] | null;
    passengers: Array<{
      full_name: string;
      is_child: boolean;
      is_free: boolean;
      is_placeholder: boolean;
    }> | null;
  };
  const sch = schedule as unknown as {
    departure_at: string;
    tour: { name: string } | { name: string }[] | null;
    pier: { name: string } | { name: string }[] | null;
  };
  const tour = Array.isArray(sch.tour) ? sch.tour[0] : sch.tour;
  const pier = Array.isArray(sch.pier) ? sch.pier[0] : sch.pier;
  const rows = (bookings ?? []) as unknown as Row[];
  const totalPax = rows.reduce((sum, b) => sum + b.passenger_count, 0);

  // ===== Monta o PDF =====
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const PAGE_W = 595.28; // A4
  const PAGE_H = 841.89;
  const MARGIN = 48;
  const LINE = 16;

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;

  const ensureSpace = (needed: number) => {
    if (y - needed < MARGIN) {
      page = doc.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - MARGIN;
    }
  };

  const draw = (
    text: string,
    opts: { bold?: boolean; size?: number; indent?: number; gray?: boolean } = {}
  ) => {
    const size = opts.size ?? 10;
    ensureSpace(size + 6);
    page.drawText(safe(text), {
      x: MARGIN + (opts.indent ?? 0),
      y,
      size,
      font: opts.bold ? bold : font,
      color: opts.gray ? rgb(0.45, 0.45, 0.45) : rgb(0.15, 0.15, 0.15),
    });
    y -= size <= 10 ? LINE : size + 8;
  };

  draw('Lista de Passageiros', { bold: true, size: 18 });
  draw(tour?.name ?? 'Passeio', { bold: true, size: 12 });
  draw(
    `${WHEN.format(new Date(sch.departure_at))}${pier?.name ? ` · ${pier.name}` : ''}`,
    { gray: true }
  );
  draw(`${rows.length} reservas · ${totalPax} passageiros`, { gray: true });
  y -= 8;

  let n = 0;
  for (const b of rows) {
    const cust = Array.isArray(b.customer) ? b.customer[0] : b.customer;
    const seller = Array.isArray(b.seller) ? b.seller[0] : b.seller;
    ensureSpace(LINE * 2 + 8);
    y -= 6;
    draw(
      `Reserva ${b.booking_code} — ${cust?.full_name ?? '—'}` +
        `${cust?.phone ? ` · ${cust.phone}` : ''}` +
        `${seller ? ` · vend.: ${seller.full_name}` : ''}` +
        `${b.checked_in_at ? ' · EMBARCADO' : ''}`,
      { bold: true, size: 10 }
    );
    for (const p of b.passengers ?? []) {
      n += 1;
      const tipo = p.is_free ? ' — grátis (até 5)' : p.is_child ? ' — meia (6-10)' : '';
      const nome = p.is_placeholder ? '(nome a informar)' : p.full_name;
      draw(`${n}. ${nome}${tipo}`, { indent: 14 });
    }
  }
  if (rows.length === 0) {
    draw('Nenhuma reserva ativa nessa saída.', { gray: true });
  }

  const bytes = await doc.save();
  const dia = DAY.format(new Date(sch.departure_at)).replace('/', '-');
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="passageiros-${dia}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
