export interface StaffSubstitutionDto {
  id: number;
  leaveRequestId: number;
  lessonDate: string;
  session: string;
  sessionLabel: string;
  periodNo: number;
  classId: number;
  className: string;
  subjectId: string;
  subjectName: string;
  originalTeacherId: number;
  originalTeacherName: string;
  substituteTeacherId: number;
  substituteTeacherName: string;
  lessonLogId: number | null;
  status: string;
  statusLabel: string;
  note: string | null;
  createdAt: string;
}

export interface StaffLeaveDto {
  id: number;
  teacherId: number;
  teacherName: string;
  departmentId: string | null;
  departmentName: string | null;
  leaveType: 'SICK' | 'PERSONAL' | 'OFFICIAL_DUTY' | 'MATERNITY' | 'OTHER' | string;
  leaveTypeLabel: string;
  fromDate: string;
  toDate: string;
  session: 'MORNING' | 'AFTERNOON' | 'ALL_DAY' | string;
  sessionLabel: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  statusLabel: string;
  reviewerId: number | null;
  reviewerName: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  substitutionCount: number;
  version: number;
  createdAt: string;
  substitutions: StaffSubstitutionDto[];
}

export interface StaffLeaveSummaryDto {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  assignedSubstitutions: number;
}

export interface StaffLeaveListData {
  items: StaffLeaveDto[];
  summary: StaffLeaveSummaryDto;
}

export interface CreateStaffLeaveRequest {
  leaveType: string;
  fromDate: string;
  toDate: string;
  session: string;
  reason: string;
}

export interface SubstituteCandidateDto {
  teacherId: number;
  teacherName: string;
  subjectId: string;
  priorSubCount: number;
  available: boolean;
}

export interface ImpactedLessonSuggestionDto {
  lessonDate: string;
  dayOfWeek: number;
  session: string;
  sessionLabel: string;
  periodNo: number;
  classId: number;
  className: string;
  subjectId: string;
  subjectName: string;
  alreadyAssigned: boolean;
  assignedSubstituteId: number | null;
  assignedSubstituteName: string | null;
  candidates: SubstituteCandidateDto[];
}

export interface AssignSubstitutionRequest {
  lessonDate: string;
  session: string;
  periodNo: number;
  classId: number;
  subjectId: string;
  substituteTeacherId: number;
  note?: string;
}
