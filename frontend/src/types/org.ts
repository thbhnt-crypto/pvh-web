/**
 * Organization & Department Management Types
 * Strictly aligned with M02-SHARED-CONTRACT.md Section 'Organization'
 */

export type DepartmentType = 'ADMINISTRATIVE' | 'ACADEMIC';

export type MemberRoleInDept = 'HEAD' | 'DEPUTY' | 'MEMBER';

export interface Department {
  id: string;
  code: string;
  name: string;
  type: DepartmentType;
  leaderId?: number | null;
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
}

export interface DepartmentMember {
  userId: number;
  fullName?: string;
  roleInDept: MemberRoleInDept;
}

export interface SaveDepartmentRequest {
  code: string;
  name: string;
  type: DepartmentType;
  leaderId?: number | null;
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
}

export interface UpdateDepartmentMembersRequest {
  members: Array<{
    userId: number;
    roleInDept: MemberRoleInDept;
  }>;
}
