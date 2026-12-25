import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

// Menor preço REAL da escuna entre as saídas futuras abertas — usado no
// "A partir de R$ X" da home e nas descrições de compartilhamento (OG).
// Antes era um "R$ 60" fixo no código, que virou mentira quando a grade de
// fim de ano subiu pra R$ 70 (reclamação do dono, 25/dez). Saída sem
// price_cents herda o base_price_cents do tour. Best-effort: null em
// qualquer falha (quem chama decide o fallback).

export async function getEscunaMinPriceCents(): Promise<number | null> {
  try {
    const admin = createAdminClient();
    const { data: tour } = await admin
      .from('tours')
      .select('id, base_price_cents')
      .eq('slug', 'escuna-publica')
      .eq('active', true)
      .maybeSingle();
    if (!tour) return null;

    const { data: schedules } = await admin
      .from('tour_schedules')
      .select('price_cents')
      .eq('tour_id', tour.id)
      .eq('status', 'open')
      .gt('departure_at', new Date().toISOString())
      .limit(500);

    let min: number | null = null;
    for (const s of schedules ?? []) {
      const price = s.price_cents ?? tour.base_price_cents;
      if (price != null && (min === null || price < min)) min = price;
    }
    return min ?? tour.base_price_cents ?? null;
  } catch (err) {
    console.error('[escuna-price]', err);
    return null;
  }
}

/** "7000 → R$ 70" (sem centavos — preços da escuna são redondos). */
export function formatPriceFrom(cents: number): string {
  return `R$ ${Math.round(cents / 100)}`;
}
