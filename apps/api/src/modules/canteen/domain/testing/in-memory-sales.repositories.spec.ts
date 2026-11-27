import {
  InMemoryCashEntryRepository,
  InMemoryCashSessionRepository,
  InMemoryCreditLimitRepository,
  InMemoryCreditPaymentRepository,
  InMemoryOrderRepository,
  InMemorySaleRepository,
} from './in-memory-sales.repositories.js';
import { describeSalesRepositoriesContract } from './sales-repositories.contract.js';

describeSalesRepositoriesContract('em memória', () => {
  const sales = new InMemorySaleRepository();
  return {
    sessions: new InMemoryCashSessionRepository(),
    sales,
    payments: new InMemoryCreditPaymentRepository(),
    limits: new InMemoryCreditLimitRepository(),
    entries: new InMemoryCashEntryRepository(),
    // O pedido "recebido" vem das vendas: o fake consulta o mesmo repositório de vendas.
    orders: new InMemoryOrderRepository(sales),
  };
});
