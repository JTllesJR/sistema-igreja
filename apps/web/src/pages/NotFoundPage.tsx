import { Link } from 'react-router';
import { backLinkClass, cardClass } from '../ui/styles';
import { Icon } from '../ui/Icon';

export function NotFoundPage() {
  return (
    <section className={cardClass}>
      <h1 className="text-xl font-semibold">Página não encontrada</h1>
      <p className="mt-2 text-sm text-soft-ink">
        O endereço que você abriu não existe.
      </p>
      <Link to="/" className={`${backLinkClass} mt-2`}>
        <Icon name="back" />
        Voltar ao início
      </Link>
    </section>
  );
}
