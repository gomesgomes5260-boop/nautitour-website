import { NextRequest, NextResponse } from 'next/server';
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUser } from '@/lib/admin';

// PDF da lista de passageiros da saída (hub do operador). O botão
// "Imprimir" antigo usava window.print(), que não faz nada no iPhone/PWA
// (reclamação do dono, 26/dez) — agora abre uma aba com um PDF de verdade,
// que o iOS exibe e compartilha/salva nativamente.
//
// Layout (pedido do dono 26/dez, foto do bloco físico): réplica do
// formulário impresso da Escuna Estrela — marca no topo, barra
// "Escuna Estrela | Data | Horário" e tabela Nº / Nome / Telefone de
// Emergência / País / CPF-DNI-PASSAPORT com 65 linhas por página.
// Nome vem preenchido (agrupamento por reserva marcado com linha grossa
// + código no canto da célula); telefone entra na 1ª linha da reserva;
// País e documento ficam em branco pra preencher à mão no embarque.

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const WHEN_DATE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const WHEN_TIME = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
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

// País deduzido do código do telefone (pedido do dono 26/dez): +55 →
// Brasil, +54 → Argentina etc. Número local sem DDI conta como Brasil.
const DDI_COUNTRY: Record<string, string> = {
  '55': 'Brasil',
  '54': 'Argentina',
  '598': 'Uruguai',
  '595': 'Paraguai',
  '56': 'Chile',
  '51': 'Peru',
  '57': 'Colômbia',
  '58': 'Venezuela',
  '591': 'Bolívia',
  '593': 'Equador',
  '52': 'México',
  '1': 'EUA/Canadá',
  '351': 'Portugal',
  '34': 'Espanha',
  '33': 'França',
  '39': 'Itália',
  '49': 'Alemanha',
  '44': 'Reino Unido',
};
function countryFromPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const hasPlus = phone.trim().startsWith('+');
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  // Sem DDI explícito: 10-11 dígitos é número BR local (DDD + número).
  if (!hasPlus && (digits.length === 10 || digits.length === 11)) return 'Brasil';
  const intl = hasPlus ? digits : digits.length >= 12 ? digits : '';
  if (!intl) return 'Brasil';
  for (const len of [3, 2, 1]) {
    const c = DDI_COUNTRY[intl.slice(0, len)];
    if (c) return c;
  }
  return '';
}

// Compara nomes ignorando acentos/caixa/espaços repetidos.
function normName(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Estrela de 5 pontas (marca Escuna Estrela) em path SVG centrado na origem.
function starPath(R: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const ang = ((-90 + i * 36) * Math.PI) / 180;
    const rad = i % 2 === 0 ? R : r;
    pts.push(`${(rad * Math.cos(ang)).toFixed(3)},${(rad * Math.sin(ang)).toFixed(3)}`);
  }
  return `M ${pts[0]} L ${pts.slice(1).join(' L ')} Z`;
}

// ===== Geometria (A4 retrato, réplica do bloco de 65 linhas) =============
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 36;
const INNER_W = PAGE_W - 2 * M;
const ROWS_PER_PAGE = 65;

const BRAND_Y = PAGE_H - M - 14; // baseline da linha "ESCUNA"
const BAR_H = 16;
const BAR_TOP = BRAND_Y - 16;
const HEAD_H = 14;
const HEAD_TOP = BAR_TOP - BAR_H;
const TABLE_TOP = HEAD_TOP - HEAD_H;
const ROW_H = (TABLE_TOP - (M + 14)) / ROWS_PER_PAGE;
const TABLE_BOTTOM = TABLE_TOP - ROWS_PER_PAGE * ROW_H;

// Colunas: Nº | Nome | Telefone de Emergência | País | CPF/DNI/PASSAPORT
const COL_W = [26, 218, 115, 60, INNER_W - 26 - 218 - 115 - 60];
const COL_X = COL_W.reduce<number[]>((acc, w, i) => [...acc, (acc[i] ?? M) + w], [M]);
const BAR_COLS = [M, M + 240, M + 400, M + INNER_W];

const INK = rgb(0.12, 0.12, 0.12);
const GRAY = rgb(0.45, 0.45, 0.45);
const HAIR = rgb(0.55, 0.55, 0.55);

