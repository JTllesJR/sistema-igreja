import { MAX_ENTRY_CENTS } from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import { formatMoney, maskMoney, parseMoney } from './money';

// O Intl separa "R$" do número com um espaço não separável; os testes comparam sem depender disso.
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('formatMoney', () => {
  it('mostra reais com milhar e duas casas', () => {
    expect(plain(formatMoney(123456))).toBe('R$ 1.234,56');
    expect(plain(formatMoney(5))).toBe('R$ 0,05');
    expect(plain(formatMoney(0))).toBe('R$ 0,00');
  });

  it('valor negativo sai com o sinal', () => {
    expect(plain(formatMoney(-1050))).toBe('-R$ 10,50');
  });
});

describe('parseMoney', () => {
  it.each([
    ['1.234,56', 123456],
    ['1234,56', 123456],
    ['1234', 123400],
    ['1.234', 123400],
    ['0,5', 50],
    ['0,05', 5],
    ['  10,00 ', 1000],
    ['R$ 10,00', 1000],
    ['R$10', 1000],
    ['1.000.000,01', 100000001],
  ])('lê "%s" como %i centavos', (text, cents) => {
    expect(parseMoney(text)).toBe(cents);
  });

  it.each([
    ['', 'vazio'],
    ['abc', 'letras'],
    ['12.34', 'ponto como decimal é ambíguo'],
    ['1,234.56', 'formato americano'],
    ['1.23.456', 'grupo de milhar errado'],
    ['10,555', 'mais de 2 casas'],
    ['0', 'zero'],
    ['0,00', 'zero com casas'],
    ['-10', 'negativo'],
    ['1e3', 'notação científica'],
    [',50', 'sem a parte inteira'],
  ])('recusa "%s" (%s)', (text) => {
    expect(parseMoney(text)).toBeNull();
  });

  it('aceita o limite de um lançamento e recusa um centavo a mais (e números enormes)', () => {
    const max = (MAX_ENTRY_CENTS / 100).toString();
    expect(parseMoney(max)).toBe(MAX_ENTRY_CENTS);
    expect(parseMoney(`${max},01`)).toBeNull();
    expect(parseMoney('99999999999999999999')).toBeNull();
  });
});

describe('maskMoney', () => {
  it('os dígitos entram pela direita, como centavos', () => {
    expect(maskMoney('5')).toBe('0,05');
    expect(maskMoney('0,055')).toBe('0,55');
    expect(maskMoney('0,550')).toBe('5,50');
    expect(maskMoney('5,500')).toBe('55,00');
    expect(maskMoney('123456')).toBe('1.234,56');
    expect(maskMoney('1234567890')).toBe('12.345.678,90');
  });

  it('apagar tira o último dígito, até esvaziar o campo', () => {
    expect(maskMoney('5,5')).toBe('0,55');
    expect(maskMoney('0,0')).toBe('');
    expect(maskMoney('')).toBe('');
  });

  it('zero digitado vira 0,00 e fica assim com mais zeros', () => {
    expect(maskMoney('0')).toBe('0,00');
    expect(maskMoney('0,000')).toBe('0,00');
  });

  it('ignora letras e o "R$" de um valor colado ou inicial', () => {
    expect(maskMoney('R$ 7,00')).toBe('7,00');
    expect(maskMoney(String(700))).toBe('7,00');
    expect(maskMoney('1a2b3')).toBe('1,23');
  });

  it('não passa do maior valor aceito: o dígito a mais é ignorado', () => {
    const max = maskMoney(String(MAX_ENTRY_CENTS));
    expect(maskMoney(`${max}9`)).toBe(max);
    expect(parseMoney(max)).toBe(MAX_ENTRY_CENTS);
  });

  it('o texto da máscara é sempre lido pelo parseMoney', () => {
    for (const typed of ['1', '12', '123', '1234567']) {
      const masked = maskMoney(typed);
      expect(parseMoney(masked)).toBe(Number(typed));
    }
  });
});
