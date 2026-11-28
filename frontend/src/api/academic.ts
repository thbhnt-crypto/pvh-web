import { apiClient } from './client';
import type { AcademicYear, Term, SchoolClass, Subject, Teacher, Assignment, Student, StudentInput, GuardianLink, CsvResult } from '../types/academic';
type Params = Record<string, string | number | boolean | undefined>;
export const academicApi = {
  years: () => apiClient.get<AcademicYear[]>('/academic-years'),
  saveYear: (data: Omit<AcademicYear, 'id'>, id?: number) => id ? apiClient.put<AcademicYear>(`/academic-years/${id}`, data) : apiClient.post<AcademicYear>('/academic-years', data),
  activateYear: (id: number) => apiClient.post<AcademicYear>(`/academic-years/${id}/activate`),
  terms: (year: number) => apiClient.get<Term[]>(`/academic-years/${year}/terms`),
  saveTerm: (year: number, data: Omit<Term, 'id' | 'academicYearId'>, id?: number) => id ? apiClient.put<Term>(`/academic-years/${year}/terms/${id}`, data) : apiClient.post<Term>(`/academic-years/${year}/terms`, data),
  activateTerm: (id: number) => apiClient.post<Term>(`/terms/${id}/activate`),
  classes: (params: Params) => apiClient.getPaginated<SchoolClass>('/classes', { params }),
  saveClass: (data: Omit<SchoolClass, 'id' | 'studentCount' | 'homeroomTeacherName'>, id?: number) => id ? apiClient.put<SchoolClass>(`/classes/${id}`, data) : apiClient.post<SchoolClass>('/classes', data),
  teachers: () => apiClient.get<Teacher[]>('/academic-teachers'),
  subjects: () => apiClient.get<Subject[]>('/subjects'),
  saveSubject: (data: Subject, existing?: boolean) => existing ? apiClient.put<Subject>(`/subjects/${data.id}`, data) : apiClient.post<Subject>('/subjects', data),
  assignments: (params: Params) => apiClient.get<Assignment[]>('/teaching-assignments', { params }),
  assign: (data: Pick<Assignment, 'academicYearId' | 'classId' | 'subjectId' | 'teacherId'> & { termId?: number }) => apiClient.post<Assignment>('/teaching-assignments', data),
  unassign: (id: number) => apiClient.delete<void>(`/teaching-assignments/${id}`),
  students: (params: Params) => apiClient.getPaginated<Student>('/students', { params }),
  saveStudent: (data: StudentInput, id?: number) => id ? apiClient.put<Student>(`/students/${id}`, data) : apiClient.post<Student>('/students', data),
  enroll: (id: number, data: { academicYearId: number; classId: number; status: string }) => apiClient.post(`/students/${id}/enrollments`, data),
  importCsv: (file: File, year: number, classId: number, mode: 'validate' | 'apply') => {
    const body = new FormData(); body.set('file', file); body.set('academicYearId', String(year)); body.set('classId', String(classId)); body.set('mode', mode);
    return apiClient.post<CsvResult>('/students/import-csv', body);
  },
  links: (mine: boolean, status = 'PENDING', classId?: number) => apiClient.get<GuardianLink[]>(mine ? '/guardians/my-links' : '/guardians/links', { params: mine ? undefined : { status, classId } }),
  requestLink: (studentCode: string, studentDateOfBirth: string, relationship: string) => apiClient.post<GuardianLink>('/guardians/link-requests', { studentCode, studentDateOfBirth, relationship }),
  decideLink: (linkId: number, status: string, verificationNotes: string) => apiClient.post<GuardianLink>('/guardians/verify-link', { linkId, status, verificationNotes }),
};
