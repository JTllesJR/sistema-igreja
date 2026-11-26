import { InMemoryFileStorage } from '../../../files/testing/in-memory-file-storage.js';
import { describeCanteenRepositoriesContract } from './canteen-repositories.contract.js';
import {
  InMemoryCategoryRepository,
  InMemoryProductRepository,
  InMemoryStockMovementRepository,
  InMemorySupplyRepository,
} from './in-memory-canteen.repositories.js';

describeCanteenRepositoriesContract('em memória', () => ({
  products: new InMemoryProductRepository(),
  categories: new InMemoryCategoryRepository(),
  files: new InMemoryFileStorage(),
  supplies: new InMemorySupplyRepository(),
  movements: new InMemoryStockMovementRepository(),
}));
