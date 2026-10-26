import { Link } from 'react-router';
import { cardClass } from '../ui/styles';

export function NotFoundPage() {
  return (
    <section className={cardClass}>
      <h1 className="text-xl font-semibold">Página não encontrada</h1>
      <p className="mt-2 text-sm text-soft-ink">
        O endereço que você abriu não existe.
      </p>
      <Link
        to="/"
        className="mt-2 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
      >
        Voltar ao início
      </Link>
    </section>
  );
}
