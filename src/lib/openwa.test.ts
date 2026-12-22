import { describe, expect, it } from 'vitest';
import { waChatId } from './openwa';

describe('waChatId', () => {
  it('celular com DDD vira 55…@c.us', () => {
    expect(waChatId('22999963664')).toBe('5522999963664@c.us');
    expect(waChatId('(22) 99996-3664')).toBe('5522999963664@c.us');
  });

  it('fixo com DDD (10 dígitos) também passa', () => {
    expect(waChatId('2226231234')).toBe('552226231234@c.us');
  });

  it('já com +55 não duplica o código do país', () => {
    expect(waChatId('+55 22 99996-3664')).toBe('5522999963664@c.us');
    expect(waChatId('5522999963664')).toBe('5522999963664@c.us');
  });

  it('zero de discagem à esquerda é descartado', () => {
    expect(waChatId('022 99996-3664')).toBe('5522999963664@c.us');
  });

  it('internacional com código de país mantém como está', () => {
    expect(waChatId('+54 9 11 1234-5678')).toBe('5491112345678@c.us');
  });

  it('inválidos retornam null', () => {
    expect(waChatId(null)).toBeNull();
    expect(waChatId('')).toBeNull();
    expect(waChatId('999')).toBeNull();
    expect(waChatId('abc')).toBeNull();
  });
});
