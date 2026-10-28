import { describeCalendarEventRepositoryContract } from './calendar-event-repository.contract.js';
import { InMemoryCalendarEventRepository } from './in-memory-calendar-event.repository.js';

describeCalendarEventRepositoryContract(
  'em memória',
  () => new InMemoryCalendarEventRepository(),
);
