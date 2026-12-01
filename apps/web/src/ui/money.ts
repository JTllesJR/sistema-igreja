import { MAX_ENTRY_CENTS } from '@igreja/contracts';

/*
 * Dinheiro na tela (ADR 0005 e 0021): a API trafega CENTAVOS INTEIROS. Aqui só se formata e se lê o que a pessoa digitou,
 * nunca com `float` (0,1 + 0,2 não dá 0,3 em ponto flutuante; em dinheiro, isso é inaceitável).
 */

const BRL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

/** 123456 -> "R$ 1.234,56". Negativo (um saldo, um estorno) sai com o sinal. */
export function formatMoney(cents: number): string {
  return BRL.format(cents / 100);
}

// Inteiro com milhar em grupos de 3 ("1.234.567") ou sem separador ("1234567"), e até 2 casas depois da vírgula.
const AMOUNT = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

/**
 * O que a pessoa digitou -> centavos, ou `null` se não der para ter certeza do valor. Aceita "1.234,56", "1234,56",
 * "1234", "0,5" e "R$ 10,00". RECUSA o ambíguo em vez de adivinhar: "12.34" (ponto como decimal?), "1,234.56" (formato
 * americano), mais de 2 casas, zero, negativo e acima do limite de um lançamento.
 */
export function parseMoney(text: string): number | null {
  const match = AMOUNT.exec(text.trim().replace(/^R\$\s*/, ''));
  if (!match) return null;

  const whole = match[1]!.replaceAll('.', '');
  const fraction = (match[2] ?? '').padEnd(2, '0');
  // Um número grande demais pode perder precisão aqui, mas aí já passou do limite e é recusado abaixo.
  const cents = Number(whole) * 100 + Number(fraction);
  return cents >= 1 && cents <= MAX_ENTRY_CENTS ? cents : null;
}

// Quantos dígitos cabem no maior valor aceito: mais que isso o campo simplesmente não aceita.
const MAX_DIGITS = String(MAX_ENTRY_CENTS).length;

/**
 * Máscara de dinheiro "de caixa eletrônico": a pessoa só digita números e eles entram pela direita, como centavos
 * ("5" -> "0,05", "500" -> "5,00", "123456" -> "1.234,56"). Recebe o texto do campo já com a tecla nova e devolve o
 * texto formatado, que o `parseMoney` lê. Vale também para valores iniciais: `maskMoney(String(cents))`.
 */
export function maskMoney(text: string): string {
  const digits = text.replace(/\D/g, '');
  const significant = digits.replace(/^0+/, '').slice(0, MAX_DIGITS);
  // Só zeros: "0" digitado vira "0,00" (o troco ou o contado podem ser zero); apagar a partir de "0,00" deixa "0,0",
  // com 2 zeros, e aí o campo esvazia, senão nunca daria para limpá-lo.
  if (significant === '')
    return digits === '' || digits.length === 2 ? '' : '0,00';
  const padded = significant.padStart(3, '0');
  const whole = padded.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${whole},${padded.slice(-2)}`;
}
