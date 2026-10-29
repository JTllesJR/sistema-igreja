import { describeCashMagazineRepositoriesContract } from './cash-magazine-repositories.contract.js';
import {
  InMemoryCashRepository,
  InMemoryClassRepository,
  InMemoryLessonRepository,
  InMemoryMagazineRepository,
  InMemoryStudentRepository,
  InMemoryTermRepository,
} from './in-memory-sunday-school.repositories.js';
import { describeSundaySchoolRepositoriesContract } from './sunday-school-repositories.contract.js';

describeSundaySchoolRepositoriesContract('em memória', () => ({
  classes: new InMemoryClassRepository(),
  students: new InMemoryStudentRepository(),
  terms: new InMemoryTermRepository(),
  lessons: new InMemoryLessonRepository(),
}));

describeCashMagazineRepositoriesContract('em memória', () => ({
  classes: new InMemoryClassRepository(),
  lessons: new InMemoryLessonRepository(),
  cash: new InMemoryCashRepository(),
  magazines: new InMemoryMagazineRepository(),
}));
