import { useApis } from '../api/context';
import { tintClass, tintFor } from '../ui/tint';
import { usePhotoUrl } from '../users/photo';
import { productInitials } from './logic';

/**
 * O quadrado do produto (ADR 0033): a foto, se houver; senão, as iniciais na cor do nome (ADR 0032). Decorativo
 * (`aria-hidden`): o nome está sempre escrito ao lado. `className` traz o tamanho e o tamanho da letra.
 */
export function ProductPhoto({
  product,
  className,
}: {
  product: { id: string; name: string; photoId: string | null };
  className: string;
}) {
  const { canteen } = useApis();
  const url = usePhotoUrl('product-photo', product.photoId, () =>
    canteen.productPhoto(product.id),
  );
  return (
    <span
      aria-hidden="true"
      className={`grid flex-none place-items-center overflow-hidden font-extrabold tracking-tight ${url ? 'bg-track' : tintClass(tintFor(product.name))} ${className}`}
    >
      {url ? (
        <img
          src={url}
          alt=""
          data-testid="produto-foto"
          className="size-full object-cover"
        />
      ) : (
        productInitials(product.name)
      )}
    </span>
  );
}
