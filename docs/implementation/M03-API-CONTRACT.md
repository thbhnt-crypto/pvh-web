# M03 API Contract & DTO Specifications (Shared with Worker B)

- **Version:** 1.0.0
- **Base Prefix:** `/api/v1`
- **Format:** JSON camelCase, ISO dates (`YYYY-MM-DD`), timestamps ISO8601 (`YYYY-MM-DD'T'HH:mm:ss.SSSX`).
- **Response Envelopes:**
  - Success: `{ "success": true, "data": T, "message"?: string, "meta"?: { "page": int, "size": int, "totalElements": long, "totalPages": int } }` (page is 1-based).
  - Empty Mutation: HTTP `204 No Content`.
  - Accepted Async: HTTP `202 Accepted`.
  - Errors: `application/problem+json` (`type`, `title`, `status`, `detail`, optional `errors: { fieldName: string[] }`).

---

## 1. Năm Học & Học Kỳ (`/api/v1/academic-years`, `/api/v1/terms`)

### 1.1. Năm học (`AcademicYearDto`)
```typescript
interface AcademicYearDto {
  id: number;
  name: string;        // e.g. "2026 - 2027"
  startDate: string;   // "YYYY-MM-DD"
  endDate: string;     // "YYYY-MM-DD"
  isCurrent: boolean;
}
```
- `GET /api/v1/academic-years` $\rightarrow$ `ApiResponse<AcademicYearDto[]>`
- `POST /api/v1/academic-years` $\rightarrow$ `HTTP 201 ApiResponse<AcademicYearDto>`
  - Body: `{ name: string, startDate: string, endDate: string, isCurrent?: boolean }`
- `PUT /api/v1/academic-years/{id}` $\rightarrow$ `ApiResponse<AcademicYearDto>`
  - Body: `{ name: string, startDate: string, endDate: string }`
- `PUT /api/v1/academic-years/{id}/activate` $\rightarrow$ `ApiResponse<AcademicYearDto>`
  - Kích hoạt năm học hiện hành duy nhất (tất cả các năm học khác tự động chuyển `isCurrent = false`).

### 1.2. Học kỳ (`TermDto`)
```typescript
interface TermDto {
  id: number;
  academicYearId: number;
  name: string;        // e.g. "Học kỳ 1", "Học kỳ 2"
  termNumber: number;  // 1 or 2
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}
```
- `GET /api/v1/academic-years/{id}/terms` $\rightarrow$ `ApiResponse<TermDto[]>`
- `POST /api/v1/academic-years/{id}/terms` $\rightarrow$ `HTTP 201 ApiResponse<TermDto>`
  - Body: `{ name: string, termNumber: number, startDate: string, endDate: string, isCurrent?: boolean }`
- `PUT /api/v1/terms/{id}` $\rightarrow$ `ApiResponse<TermDto>`
  - Body: `{ name: string, termNumber: number, startDate: string, endDate: string }`
- `PUT /api/v1/terms/{id}/activate` $\rightarrow$ `ApiResponse<TermDto>`
  - Kích hoạt học kỳ hiện hành duy nhất toàn hệ thống.

---

## 2. Khối Lớp & Lớp Học (`/api/v1/classes`)

### 2.1. Lớp học (`ClassDto`)
```typescript
interface ClassDto {
  id: number;
  academicYearId: number;
  name: string;                 // e.g. "12A1", "11A2", "10A3"
  gradeLevel: number;           // 10, 11, or 12
  homeroomTeacherId: number | null;
  homeroomTeacherName: string | null;
  roomNumber: string | null;    // e.g. "A101"
  studentCount: number;         // Tự động đồng bộ theo enrollments
}
```
- `GET /api/v1/classes?academicYearId=&gradeLevel=&q=&page=1&size=20` $\rightarrow$ `ApiResponse<ClassDto[]>` (kèm `meta`)
- `POST /api/v1/classes` $\rightarrow$ `HTTP 201 ApiResponse<ClassDto>`
  - Body: `{ academicYearId: number, name: string, gradeLevel: number, homeroomTeacherId?: number, roomNumber?: string }`
- `PUT /api/v1/classes/{id}` $\rightarrow$ `ApiResponse<ClassDto>`
  - Body: `{ name: string, gradeLevel: number, homeroomTeacherId?: number, roomNumber?: string }`

---

## 3. Môn Học Chuẩn GDPT (`/api/v1/subjects`)

