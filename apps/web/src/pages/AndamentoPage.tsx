import { useEffect, useState } from 'react';
import { Painel } from '../andamento/Painel';
import { StatusDaApi } from '../andamento/StatusDaApi';
import { consultarSaude, type EstadoApi } from '../api/health';

/** Página pública: a saúde da API ao vivo (a cada 10 s) e o estado dos casos de uso. */
export function AndamentoPage() {
  const [estado, setEstado] = useState<EstadoApi | null>(null);

  useEffect(() => {
    let ativo = true;
    const atualizar = () =>
      void consultarSaude().then((novo) => {
        if (ativo) setEstado(novo);
      });
    atualizar();
    const intervalo = setInterval(atualizar, 10_000);
    return () => {
      ativo = false;
      clearInterval(intervalo);
    };
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Andamento do sistema</h1>
        <p className="mt-1 text-sm text-muted">
          O que já funciona, caso de uso por caso de uso, e se a API está no ar.
        </p>
      </div>
      <div className="flex">
        <StatusDaApi estado={estado} />
      </div>
      <Painel />
    </div>
  );
}
