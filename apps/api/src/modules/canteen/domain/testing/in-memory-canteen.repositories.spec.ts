import { InMemoryFileStorage } from '../../../files/testing/in-memory-file-storage.js';
import { describeCanteenRepositoriesContract } from './canteen-repositories.contract.js';
import {
  InMemoryCategoryRepository,
  InMemoryCustomerRepository,
  InMemoryProductRepository,
  InMemoryStockMovementRepository,
  InMemorySupplyRepository,
} from './in-memory-canteen.repositories.js';

describeCanteenRepositoriesContract('em memória', () => ({
  products: new InMemoryProductRepository(),
  categories: new InMemoryCategoryRepository(),
  customers: new InMemoryCustomerRepository(),
  files: new InMemoryFileStorage(),
  supplies: new InMemorySupplyRepository(),
  movements: new InMemoryStockMovementRepository(),
}));
