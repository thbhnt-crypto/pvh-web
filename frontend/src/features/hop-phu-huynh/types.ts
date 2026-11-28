export interface MeetingParticipantDto {
  id: number;
  studentId: number;
  studentCode: string;
  studentName: string;
  guardianUserId: number | null;
  guardianName: string | null;
  rsvpStatus: string;
  rsvpStatusLabel: string;
  rsvpNote: string | null;
  rsvpAt: string | null;
  attendanceStatus: string;
  attendanceStatusLabel: string;
  attendeeName: string | null;
  attendanceNote: string | null;
}

export interface ParentMeetingDto {
  id: number;
  yearId: number;
  classId: number;
  className: string;
  homeroomTeacherName: string | null;
  phase: 'START_OF_YEAR' | 'MID_TERM_1' | 'END_TERM_1' | 'END_OF_YEAR' | 'SPECIAL' | string;
  phaseLabel: string;
  title: string;
  meetingDate: string;
  startTime: string | null;
  endTime: string | null;
  location: string | null;
  agenda: string | null;
  minutes: string | null;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | string;
  statusLabel: string;
  invitedCount: number;
  rsvpYesCount: number;
  attendedCount: number;
  hasMinutes: boolean;
  myRsvpStatus: string | null;
  myRsvpStatusLabel: string | null;
  invitationsSentAt: string | null;
  version: number;
  participants: MeetingParticipantDto[];
}

export interface ParentMeetingSummaryDto {
  total: number;
  scheduled: number;
  completed: number;
  averageAttendanceRate: number;
}

export interface ParentMeetingListData {
  items: ParentMeetingDto[];
  summary: ParentMeetingSummaryDto;
}

export interface CreateParentMeetingRequest {
  yearId: number;
  classId: number;
  phase: string;
  title: string;
  meetingDate: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  agenda?: string;
}

export interface SendInvitationsResultDto {
  meetingId: number;
  studentsInvited: number;
  notificationsCreated: number;
  skippedDuplicates: number;
  invitationsSentAt: string;
}
