export interface ClubDto {
  id: number;
  yearId: number;
  name: string;
  description: string | null;
  leaderId: number;
  leaderName: string;
  scheduleText: string;
  status: 'OPEN' | 'CLOSED' | string;
  statusLabel: string;
  capacity: number;
  memberCount: number;
  joined: boolean;
  version: number;
}

export interface ClubMeetingDto {
  id: number;
  title: string;
  startsAt: string;
  endsAt: string;
  location: string;
  version: number;
}

export interface ClubDetailDto {
  club: ClubDto;
  meetings: ClubMeetingDto[];
}

export interface ClubAttendanceItemDto {
  studentId: number;
  studentName: string;
  status: 'PRESENT' | 'ABSENT' | 'EXCUSED' | 'NOT_RECORDED' | string;
  statusLabel: string;
}

export interface ClubAttendanceDto {
  meeting: ClubMeetingDto;
  items: ClubAttendanceItemDto[];
}

export interface PupilClubsDto {
  studentId: number;
  studentName: string;
  clubNames: string[];
}

export interface ClubSummaryDto {
  clubs: number;
  open: number;
  activeMemberships: number;
  meetings: number;
}

export interface ClubListData {
  items: ClubDto[];
  summary: ClubSummaryDto;
}

export interface CreateClubRequest {
  yearId: number;
  name: string;
  description?: string;
  leaderId: number;
  scheduleText: string;
  capacity: number;
  status: 'OPEN' | 'CLOSED';
}

export interface CreateClubMeetingRequest {
  title: string;
  startsAt: string;
  endsAt: string;
  location: string;
}