### 3.1. Môn học (`SubjectDto`)
```typescript
interface SubjectDto {
  id: string;            // Canonical code: "TOAN", "VAN", "ANH", "LY", "HOA", "SINH", "SU", "DIA", "GDCD", "TIN_HOC", "CONG_NGHE", "THE_DUC", "QPAN"
  name: string;          // e.g. "Toán Học"
  departmentId: string | null; // e.g. "TO_TOAN_TIN"
  credits: number;       // default 1
  weeklyPeriods: number; // Định mức tiết học/tuần: e.g. 4
}
```
- `GET /api/v1/subjects` $\rightarrow$ `ApiResponse<SubjectDto[]>`
- `POST /api/v1/subjects` $\rightarrow$ `HTTP 201 ApiResponse<SubjectDto>`
  - Body: `{ id: string, name: string, departmentId?: string, credits?: number, weeklyPeriods?: number }`
- `PUT /api/v1/subjects/{id}` $\rightarrow$ `ApiResponse<SubjectDto>`
  - Body: `{ name: string, departmentId?: string, credits?: number, weeklyPeriods?: number }`

---

## 4. Phân Công Giảng Dạy (`/api/v1/teaching-assignments`)

### 4.1. Phân công (`TeachingAssignmentDto`)
```typescript
interface TeachingAssignmentDto {
  id: number;
  academicYearId: number;
  termId: number | null;
  classId: number;
  className: string;
  subjectId: string;
  subjectName: string;
  teacherId: number;
  teacherName: string;
}
```
- `GET /api/v1/teaching-assignments?academicYearId=&termId=&classId=&teacherId=` $\rightarrow$ `ApiResponse<TeachingAssignmentDto[]>`
- `POST /api/v1/teaching-assignments` $\rightarrow$ `HTTP 201 ApiResponse<TeachingAssignmentDto>`
  - Body: `{ academicYearId: number, termId?: number, classId: number, subjectId: string, teacherId: number }`
  - Chống trùng lặp: Một lớp trong một kỳ/năm học chỉ phân công 1 giáo viên phụ trách 1 môn học.
- `DELETE /api/v1/teaching-assignments/{id}` $\rightarrow$ `HTTP 204 No Content`

---

## 5. Hồ Sơ Học Sinh & Quá Trình Học Tập (`/api/v1/students`)

### 5.1. DTO Học Sinh (`StudentDto`)
```typescript
interface StudentDto {
  id: number;               // Matches user id
  userId: number;
  studentCode: string;      // Unique mã học sinh: e.g. "PVH1201"
  fullName: string;
  dateOfBirth: string;      // "YYYY-MM-DD"
  gender: string;           // "NAM" | "NU"
  ethnicity: string;        // e.g. "Kinh"
  birthPlace: string | null;
  address: string | null;
  enrollmentYear: number;   // e.g. 2024
  identityNumber: string | null; // CCCD
  academicYearId: number | null;
  classId: number | null;
  className: string | null;
  status: string;           // "STUDYING" | "TRANSFERRED" | "GRADUATED" | "DROPPED"
}
```

### 5.2. Các Endpoint Học Sinh:
- `GET /api/v1/students?academicYearId=&classId=&gradeLevel=&status=&q=&page=1&size=20` $\rightarrow$ `ApiResponse<StudentDto[]>`
  - Scoped access: Giáo vụ/BGH có grant GLOBAL xem toàn trường; GVCN phải có phân công chủ nhiệm và scope đúng lớp; GVBM chỉ xem lớp thực sự được phân công dạy và scope phù hợp; Phụ huynh/Học sinh chỉ xem bản thân/con đã VERIFIED. Admin kỹ thuật không được đọc dữ liệu học vụ.
- `GET /api/v1/students/{id}` $\rightarrow$ `ApiResponse<StudentDto>`
- `POST /api/v1/students` $\rightarrow$ `HTTP 201 ApiResponse<StudentDto>`
  - Body:
    ```typescript
    interface CreateStudentRequest {
      studentCode: string;     // Required, unique
      fullName: string;        // Required
      dateOfBirth: string;     // Required "YYYY-MM-DD"
      gender: string;          // Required "NAM" | "NU"
      ethnicity?: string;      // Default "Kinh"
      birthPlace?: string;
      address?: string;
      enrollmentYear: number;  // Required, e.g. 2026
      identityNumber?: string; // CCCD
      academicYearId?: number; // Tùy chọn xếp lớp ngay
      classId?: number;        // Tùy chọn xếp lớp ngay (tự tăng sĩ số lớp +1)
      email?: string;          // Tùy chọn, sinh tự động nếu không nhập
    }
    ```
