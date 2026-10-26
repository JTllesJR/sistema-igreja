// shortcut: logo e nome fixos da igreja desta instalação; se o mesmo servidor atender mais de uma igreja (ADR 0003), vira
// configuração por organização (o nome já vem de GET /organization; a imagem pediria armazenamento de arquivo, como o UC-08).
export const CHURCH_NAME = 'Assembleia de Deus em Santa Alexandrina';

/**
 * A marca da igreja: o brasão e o nome. O brasão é a identidade que a igreja definiu (PRODUCT.md, "Brand Commitments");
 * fica só aqui, como assinatura, nunca espalhado pela interface como enfeite. A imagem tem `alt` vazio porque o nome ao
 * lado já diz tudo (leitor de tela não repete).
 */
export function ChurchMark({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  if (size === 'lg') {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <img
          src="/logo.png"
          alt=""
          width={96}
          height={102}
          className="h-24 w-auto"
        />
        <span className="text-base font-semibold">{CHURCH_NAME}</span>
      </div>
    );
  }
  return (
    <span className="flex items-center gap-2.5">
      <img
        src="/logo.png"
        alt=""
        width={34}
        height={36}
        className="h-9 w-auto flex-none"
      />
      <span className="text-sm leading-tight font-semibold">
        Assembleia de Deus
        <span className="block font-normal text-soft-ink">
          em Santa Alexandrina
        </span>
      </span>
    </span>
  );
}
