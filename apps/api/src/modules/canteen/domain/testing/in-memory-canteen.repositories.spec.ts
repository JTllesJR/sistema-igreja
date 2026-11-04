import { describeCanteenRepositoriesContract } from './canteen-repositories.contract.js';
import {
  InMemoryProductRepository,
  InMemoryStockMovementRepository,
  InMemorySupplyRepository,
} from './in-memory-canteen.repositories.js';

describeCanteenRepositoriesContract('em memória', () => ({
  products: new InMemoryProductRepository(),
  supplies: new InMemorySupplyRepository(),
  movements: new InMemoryStockMovementRepository(),
}));
