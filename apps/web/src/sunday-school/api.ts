import {
  lessonReportSchema,
  lessonSchema,
  lessonSummaryListSchema,
  memberPickListSchema,
  schoolClassListSchema,
  schoolClassSchema,
  studentListSchema,
  sundaySchoolCreatedSchema,
  termListSchema,
  type CreateClassRequest,
  type CreateStudentRequest,
  type EndTermRequest,
  type LessonReport,
  type LessonSummary,
  type LessonView,
  type RecordClassRequest,
  type MoveStudentRequest,
  type SchoolClassView,
  type StartTermRequest,
  type StudentsQuery,
  type StudentView,
  type SundaySchoolScopeQuery,
  type TermView,
  type UpdateClassRequest,
  type UpdateGuestRequest,
} from '@igreja/contracts';
import type { AuthorizedApi } from '../auth/authorized-api';
import { toQueryString } from '../members/api';

export interface SundaySchoolApi {
  classes(query: SundaySchoolScopeQuery): Promise<SchoolClassView[]>;
  createClass(request: CreateClassRequest): Promise<SchoolClassView>;
  updateClass(
    id: string,
    request: UpdateClassRequest,
  ): Promise<SchoolClassView>;
  students(query: StudentsQuery): Promise<StudentView[]>;
  createStudent(request: CreateStudentRequest): Promise<{ id: string }>;
  updateGuest(id: string, request: UpdateGuestRequest): Promise<void>;
  moveStudent(id: string, request: MoveStudentRequest): Promise<void>;
  anonymizeStudent(id: string): Promise<void>;
  searchMembers(
    congregationId: string,
    search: string,
  ): Promise<{ id: string; fullName: string }[]>;
  terms(query: SundaySchoolScopeQuery): Promise<TermView[]>;
  startTerm(request: StartTermRequest): Promise<{ id: string }>;
  endTerm(id: string, request: EndTermRequest): Promise<void>;
  lessons(congregationId: string): Promise<LessonSummary[]>;
  lesson(congregationId: string, date: string): Promise<LessonView>;
  recordClass(
    date: string,
    classId: string,
    request: RecordClassRequest,
  ): Promise<void>;
  closeLesson(congregationId: string, date: string): Promise<void>;
  reopenLesson(
    congregationId: string,
    date: string,
    reason: string,
  ): Promise<void>;
  report(congregationId: string, date: string): Promise<LessonReport>;
}

export function createSundaySchoolApi(api: AuthorizedApi): SundaySchoolApi {
  const base = '/sunday-school';
  const lessonPath = (date: string) =>
    `${base}/lessons/${encodeURIComponent(date)}`;
  const one = (kind: string, id: string, suffix = '') =>
    `${base}/${kind}/${encodeURIComponent(id)}${suffix}`;
  const send = (url: string, method: string, body?: unknown) =>
    api.request<void>(
      url,
      body === undefined ? { method } : { method, body },
      null,
    );

  return {
    classes: (query) =>
      api.request(
        `${base}/classes${toQueryString(query)}`,
        { method: 'GET' },
        schoolClassListSchema,
      ),
    createClass: (request) =>
      api.request(
        `${base}/classes`,
        { method: 'POST', body: request },
        schoolClassSchema,
      ),
    updateClass: (id, request) =>
      api.request(
        one('classes', id),
        { method: 'PUT', body: request },
        schoolClassSchema,
      ),
    students: (query) =>
      api.request(
        `${base}/students${toQueryString(query)}`,
        { method: 'GET' },
        studentListSchema,
      ),
    createStudent: (request) =>
      api.request(
        `${base}/students`,
        { method: 'POST', body: request },
        sundaySchoolCreatedSchema,
      ),
    updateGuest: (id, request) => send(one('students', id), 'PUT', request),
    moveStudent: (id, request) =>
      send(one('students', id, '/enrollment'), 'POST', request),
    anonymizeStudent: (id) => send(one('students', id, '/anonymize'), 'POST'),
    searchMembers: (congregationId, search) =>
      api.request(
        `${base}/members${toQueryString({ congregationId, search })}`,
        { method: 'GET' },
        memberPickListSchema,
      ),
    terms: (query) =>
      api.request(
        `${base}/terms${toQueryString(query)}`,
        { method: 'GET' },
        termListSchema,
      ),
    startTerm: (request) =>
      api.request(
        `${base}/terms`,
        { method: 'POST', body: request },
        sundaySchoolCreatedSchema,
      ),
    endTerm: (id, request) => send(one('terms', id, '/end'), 'POST', request),
    lessons: (congregationId) =>
      api.request(
        `${base}/lessons${toQueryString({ congregationId })}`,
        { method: 'GET' },
        lessonSummaryListSchema,
      ),
    lesson: (congregationId, date) =>
      api.request(
        `${lessonPath(date)}${toQueryString({ congregationId })}`,
        { method: 'GET' },
        lessonSchema,
      ),
    recordClass: (date, classId, request) =>
      send(
        `${lessonPath(date)}/classes/${encodeURIComponent(classId)}`,
        'PUT',
        request,
      ),
    closeLesson: (congregationId, date) =>
      send(`${lessonPath(date)}/close`, 'POST', { congregationId }),
    reopenLesson: (congregationId, date, reason) =>
      send(`${lessonPath(date)}/reopen`, 'POST', { congregationId, reason }),
    report: (congregationId, date) =>
      api.request(
        `${lessonPath(date)}/report${toQueryString({ congregationId })}`,
        { method: 'GET' },
        lessonReportSchema,
      ),
  };
}
