export interface AcademicYear { id: number; name: string; startDate: string; endDate: string; isCurrent: boolean }
export interface Term extends AcademicYear { academicYearId: number; termNumber: number }
export interface SchoolClass { id: number; academicYearId: number; name: string; gradeLevel: number; homeroomTeacherId: number | null; homeroomTeacherName: string | null; roomNumber: string | null; studentCount: number }
export interface Subject { id: string; name: string; departmentId: string | null; credits: number; weeklyPeriods: number }
export interface Teacher { id: number; fullName: string }
export interface Assignment { id: number; academicYearId: number; termId: number | null; classId: number; className: string; subjectId: string; subjectName: string; teacherId: number; teacherName: string }
export interface Student { id: number; userId: number; studentCode: string; fullName: string; dateOfBirth: string; gender: string; ethnicity: string; birthPlace: string | null; address: string | null; enrollmentYear: number; identityNumber: string | null; academicYearId: number | null; classId: number | null; className: string | null; status: string }
export interface StudentInput { studentCode: string; fullName: string; dateOfBirth: string; gender: string; ethnicity?: string; birthPlace?: string; address?: string; enrollmentYear: number; identityNumber?: string; academicYearId?: number; classId?: number; email?: string }
export interface GuardianLink { id: number; guardianId: number; guardianName: string; studentId: number; studentCode: string | null; studentName: string | null; relationship: string; status: string; verifiedBy: number | null; verifiedAt: string | null; verificationNotes: string | null; createdAt: string }
export interface CsvResult { valid: boolean; totalRows: number; acceptedRows: number; importedCount: number; errors: Array<{ row: number; field: string; message: string }> }
