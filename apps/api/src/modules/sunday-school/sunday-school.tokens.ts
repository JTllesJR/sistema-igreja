/** Tokens de injeção das portas (interfaces não existem em execução; o Nest precisa de um identificador). */
export const CLASS_REPOSITORY = Symbol('SundaySchoolClassRepository');
export const STUDENT_REPOSITORY = Symbol('SundaySchoolStudentRepository');
export const TERM_REPOSITORY = Symbol('SundaySchoolTermRepository');
export const CONGREGATION_DIRECTORY = Symbol(
  'SundaySchoolCongregationDirectory',
);
export const MEMBER_DIRECTORY = Symbol('SundaySchoolMemberDirectory');
export const ID_GENERATOR = Symbol('SundaySchoolIdGenerator');
export const LESSON_REPOSITORY = Symbol('SundaySchoolLessonRepository');
export const CLOCK = Symbol('SundaySchoolClock');
export const CASH_REPOSITORY = Symbol('SundaySchoolCashRepository');
export const MAGAZINE_REPOSITORY = Symbol('SundaySchoolMagazineRepository');