type Entry = {
  name: string;
  suffix: string; // (meia) / (grátis)
  phone: string; // só na 1ª linha da reserva (titular)
  country: string; // deduzido do DDI do telefone, só na 1ª linha
  doc: string; // CPF do comprador na 1ª linha; documento do passageiro nas demais
  code: string; // booking_code, só na 1ª linha da reserva
  groupStart: boolean;
  placeholder: boolean;
  boarded: boolean;
};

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
      customer:customers ( full_name, phone, cpf ),
      passengers:booking_passengers ( full_name, is_child, is_free, is_placeholder, document )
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
      | { full_name: string | null; phone: string | null; cpf: string | null }
      | { full_name: string | null; phone: string | null; cpf: string | null }[]
      | null;
    passengers: Array<{
      full_name: string;
      is_child: boolean;
      is_free: boolean;
      is_placeholder: boolean;
      document: string | null;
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

  // ----- Achata as reservas numa lista corrida de passageiros ------------
  // 1ª linha de cada reserva = o COMPRADOR (nome principal): se um dos
  // passageiros tem o nome do titular, ele vai pra frente; a linha ganha
  // telefone, país (pelo DDI do telefone) e o CPF da compra. Nas demais,
  // o documento do próprio passageiro quando foi informado.
  const entries: Entry[] = [];
  for (const b of rows) {
    const cust = Array.isArray(b.customer) ? b.customer[0] : b.customer;
    const pax = [...(b.passengers ?? [])];
    const holderIdx = pax.findIndex(
      (p) => !p.is_placeholder && normName(p.full_name) === normName(cust?.full_name)
    );
    if (holderIdx > 0) pax.unshift(...pax.splice(holderIdx, 1));
    pax.forEach((p, i) => {
      entries.push({
        name: p.is_placeholder ? '(nome a informar)' : p.full_name,
        suffix: p.is_free ? ' (grátis)' : p.is_child ? ' (meia)' : '',
        phone: i === 0 ? (cust?.phone ?? '') : '',
        country: i === 0 ? countryFromPhone(cust?.phone) : '',
        doc: i === 0 ? (cust?.cpf ?? '') : (p.document ?? ''),
        code: i === 0 ? b.booking_code : '',
        groupStart: i === 0,
        placeholder: p.is_placeholder,
        boarded: !!b.checked_in_at,
      });
    });
  }

  // ===== Monta o PDF ======================================================
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const dateLabel = WHEN_DATE.format(new Date(sch.departure_at));
  const timeLabel = WHEN_TIME.format(new Date(sch.departure_at));

  const hline = (page: PDFPage, y: number, thickness = 0.5, color = HAIR) =>
    page.drawLine({ start: { x: M, y }, end: { x: M + INNER_W, y }, thickness, color });

  const centered = (page: PDFPage, text: string, y: number, f: PDFFont, size: number) =>
    page.drawText(safe(text), {
      x: (PAGE_W - f.widthOfTextAtSize(safe(text), size)) / 2,
      y,
      size,
      font: f,
      color: INK,
    });

  // Esqueleto da página: marca, barra Data/Horário, cabeçalho e grades.
  const drawFrame = (page: PDFPage) => {
    // Marca no topo, centrada: ★ + ESCUNA / ESTRELA (como no bloco físico)
    centered(page, 'ESCUNA', BRAND_Y, bold, 9);
    centered(page, 'ESTRELA', BRAND_Y - 10, bold, 9);
    const brandW = bold.widthOfTextAtSize('ESCUNA', 9);
    page.drawSvgPath(starPath(7, 2.8), {
      x: (PAGE_W - brandW) / 2 - 14,
      y: BRAND_Y - 2,
      color: INK,
    });

    // Barra: Escuna Estrela | Data: | Horário:
    hline(page, BAR_TOP, 0.8, INK);
    hline(page, BAR_TOP - BAR_H, 0.8, INK);
    for (const x of BAR_COLS) {
      page.drawLine({
        start: { x, y: BAR_TOP },
        end: { x, y: BAR_TOP - BAR_H },
        thickness: 0.8,
        color: INK,
      });
    }
    const barBase = BAR_TOP - BAR_H + 5;
    page.drawText('Escuna Estrela', { x: M + 5, y: barBase, size: 8, font: bold, color: INK });
    page.drawText(safe(`Data: ${dateLabel}`), {
      x: BAR_COLS[1] + 5,
      y: barBase,
      size: 8,
      font,
      color: INK,
    });
    page.drawText(safe(`Horário: ${timeLabel}`), {
      x: BAR_COLS[2] + 5,
      y: barBase,
      size: 8,
      font,
      color: INK,
    });

    // Cabeçalho das colunas
    hline(page, TABLE_TOP, 0.8, INK);
    const heads = ['Nº', 'Nome', 'Telefone de Emergência', 'País', 'CPF / DNI / PASSAPORT'];
    heads.forEach((h, i) => {
      const w = bold.widthOfTextAtSize(safe(h), 7);
      page.drawText(safe(h), {
        x: COL_X[i] + (COL_W[i] - w) / 2,
        y: TABLE_TOP + 4.5,
        size: 7,
        font: bold,
        color: INK,
      });
    });

    // Grades verticais: bordas externas desde a barra; internas desde o
    // cabeçalho das colunas (pra não cortar as células da barra).
    COL_X.forEach((x, i) => {
      const edge = i === 0 || i === COL_X.length - 1;
      page.drawLine({
        start: { x, y: edge ? BAR_TOP : HEAD_TOP },
        end: { x, y: TABLE_BOTTOM },
        thickness: edge ? 0.8 : 0.5,
        color: edge ? INK : HAIR,
      });
    });
  };

  const pageCount = Math.max(1, Math.ceil(entries.length / ROWS_PER_PAGE));
  for (let pi = 0; pi < pageCount; pi++) {
    const page = doc.addPage([PAGE_W, PAGE_H]);
    drawFrame(page);

    for (let r = 0; r < ROWS_PER_PAGE; r++) {
      const idx = pi * ROWS_PER_PAGE + r;
      const bottom = TABLE_TOP - (r + 1) * ROW_H;
      const e = entries[idx] as Entry | undefined;

      // Linha de baixo da row; grossa quando a PRÓXIMA começa reserva nova
      // (ou quando esta é a última preenchida) — marca o agrupamento.
      const next = entries[idx + 1] as Entry | undefined;
      const groupEdge = e && (!next || next.groupStart);
      hline(page, bottom, groupEdge ? 1.1 : 0.4, groupEdge ? INK : HAIR);

      const baseline = bottom + (ROW_H - 7) / 2 + 1;

      // Nº (sempre, até nas linhas vazias — igual ao bloco)
      const num = String(idx + 1);
      page.drawText(num, {
        x: COL_X[0] + (COL_W[0] - font.widthOfTextAtSize(num, 6.5)) / 2,
        y: baseline,
        size: 6.5,
        font,
        color: e ? INK : GRAY,
      });

      if (e) {
        // Nome (+ tipo); na 1ª linha da reserva, código (e EMBARCADO) à
        // direita da célula de nome, e telefone do titular na coluna dele.
        page.drawText(safe(`${e.name}${e.suffix}`), {
          x: COL_X[1] + 4,
          y: baseline,
          size: 7.5,
          font: e.groupStart ? bold : font,
          color: e.placeholder ? GRAY : INK,
        });
        if (e.code) {
          const tag = `${e.code}${e.boarded ? ' · EMBARCADO' : ''}`;
          const tagW = font.widthOfTextAtSize(safe(tag), 6);
          page.drawText(safe(tag), {
            x: COL_X[2] - 4 - tagW,
            y: baseline,
            size: 6,
            font,
            color: GRAY,
          });
        }
        if (e.phone) {
          page.drawText(safe(e.phone), {
            x: COL_X[2] + 4,
            y: baseline,
            size: 7,
            font,
            color: INK,
          });
        }
        if (e.country) {
          page.drawText(safe(e.country), {
            x: COL_X[3] + 4,
            y: baseline,
            size: 7,
            font,
            color: INK,
          });
        }
        if (e.doc) {
          page.drawText(safe(e.doc), {
            x: COL_X[4] + 4,
            y: baseline,
            size: 7,
            font,
            color: INK,
          });
        }
      }
    }

    // Rodapé discreto
    const foot = safe(
      `${tour?.name ?? 'Passeio'} · ${dateLabel} ${timeLabel}` +
        `${pier?.name ? ` · ${pier.name}` : ''} · ${rows.length} reservas · ${totalPax} passageiros` +
        (pageCount > 1 ? ` · pág. ${pi + 1}/${pageCount}` : '')
    );
    page.drawText(foot, { x: M, y: M - 16, size: 6.5, font, color: GRAY });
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
