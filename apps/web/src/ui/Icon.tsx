import type { IconName } from '../shell/navigation';

// Traços dos mockups (docs/mockups). Sem biblioteca de ícones: são poucos e não mudam.
const PATHS: Record<
  | IconName
  | 'menu'
  | 'close'
  | 'logout'
  | 'user'
  | 'plus'
  | 'eye'
  | 'eyeOff'
  | 'search'
  | 'arrow'
  | 'back'
  | 'tag'
  | 'dollar'
  | 'minus'
  | 'receipt'
  | 'wallet'
  | 'filter'
  | 'more'
  | 'chevron',
  string[]
> = {
  home: ['M3 11l9-8 9 8', 'M5 10v10h14V10', 'M10 20v-6h4v6'],
  users: [
    'M12.5 8a3.5 3.5 0 11-7 0 3.5 3.5 0 017 0z',
    'M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6',
    'M20 9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z',
    'M17 14.2c2.7.2 4.5 2.2 4.5 5',
  ],
  building: [
    'M4 21V4h10v17',
    'M14 9h6v12',
    'M8 8h2',
    'M8 12h2',
    'M8 16h2',
    'M2 21h20',
  ],
  key: ['M14 10a4 4 0 11-8 0 4 4 0 018 0z', 'M13 13l7 7', 'M17 17l2-2'],
  list: ['M4 6h16', 'M4 12h16', 'M4 18h10'],
  bank: ['M3 9l9-5 9 5', 'M5 9v9', 'M9 9v9', 'M15 9v9', 'M19 9v9', 'M3 20h18'],
  chart: ['M4 20V10', 'M10 20V4', 'M16 20v-7', 'M3 20h18'],
  check: ['M21 12a9 9 0 11-18 0 9 9 0 0118 0z', 'M8 12l3 3 5-6'],
  shield: [
    'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z',
    'M9 12l2 2 4-4',
  ],
  clock: ['M21 12a9 9 0 11-18 0 9 9 0 0118 0z', 'M12 7v5l3 2'],
  calendar: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3v4', 'M16 3v4'],
  book: ['M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2V5z', 'M4 19a2 2 0 012-2h13'],
  // Um copo com tampa: a Cantina.
  cup: ['M6 8h12l-1.5 12h-9L6 8z', 'M5 5h14v3H5z', 'M12 2v3'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  logout: [
    'M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3',
    'M10 17l-5-5 5-5',
    'M5 12h11',
  ],
  user: ['M16 8a4 4 0 11-8 0 4 4 0 018 0z', 'M4 21c0-4 3.6-7 8-7s8 3 8 7'],
  plus: ['M12 5v14', 'M5 12h14'],
  search: ['M17 11a6 6 0 11-12 0 6 6 0 0112 0z', 'M21 21l-5.2-5.2'],
  arrow: ['M5 12h14', 'M13 6l6 6-6 6'],
  back: ['M19 12H5', 'M11 6l-6 6 6 6'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  // Barra inferior e Cantina (ADR 0032): cardápio, vender, tirar do carrinho, caixa, receber.
  tag: ['M3 12V4a1 1 0 011-1h8l9 9-9 9-9-9z', 'M8 8h.01'],
  dollar: [
    'M12 3v18',
    'M16.5 7.5C15.9 6 14.2 5 12 5c-2.5 0-4.5 1.3-4.5 3.3 0 4.6 9.3 2.4 9.3 7.2 0 2-2 3.5-4.8 3.5-2.4 0-4.3-1.1-4.9-2.8',
  ],
  minus: ['M5 12h14'],
  receipt: ['M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3z', 'M9 8h6', 'M9 12h6'],
  wallet: ['M3 6h18v14H3z', 'M3 10h18', 'M16 15h2'],
  // Mostrar e ocultar a senha.
  eye: [
    'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z',
    'M15 12a3 3 0 11-6 0 3 3 0 016 0z',
  ],
  filter: ['M4 6h16', 'M7 12h10', 'M10 18h4'],
  chevron: ['M9 6l6 6-6 6'],
  // Três pontos: círculos de raio 1, engrossados pelo traço.
  more: [
    'M6 12a1 1 0 11-2 0 1 1 0 012 0z',
    'M13 12a1 1 0 11-2 0 1 1 0 012 0z',
    'M20 12a1 1 0 11-2 0 1 1 0 012 0z',
  ],
  eyeOff: [
    'M3 3l18 18',
    'M10.6 5.1A10.8 10.8 0 0112 5c6.4 0 10 7 10 7a17 17 0 01-3.2 4.1',
    'M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a10 10 0 005.4-1.6',
    'M9.9 9.9a3 3 0 004.2 4.2',
  ],
};

/** Ícone decorativo: o texto ao lado é quem informa, então fica escondido de leitores de tela. */
export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-5 flex-none fill-none stroke-current"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
