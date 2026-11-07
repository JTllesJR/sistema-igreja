import {
  InMemoryCashEntryRepository,
  InMemoryCashSessionRepository,
  InMemoryCreditLimitRepository,
  InMemoryCreditPaymentRepository,
  InMemorySaleRepository,
} from './in-memory-sales.repositories.js';
import { describeSalesRepositoriesContract } from './sales-repositories.contract.js';

describeSalesRepositoriesContract('em memória', () => ({
  sessions: new InMemoryCashSessionRepository(),
  sales: new InMemorySaleRepository(),
  payments: new InMemoryCreditPaymentRepository(),
  limits: new InMemoryCreditLimitRepository(),
  entries: new InMemoryCashEntryRepository(),
}));
