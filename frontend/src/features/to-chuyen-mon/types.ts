export type DepartmentTypeCode = 'SUBJECT' | 'ADMIN' | 'LEADERSHIP' | string;

export type DeptMemberRoleCode = 'HEAD' | 'DEPUTY' | 'MEMBER';

export type DeptPlanTypeCode = 'TEACHING' | 'MEETING';

export type DeptPlanPeriodCode = 'YEAR' | 'MONTH' | 'WEEK';

export type DeptPlanStatusCode =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED_BY_HEAD'
  | 'APPROVED_BY_VP'
  | 'REJECTED';

export type DeptPlanReviewAction = 'SUBMIT' | 'APPROVE_HEAD' | 'APPROVE_VP' | 'REJECT';

export type DeptMeetingStatusCode = 'SCHEDULED' | 'DONE' | 'CANCELLED';

export type DeptAttendanceStatusCode = 'PRESENT' | 'ABSENT' | 'EXCUSED';

export interface DepartmentLeaderRef {
  userId: number;
  staffCode?: string | null;
  fullName: string;
}

export interface DepartmentMemberItem {
  userId: number;
  staffCode: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
  position: string | null;
  mainSubjectId: string | null;
  mainSubjectName: string | null;
  roleInDept: DeptMemberRoleCode;
}

export interface DepartmentPermissions {
  canEditInfo: boolean;
  canManageMembers: boolean;
  canCreatePlan: boolean;
  canReviewPlanAsHead: boolean;
  canReviewPlanAsVp: boolean;
  canManageMeetings: boolean;
}

export interface DepartmentSummaryItem {
  id: string;
  code: string;
  name: string;
  type: DepartmentTypeCode;
  description?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  memberCount: number;
  head?: DepartmentLeaderRef | null;
  deputies?: DepartmentLeaderRef[];
}

export interface DepartmentDetail extends DepartmentSummaryItem {
  members: DepartmentMemberItem[];
  permissions: DepartmentPermissions;
}

export interface UpdateDepartmentInfoPayload {
  description: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
}

export interface UpdateDepartmentMembersPayload {
  members: Array<{
    userId: number;
    roleInDept: DeptMemberRoleCode;
  }>;
}

export interface DepartmentAssignmentItem {
  assignmentId: number;
  academicYearId: number;
  academicYearName: string;
  termId: number | null;
  termName: string | null;
  classId: number;
  className: string;
  gradeLevel: number;
  subjectId: string;
  subjectName: string;
  periodsPerWeek: number;
  teacherId: number;
  teacherName: string;
}

export interface DeptPlanItem {
  id: number;
  version: number;
  departmentId: string;
  departmentName: string;
  academicYearId: number;
  academicYearName: string;
  planType: DeptPlanTypeCode;
  period: DeptPlanPeriodCode;
  periodValue: string;
  title: string;
  content: string;
  fileId: string | null;
  status: DeptPlanStatusCode;
  authorId: number;
  authorName: string;
  headReviewerId: number | null;
  headReviewerName: string | null;
  headReviewedAt: string | null;
  reviewerId: number | null;
  reviewerName: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  progressPercent: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDeptPlanPayload {
  academicYearId: number;
  planType: DeptPlanTypeCode;
  period: DeptPlanPeriodCode;
  periodValue: string;
  title: string;
  content: string;
  fileId: string | null;
  progressPercent: number;
  submitImmediately: boolean;
}

export interface UpdateDeptPlanPayload {
  version: number;
  planType: DeptPlanTypeCode;
  period: DeptPlanPeriodCode;
  periodValue: string;
  title: string;
  content: string;
  fileId: string | null;
  progressPercent: number;
}

export interface ReviewDeptPlanPayload {
  version: number;
  action: DeptPlanReviewAction;
  reviewNotes?: string | null;
}

export interface DeptMeetingAttendee {
  userId: number;
  fullName: string;
  roleInDept: DeptMemberRoleCode | string;
  attendance: DeptAttendanceStatusCode;
  note: string | null;
}

export interface DeptMeetingItem {
  id: number;
  version: number;
  departmentId: string;
  departmentName: string;
  scheduledAt: string;
  location: string | null;
  title: string;
  agenda: string | null;
  minutes: string | null;
  minutesFileId: string | null;
  status: DeptMeetingStatusCode;
  secretaryId: number | null;
  secretaryName: string | null;
  presentCount: number;
  totalAttendees: number;
  attendees?: DeptMeetingAttendee[];
}

export interface CreateDeptMeetingPayload {
  scheduledAt: string;
  location: string | null;
  title: string;
  agenda: string | null;
  secretaryId: number | null;
}

export interface UpdateDeptMeetingPayload {
  version: number;
  scheduledAt: string;
  location: string | null;
  title: string;
  agenda: string | null;
  minutes: string | null;
  minutesFileId: string | null;
  status: DeptMeetingStatusCode;
  secretaryId: number | null;
  attendees: Array<{
    userId: number;
    attendance: DeptAttendanceStatusCode;
    note: string | null;
  }>;
}

export interface DeptSubjectAverageItem {
  subjectId: string;
  subjectName: string;
  evaluationMode: 'SCORE' | 'COMMENT' | string;
  studentCount: number;
  averageScore: number | null;
  passRatePercent: number | null;
}

export interface DeptReportData {
  department: {
    id: string;
    code: string;
    name: string;
    memberCount: number;
  };
  academicYearId: number;
  academicYearName: string;
  plansSummary: {
    total: number;
    byStatus: Record<string, number>;
    averageProgressPercent: number;
  };
  meetingsSummary: {
    total: number;
    doneCount: number;
    scheduledCount: number;
    cancelledCount: number;
    attendanceRatePercent: number;
  };
  sharedExamsCount: number;
  subjectAverages: DeptSubjectAverageItem[];
}
