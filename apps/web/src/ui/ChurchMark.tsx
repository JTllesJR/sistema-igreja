// shortcut: logo e nome fixos da igreja desta instalação; se o mesmo servidor atender mais de uma igreja (ADR 0003), vira
// configuração por organização (o nome já vem de GET /organization; a imagem pediria armazenamento de arquivo, como o UC-08).
export const CHURCH_NAME = 'Assembleia de Deus em Santa Alexandrina';

/**
 * A marca da igreja: o brasão e o nome, na letra de inscrição (Cinzel) como no próprio brasão (ADR 0023). `dark` é para
 * fundo marinho (menu, faixa da entrada): o nome em dourado. A imagem tem `alt` vazio porque o nome ao lado já diz tudo.
 */
export function ChurchMark({
  size = 'sm',
  tone = 'light',
}: {
  size?: 'sm' | 'lg';
  tone?: 'light' | 'dark';
}) {
  const accent = tone === 'dark' ? 'text-gold' : 'text-gold-ink';
  const plain = tone === 'dark' ? 'text-on-brand' : 'text-ink';

  if (size === 'lg') {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <img
          src="/logo.png"
          alt=""
          width={160}
          height={170}
          className="h-40 w-auto drop-shadow-xl"
        />
        <span className="font-display leading-tight">
          <span className={`block text-2xl font-bold ${accent}`}>
            Assembleia de Deus{' '}
          </span>
          <span className={`block text-base font-semibold ${plain}`}>
            em Santa Alexandrina
          </span>
        </span>
      </div>
    );
  }
  return (
    <span className="flex items-center gap-3">
      <img
        src="/logo.png"
        alt=""
        width={40}
        height={42}
        className="h-10 w-auto flex-none"
      />
      <span className="font-display leading-tight">
        <span className={`block text-sm font-bold ${accent}`}>
          Assembleia de Deus{' '}
        </span>
        <span className={`block text-xs font-semibold ${plain}`}>
          em Santa Alexandrina
        </span>
      </span>
    </span>
  );
}
