import {
  InMemoryClassRepository,
  InMemoryLessonRepository,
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
