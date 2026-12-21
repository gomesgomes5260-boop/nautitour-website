// Preço "a partir de" da lancha privativa usado nas PEÇAS DE MARKETING
// (card do hero na home + box de cross-sell na página da escuna). O preço
// transacional autoritativo vive no banco (tours.base_price_cents da
// 'lancha-privativa'); esta é a vitrine — mantida como fonte única pra não
// divergir entre as páginas. Ao mudar o piso da lancha, ajustar aqui.
// Modelo desde 21/dez: R$ 500/hora com aluguel mínimo de 4 horas → piso 2.000.
export const LANCHA_PRICE_FROM = 'R$ 2.000';
export const LANCHA_HOURLY = 'R$ 500';
export const LANCHA_MIN_HOURS = 4;
