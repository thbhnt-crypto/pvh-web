export interface CounselorDto {
  id: number;
  fullName: string;
}

export interface CounselingAppointmentDto {
  id: number;
  yearId: number;
  studentId: number;
  studentName: string;
  classId: number;
  className: string;
  counselorId: number;
  counselorName: string;
  startsAt: string;
  endsAt: string;
  location: string;
  status: 'BOOKED' | 'COMPLETED' | 'CANCELLED' | string;
  statusLabel: string;
  version: number;
}

export interface CounselingSessionRecordDto {
  appointmentId: number;
  notes: string;
  followUp: string | null;
  recordedAt: string;
  recordedBy: number;
}

export interface CounselingSummaryDto {
  total: number;
  booked: number;
  completed: number;
  cancelled: number;
}

export interface CounselingListData {
  items: CounselingAppointmentDto[];
  summary: CounselingSummaryDto;
}

export interface BookCounselingRequest {
  yearId: number;
  studentId: number;
  counselorId: number;
  startsAt: string;
  endsAt: string;
  location: string;
}

export interface SaveCounselingRecordRequest {
  version: number;
  notes: string;
  followUp?: string;
}
