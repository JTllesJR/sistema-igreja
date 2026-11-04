import { test } from '@playwright/test';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { EXISTING_FILE, ROLE_GUIDE, type DemoChurch } from './demo-roteiro';
import { readRun, type Person } from './support';

/*
 * Só no modo demonstração: junta os logins desta execução (a igreja nova da semente e as pessoas criadas nas igrejas que
 * já existiam) em `demo-logins.md`, na raiz do projeto. O arquivo é ACUMULADO (cada `pnpm demo` acrescenta uma seção) e
 * fica fora do Git: tem senhas, que valem só para o banco local de desenvolvimento.
 */
const NOTES = new URL('../../../demo-logins.md', import.meta.url);

/** Papel e escopo de cada pessoa da semente (as siglas do roteiro). */
const SEED_ROLES: Record<Person, { role: string; scope: string }> = {
  ADM: { role: 'Administrador', scope: 'igreja toda' },
  TS: { role: 'Tesoureiro', scope: 'Sede' },
  TN: { role: 'Tesoureiro', scope: 'Congregação Norte' },
  DIR: { role: 'Diretoria', scope: 'igreja toda' },
  DN: { role: 'Dirigente', scope: 'Congregação Norte' },
  SEC: { role: 'Secretário', scope: 'igreja toda' },
  EBD: { role: 'Secretário da EBD', scope: 'Sede' },
  CAN: { role: 'Cantina', scope: 'Sede' },
};

const person = (p: {
  role: string;
  scope: string;
  name: string;
  email: string;
  password: string;
}) => {
  const guide = ROLE_GUIDE[p.role];
  return [
    `#### ${p.name} · ${p.role} (${p.scope})`,
    '',
    `- E-mail: \`${p.email}\``,
    `- Senha: \`${p.password}\``,
    ...(guide
      ? [
          '- Testar que **consegue**:',
          ...guide.pode.map((item) => `  - ${item}`),
          '- Testar que **não consegue**:',
          ...guide.naoPode.map((item) => `  - ${item}`),
        ]
      : []),
    '',
  ].join('\n');
};

test('anotar os logins e o que testar com cada um', () => {
  const when = new Date().toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
  });
  const seed = readRun();
  const existing: DemoChurch[] = existsSync(EXISTING_FILE)
    ? (JSON.parse(readFileSync(EXISTING_FILE, 'utf8')) as DemoChurch[])
    : [];

  const sections = [
    `## Demonstração de ${when}`,
    '',
    `### ${seed.churchName} (igreja nova, criada pelos testes de ponta a ponta)`,
    '',
    'Os testes já passaram por ela: o Bruno Teste está anonimizado, a Ana Teste é aluna, professora, superintendente e',
    'tem acesso ao sistema (senha temporária, não anotada), há um domingo fechado e reaberto, caixa e revistas da EBD,',
    'eventos na agenda e lançamentos no financeiro, inclusive aprovados, recusados e estornados.',
    '',
    ...(Object.keys(seed.people) as Person[]).map((key) =>
      person({ ...SEED_ROLES[key], ...seed.people[key] }),
    ),
    ...existing.flatMap((church) => [
      `### ${church.churchName} (igreja que já existia)`,
      '',
      'Criados agora: estas pessoas, três membros "Demo Membro", uma conta "Caixa Demo" com uma entrada e um pedido de',
      'saída esperando a Diretoria, um culto toda semana, uma classe "Demo Adultos" com um membro e um visitante, o domingo',
      'de hoje lançado e fechado e uma remessa de revistas.',
      '',
      ...church.people.map(person),
    ]),
    '',
  ].join('\n');

  if (!existsSync(NOTES)) {
    appendFileSync(
      NOTES,
      '# Logins da demonstração (`pnpm demo`)\n\nSó para o banco local de desenvolvimento. Este arquivo fica fora do Git.\n\n',
    );
  }
  appendFileSync(NOTES, sections);
});
