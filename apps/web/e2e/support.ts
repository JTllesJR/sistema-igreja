import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

/** Onde a semente deixa os dados desta execução (ignorado pelo Git: tem as senhas geradas). O modo define (playwright.config.ts). */
export const RUN_FILE = new URL(
  `./.cache/${process.env['E2E_RUN_NAME'] ?? 'run'}.json`,
  import.meta.url,
);
export const API_URL = process.env['E2E_API_URL'] ?? 'http://localhost:3100';

/** Siglas do roteiro (docs/roteiro-teste-navegador-financeiro.md). */
export type Person = 'ADM' | 'TS' | 'TN' | 'DIR' | 'DN' | 'SEC' | 'EBD' | 'CAN';

export interface RunData {
  churchName: string;
  people: Record<Person, { email: string; password: string; name: string }>;
  members: { ana: string; bruno: string };
}

export const readRun = (): RunData =>
  JSON.parse(readFileSync(RUN_FILE, 'utf8')) as RunData;

/**
 * Entra como uma das pessoas do roteiro e espera sair da tela de entrada. O login aceita 10 tentativas por minuto por IP
 * (ADR 0011) e o teste troca de pessoa mais que isso: ao ver o aviso do limite, espera e tenta de novo, sem afrouxar a API.
 */
export async function loginAs(page: Page, run: RunData, person: Person) {
  const { email, password } = run.people[person];
  await visit(page, '/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  const throttled = page.getByText('Muitas requisições');
  for (let attempt = 1; ; attempt++) {
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page
      .waitForURL((url) => !url.pathname.startsWith('/entrar'), {
        timeout: 3_000,
      })
      .catch(() => undefined);
    if (!(await throttled.isVisible()) || attempt === 8) break;
    await test.step(`limite de login: aguardando 10 s (tentativa ${attempt})`, () =>
      page.waitForTimeout(10_000));
  }
  await expect(page).not.toHaveURL(/\/entrar/);
  await expect(
    page
      .getByRole('button', { name: 'Sair' })
      .or(page.getByRole('button', { name: 'Mais', exact: true })),
  ).toBeVisible();
}

export async function logout(page: Page) {
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar/);
}

/** Os itens do menu, na ordem. */
export const menu = (page: Page) =>
  page.getByRole('navigation', { name: 'Principal' }).getByRole('link');

/**
 * Valor em reais como o `formatMoney` escreve ("R$ 1.480,00", "-R$ 50,00"), tolerante ao espaço não separável do Intl.
 * Recebe o número já formatado ("1.480,00") para o teste ler como a tela.
 */
export function brl(value: string): RegExp {
  const negative = value.startsWith('-');
  const digits = value.replace('-', '').replaceAll('.', '\\.');
  return new RegExp(`${negative ? '-\\s?' : ''}R\\$\\s?${digits}`);
}

/** "AAAA-MM-DD" daqui a `days` dias, no fuso desta máquina (o mesmo do navegador do teste). */
export function dayFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Vai para a rota pelo roteador do React, como um clique num link, sem recarregar a página. Recarregar renovaria a sessão a
 * cada tela (o token fica só na memória, ADR 0010), e a API aceita 30 renovações por minuto por IP: com a suíte rápida, a
 * sessão caía no meio de um bloco. Só a primeira visita (aba em branco) carrega a aplicação de verdade.
 */
export async function visit(page: Page, path: string) {
  if (page.url() === 'about:blank') {
    await page.goto(path);
    return;
  }
  await page.evaluate((to) => {
    window.history.pushState({}, '', to);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await page.waitForURL((url) => url.pathname === path);
}