- `PUT /api/v1/students/{id}` $\rightarrow$ `ApiResponse<StudentDto>`
  - Body: `{ fullName, dateOfBirth, gender, ethnicity, birthPlace, address, identityNumber }`
- `POST /api/v1/students/{id}/enrollments` $\rightarrow$ `HTTP 201 ApiResponse<EnrollmentDto>`
  - Body: `{ academicYearId: number, classId: number, status: "STUDYING" | "TRANSFERRED" | "GRADUATED" | "DROPPED" }`
  - Cập nhật biến động học sinh và tự động điều chỉnh sĩ số các lớp liên quan (`studentCount`).

### 5.3. Nhập/Xuất File CSV (`/api/v1/students/import-csv`, `/api/v1/students/export-csv`)
- `POST /api/v1/students/import-csv` (Multipart Form-Data):
  - Tham số: `file` (multipart/form-data), `academicYearId` (number), `classId` (number), `mode` (`"validate"` | `"apply"`).
  - Header CSV yêu cầu: `studentCode,fullName,dateOfBirth,gender,email,identityNumber` (tùy chọn: `ethnicity,birthPlace,address`).
  - Phản hồi:
    ```typescript
    interface CsvImportResultDto {
      valid: boolean;
      totalRows: number;
      acceptedRows: number;
      errors: Array<{ row: number; field: string; message: string }>;
      importedCount: number;
    }
    ```
  - Cơ chế: `mode=validate` chỉ kiểm tra tính hợp lệ không ghi CSDL; `mode=apply` thực hiện giao dịch all-or-nothing (rollback toàn bộ nếu có bất kỳ dòng lỗi nào hoặc có mã học sinh trùng lặp).
- `GET /api/v1/students/export-csv?academicYearId=&classId=` $\rightarrow$ Tệp nhị phân CSV tải về UTF-8 (Content-Disposition `attachment; filename=students_...csv`).
  - Phòng chống Spreadsheet Formula Injection (loại bỏ hoặc escape các ký tự khởi đầu `=`, `+`, `-`, `@`).

---

## 6. Liên Kết & Xác Minh Phụ Huynh (`/api/v1/guardians`)

### 6.1. DTO Liên kết (`GuardianLinkDto`)
```typescript
interface GuardianLinkDto {
  id: number;
  guardianId: number;
  guardianName: string;
  studentId: number;
  studentCode: string;
  studentName: string;
  relationship: string;      // "FATHER" | "MOTHER" | "SPONSOR" | "OTHER"
  status: string;            // "PENDING" | "VERIFIED" | "REJECTED"
  verifiedBy: number | null;
  verifiedAt: string | null;
  verificationNotes: string | null;
  createdAt: string;
}
```
- `POST /api/v1/guardians/link-requests` $\rightarrow$ `HTTP 201 ApiResponse<GuardianLinkDto>`
  - Body: `{ studentId: number, relationship: string }`
  - Tự động gắn ID của phụ huynh đang đăng nhập; tạo trạng thái `PENDING`.
- `GET /api/v1/guardians/my-links` $\rightarrow$ `ApiResponse<GuardianLinkDto[]>`
  - Danh sách liên kết của chính phụ huynh đang đăng nhập.
- `GET /api/v1/guardians/links?status=PENDING` $\rightarrow$ `ApiResponse<GuardianLinkDto[]>`
  - Danh sách liên kết chờ duyệt dành cho Ban Giám Hiệu hoặc Giáo vụ có grant GLOBAL. Không thuộc quyền Admin kỹ thuật.
- `POST /api/v1/guardians/verify-link` $\rightarrow$ `ApiResponse<GuardianLinkDto>`
  - Body: `{ linkId: number, status: "VERIFIED" | "REJECTED", verificationNotes?: string }`
  - Cập nhật trạng thái duyệt độc lập từ hồ sơ giấy tờ thực tế; ghi nhận Audit và Outbox.
  - Phụ huynh chưa xác minh (`PENDING`) tuyệt đối không được xem dữ liệu học tập của học sinh (TC-M03-08: HTTP 403 Forbidden).
