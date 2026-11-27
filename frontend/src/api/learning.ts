import { apiClient } from './client';
export interface Submission { id: number; assignmentId: number; studentId: number; studentName: string; studentCode: string; answer: string; fileId: string | null; submittedAt: string; grade: number | null; feedback: string | null; gradedAt: string | null; version: number }
export interface Homework { id: number; classId: number; className: string; termId: number; subjectId: string; subjectName: string; title: string; instructions: string; dueAt: string; fileId: string | null; cancelled: boolean; teacherId: number; studentCount: number; submittedCount: number; gradedCount: number; mySubmission: Submission | null; version: number }
export interface AssignmentStudent { studentId: number; studentName: string; studentCode: string; submission: Submission | null }
export interface TeacherComment { id: number; studentId: number; studentName: string; classId: number; termId: number; authorId: number; category: string; content: string; visibleToStudent: boolean; updatedAt: string; version: number }
export interface Question { id: number; subjectId: string; question: string; options: string[]; correctIndex: number; explanation: string; version: number }
export interface QuizRoom { id: number; pin: string; status: string; host: boolean; currentIndex: number; totalQuestions: number; participantCount: number; closesAt: string | null; question: { position: number; question: string; options: string[] } | null; answered: boolean; leaders: Array<{ studentId: number; name: string; correct: number; answered: number }>; results: Array<{ position: number; correctIndex: number; explanation: string }>; version: number }
export interface LearningScope { classId: number; termId: number; subjectId: string }
export const learningApi = {
  assignments: (params: { classId?: number; termId?: number; subjectId?: string; status?: string; deadline?: string; page: number }) => apiClient.getPaginated<Homework>('/student/assignments', { params }),
  create: (r: LearningScope & { title: string; instructions: string; dueAt: string; fileId?: string }) => apiClient.post<Homework>('/teacher/assignments', r),
  cancel: (r: Homework, notes: string) => apiClient.put<Homework>(`/teacher/assignments/${r.id}/cancel`, { version: r.version, notes }),
  submit: (id: number, answer: string, fileId: string | undefined, version: number) => apiClient.post<Submission>(`/student/assignments/${id}/submit`, { answer, fileId, version }),
  submissions: (id: number) => apiClient.get<Submission[]>(`/teacher/assignments/${id}/submissions`),
  assignmentRoster: (id: number) => apiClient.get<AssignmentStudent[]>(`/teacher/assignments/${id}/roster`),
  grade: (s: Submission, grade: number, feedback: string) => apiClient.put<Submission>(`/teacher/submissions/${s.id}/grade`, { version: s.version, grade, feedback }),
  comments: (studentId: number, termId: number) => apiClient.get<TeacherComment[]>('/teacher/comments', { params: { studentId, termId } }),
  saveComment: (r: Omit<TeacherComment, 'id' | 'studentName' | 'authorId' | 'updatedAt'>, id?: number) => id ? apiClient.put<TeacherComment>(`/teacher/comments/${id}`, r) : apiClient.post<TeacherComment>('/teacher/comments', r),
  questions: (scope: LearningScope, page: number) => apiClient.getPaginated<Question>('/teacher/questions', { params: { ...scope, page, size: 100 } }),
  saveQuestion: (r: LearningScope & Omit<Question, 'id'>, id?: number) => id ? apiClient.put<Question>(`/teacher/questions/${id}`, r) : apiClient.post<Question>('/teacher/questions', r),
  roster: (scope: LearningScope) => apiClient.get<Array<{ id: number; studentCode: string; fullName: string }>>('/teacher/learning-roster', { params: { ...scope } }),
  createRoom: (scope: LearningScope, questionIds: number[], secondsPerQuestion: number) => apiClient.post<QuizRoom>('/teacher/games', { ...scope, questionIds, secondsPerQuestion }),
  rooms: (page: number) => apiClient.getPaginated<QuizRoom>('/teacher/games', { params: { page } }),
  room: (id: number) => apiClient.get<QuizRoom>(`/games/${id}`),
  join: (pin: string) => apiClient.post<QuizRoom>('/student/games/join', { pin }),
  next: (r: QuizRoom, cancel = false) => apiClient.put<QuizRoom>(`/teacher/games/${r.id}/${cancel ? 'cancel' : 'next'}`, { version: r.version, notes: cancel ? 'Giáo viên kết thúc phòng' : 'Chuyển câu hỏi' }),
  answer: (r: QuizRoom, answerIndex: number) => apiClient.post<QuizRoom>(`/student/games/${r.id}/answer`, { questionIndex: r.currentIndex, answerIndex }),
};
