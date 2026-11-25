import { describeFileStorageContract } from './file-storage.contract.js';
import { InMemoryFileStorage } from './in-memory-file-storage.js';

// O fake que os testes dos casos de uso usam cumpre o MESMO contrato do PostgreSQL.
describeFileStorageContract('em memória', () => new InMemoryFileStorage());
