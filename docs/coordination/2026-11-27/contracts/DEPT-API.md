# AGY-BE-M4 · Hợp đồng API Tổ chuyên môn & Khen thưởng / Kỷ luật học sinh

Dùng chung cho **AGY-BE-M4** (backend) và **AGY-M4** (giao diện Phần B, C).
Bảng dữ liệu: Kế hoạch 2 mục **V31** (`student_rewards`, `student_disciplines`) và **V32** (`departments`, `department_members`, `dept_plans`, `dept_meetings`, `dept_meeting_attendees`). Phân quyền: Kế hoạch 1 mục 2.3 & Kế hoạch 3 mục `PQ-03`, `TCM-01..04`.

## Quy ước chung
- Tiền tố: `/api/v1`, yêu cầu đăng nhập phiên Spring (`SESSIONID`). Các thao tác ghi (`POST`, `PUT`, `DELETE`) yêu cầu CSRF (`X-XSRF-TOKEN`).
- Phản hồi thành công bọc chuẩn `{ "success": true, "data": ..., "meta"?: { "page", "size", "totalElements", "totalPages" } }`.
- Lỗi trả chuẩn `ProblemDetail` (`400` dữ liệu không hợp lệ, `403` sai phạm vi/quyền, `404` không tìm thấy, `409` xung đột `version` hoặc trạng thái).
- Ngày định dạng `YYYY-MM-DD`, thời điểm ISO-8601 (`TIMESTAMPTZ`).

---

## 1. Tổ chuyên môn & thành viên (`V32`)

Danh mục 8 tổ chuyên môn (`type = "SUBJECT"`):
`TO_TOAN` (Tổ Toán) · `TO_VAN` (Tổ Ngữ văn) · `TO_NGOAI_NGU` (Tổ Ngoại ngữ) · `TO_TIN_HOC` (Tổ Tin học) · `TO_LY_CONG_NGHE` (Tổ Vật lí – Công nghệ) · `TO_HOA_SINH` (Tổ Hóa – Sinh) · `TO_SU_DIA_KTPL` (Tổ Sử – Địa – GDKT&PL) · `TO_GDTC_GDQP` (Tổ GDTC – GDQP-AN), cùng 3 bộ phận hành chính/lãnh đạo: `VAN_PHONG`, `GIAM_THI`, `BGH`.

| Method & Path | Quyền | Ý nghĩa |
|---|---|---|
| `GET /departments?type=` | BGH (`hieu_truong`, `pho_hieu_truong`, `principal`), `giao_vu`, `admin` thấy toàn trường; `to_truong`, `to_pho`, GV/nhân viên chỉ thấy tổ mình thuộc về | Danh sách tổ chuyên môn / bộ phận đang hoạt động |
| `GET /departments/{deptId}` | BGH, `giao_vu`, `admin`, hoặc thành viên của chính `deptId` (tổ khác → `403`) | Chi tiết tổ, thành viên (`HEAD`/`DEPUTY`/`MEMBER`) và cờ `permissions` |
| `PUT /departments/{deptId}` | BGH, `admin`, hoặc `HEAD` (`to_truong`) của chính `deptId` | Cập nhật mô tả, email, điện thoại liên hệ của tổ |
| `PUT /departments/{deptId}/members` | BGH, `giao_vu`, `admin` | Cập nhật danh sách thành viên và vai trò `HEAD` / `DEPUTY` / `MEMBER` (mỗi GV thuộc đúng 1 tổ CM, tối đa 1 `HEAD`/tổ) |
| `GET /departments/{deptId}/assignments?academicYearId=&termId=` | Như `GET /departments/{deptId}` | Danh sách phân công giảng dạy của các GV thuộc tổ trong năm/học kỳ |

### Hình dạng `GET /departments/{deptId}`
```json
{
  "id": "TO_TOAN",
  "code": "TO_TOAN",
  "name": "Tổ Toán",
  "type": "SUBJECT",
  "description": "Tổ chuyên môn Toán THPT",
  "contactEmail": "totoan@demo.example.test",
  "contactPhone": "0001000001",
  "memberCount": 6,
  "head": { "userId": 101, "staffCode": "GV-0001", "fullName": "Nguyễn Văn A" },
  "deputies": [ { "userId": 102, "staffCode": "GV-0002", "fullName": "Trần Thị B" } ],
  "members": [
    {
      "userId": 101,
      "staffCode": "GV-0001",
      "fullName": "Nguyễn Văn A",
      "email": "demo_school_staff_0001@demo.example.test",
      "phone": "00•••••001",
      "position": "TO_TRUONG",
      "mainSubjectId": "TOAN",
      "mainSubjectName": "Toán",
      "roleInDept": "HEAD"
    }
  ],
  "permissions": {
    "canEditInfo": true,
    "canManageMembers": false,
    "canCreatePlan": true,
    "canReviewPlanAsHead": true,
    "canReviewPlanAsVp": false,
    "canManageMeetings": true
  }
}
```

### Hình dạng `GET /departments/{deptId}/assignments`
```json
[
  {
    "assignmentId": 501,
    "academicYearId": 3,
    "academicYearName": "DEMO 2026–2027",
    "termId": 5,
    "termName": "HK1 2026–2027",
    "classId": 25,
    "className": "10A1",
    "gradeLevel": 10,
    "subjectId": "TOAN",
    "subjectName": "Toán",
    "periodsPerWeek": 3,
    "teacherId": 101,
    "teacherName": "Nguyễn Văn A"
  }
]
```

---

## 2. Kế hoạch giảng dạy & kế hoạch sinh hoạt tổ (`dept_plans`)

Luồng trạng thái:
`DRAFT` → (`SUBMIT`) → `SUBMITTED` → (`APPROVE_HEAD`) → `APPROVED_BY_HEAD` → (`APPROVE_VP`) → `APPROVED_BY_VP`.
- **Quy tắc chống tự duyệt (góp ý Claude 28/11):** Tổ trưởng (`HEAD`) **không được tự `APPROVE_HEAD` kế hoạch do chính mình soạn**. Khi chính `HEAD` soạn kế hoạch và bấm gửi (`SUBMIT` hoặc `submitImmediately=true`), kế hoạch chuyển thẳng sang `APPROVED_BY_HEAD` để trình Phó Hiệu trưởng / Hiệu trưởng duyệt (`APPROVE_VP`) (hoặc nếu đang ở `SUBMITTED` thì do Tổ phó `DEPUTY` duyệt thay, bản thân người soạn gọi `APPROVE_HEAD` sẽ bị chặn `403`).
- Từ `SUBMITTED` hoặc `APPROVED_BY_HEAD` có thể chuyển sang `REJECTED` (`action = "REJECT"`, bắt buộc có `reviewNotes`); người soạn sửa và gửi lại (`REJECTED` → `SUBMITTED`, hoặc `APPROVED_BY_HEAD` nếu người soạn là `HEAD`).

| Method & Path | Quyền | Ý nghĩa |
|---|---|---|
| `GET /departments/{deptId}/plans?academicYearId=&planType=&status=` | Như `GET /departments/{deptId}` | Danh sách kế hoạch của tổ (`planType`: `TEACHING` \| `MEETING`) |
| `POST /departments/{deptId}/plans` | Thành viên của `deptId` (`GV`, `to_pho`, `to_truong`) | Tạo kế hoạch ở trạng thái `DRAFT` (hoặc gửi luôn nếu `submitImmediately=true`) |
| `GET /departments/{deptId}/plans/{planId}` | Như `GET /departments/{deptId}` | Chi tiết một kế hoạch |
| `PUT /departments/{deptId}/plans/{planId}` | Tác giả (khi `DRAFT` hoặc `REJECTED`) hoặc `HEAD`/`DEPUTY` của `deptId`; riêng cập nhật `progressPercent` cho phép tác giả/`HEAD`/`DEPUTY` cả sau khi duyệt | Cập nhật nội dung/tệp/tiến độ kế hoạch (kiểm tra `version`) |
| `POST /departments/{deptId}/plans/{planId}/review` | `SUBMIT`: tác giả hoặc `HEAD`/`DEPUTY` cùng tổ; `APPROVE_HEAD`: `HEAD` (`to_truong`) đúng `deptId`; `APPROVE_VP`: `pho_hieu_truong`/`hieu_truong`/`principal`; `REJECT`: `HEAD`/`DEPUTY` đúng tổ (khi `SUBMITTED`) hoặc BGH (khi `SUBMITTED`/`APPROVED_BY_HEAD`) | Chuyển trạng thái kế hoạch (kiểm tra `version`, `REJECT` bắt buộc `reviewNotes`) |

### Payload tạo / sửa & hình dạng `DeptPlanDto`
- `POST /departments/{deptId}/plans`:
  `{ "academicYearId": 3, "planType": "TEACHING" | "MEETING", "period": "YEAR" | "MONTH" | "WEEK", "periodValue": "2026-2027" | "2026-10", "title": "...", "content": "...", "fileId": null, "progressPercent": 0, "submitImmediately": false }`
- `PUT /departments/{deptId}/plans/{planId}`:
  `{ "version": 0, "planType": "TEACHING", "period": "MONTH", "periodValue": "2026-10", "title": "...", "content": "...", "fileId": null, "progressPercent": 60 }`
- `POST /departments/{deptId}/plans/{planId}/review`:
  `{ "version": 1, "action": "SUBMIT" | "APPROVE_HEAD" | "APPROVE_VP" | "REJECT", "reviewNotes": "..." }`
- Response `DeptPlanDto`:
  ```json
  {
    "id": 12,
    "version": 2,
    "departmentId": "TO_TOAN",
    "departmentName": "Tổ Toán",
    "academicYearId": 3,
    "academicYearName": "DEMO 2026–2027",
    "planType": "TEACHING",
    "period": "YEAR",
    "periodValue": "2026-2027",
    "title": "Kế hoạch dạy học môn Toán năm học 2026–2027",
    "content": "...",
    "fileId": null,
    "status": "APPROVED_BY_HEAD",
    "authorId": 103,
    "authorName": "Lê Văn C",
    "headReviewerId": 101,
    "headReviewerName": "Nguyễn Văn A",
    "headReviewedAt": "2026-09-10T08:30:00Z",
    "reviewerId": 101,
    "reviewerName": "Nguyễn Văn A",
    "reviewedAt": "2026-09-10T08:30:00Z",
    "reviewNotes": "Nhất trí trình BGH phê duyệt",
    "progressPercent": 45,
    "createdAt": "2026-09-06T07:00:00Z",
    "updatedAt": "2026-09-10T08:30:00Z"
  }
  ```

---

## 3. Lịch họp, biên bản & điểm danh dự họp (`dept_meetings`, `dept_meeting_attendees`)

| Method & Path | Quyền | Ý nghĩa |
|---|---|---|
| `GET /departments/{deptId}/meetings?status=` | Như `GET /departments/{deptId}` | Danh sách buổi họp của tổ |
| `POST /departments/{deptId}/meetings` | `HEAD` hoặc `DEPUTY` của `deptId` (hoặc BGH) | Tạo lịch họp mới (`SCHEDULED`), tự khởi tạo danh sách điểm danh cho thành viên tổ |
| `GET /departments/{deptId}/meetings/{meetingId}` | Như `GET /departments/{deptId}` | Chi tiết buổi họp kèm biên bản và danh sách điểm danh `attendees` |
| `PUT /departments/{deptId}/meetings/{meetingId}` | `HEAD`, `DEPUTY` hoặc thư ký (`secretaryId`) của buổi họp đó (trong cùng `deptId`) | Cập nhật lịch, nội dung, biên bản, tệp biên bản, trạng thái (`SCHEDULED` \| `DONE` \| `CANCELLED`) và điểm danh `attendees` |

### Hình dạng `DeptMeetingDto`
```json
{
  "id": 7,
  "version": 1,
  "departmentId": "TO_TOAN",
  "departmentName": "Tổ Toán",
  "scheduledAt": "2026-10-05T14:00:00+07:00",
  "location": "Phòng họp chuyên môn 1",
  "title": "Sinh hoạt chuyên môn tháng 10/2026",
  "agenda": "Thống nhất ma trận kiểm tra giữa kỳ I",
  "minutes": "100% thành viên thống nhất cấu trúc đề...",
  "minutesFileId": null,
  "status": "DONE",
  "secretaryId": 102,
  "secretaryName": "Trần Thị B",
  "presentCount": 5,
  "totalAttendees": 6,
  "attendees": [
    { "userId": 101, "fullName": "Nguyễn Văn A", "roleInDept": "HEAD", "attendance": "PRESENT", "note": null },
    { "userId": 104, "fullName": "Phạm Thị D", "roleInDept": "MEMBER", "attendance": "EXCUSED", "note": "Đi coi thi cấp cụm" }
  ]
}
```
- `POST /departments/{deptId}/meetings`: `{ "scheduledAt": "...", "location": "...", "title": "...", "agenda": "...", "secretaryId": 102 }`.
- `PUT /departments/{deptId}/meetings/{meetingId}`: `{ "version": 0, "scheduledAt": "...", "location": "...", "title": "...", "agenda": "...", "minutes": "...", "minutesFileId": null, "status": "DONE", "secretaryId": 102, "attendees": [{ "userId": 101, "attendance": "PRESENT", "note": null }] }`.

---

## 4. Báo cáo chuyên môn của tổ (`GET /departments/{deptId}/report?academicYearId=`)

Quyền: như `GET /departments/{deptId}`. Nếu bỏ `academicYearId`, mặc định lấy năm học hiện tại (`is_current = true`).

```json
{
  "department": { "id": "TO_TOAN", "code": "TO_TOAN", "name": "Tổ Toán", "memberCount": 6 },
  "academicYearId": 3,
  "academicYearName": "DEMO 2026–2027",
  "plansSummary": {
    "total": 10,
    "byStatus": {
      "DRAFT": 1,
      "SUBMITTED": 1,
      "APPROVED_BY_HEAD": 2,
      "APPROVED_BY_VP": 5,
      "REJECTED": 1
    },
    "averageProgressPercent": 68.5
  },
  "meetingsSummary": {
    "total": 3,
    "doneCount": 2,
    "scheduledCount": 1,
    "cancelledCount": 0,
    "attendanceRatePercent": 91.7
  },
  "sharedExamsCount": 0,
  "subjectAverages": [
    {
      "subjectId": "TOAN",
      "subjectName": "Toán",
      "evaluationMode": "SCORE",
      "studentCount": 504,
      "averageScore": 7.4,
      "passRatePercent": 96.2
    }
  ]
}
```

---

## 5. Khen thưởng & Kỷ luật học sinh (`V31` + tích hợp Hồ sơ HS)

Giữ tương thích hoàn toàn với `contracts/PROFILE-API.md`:
- `GET /profiles/students/{studentId}/rewards` (đã có trong `PROFILE-API.md`): tiếp tục trả `data` là **mảng JSON** (`[]` khi HS chưa có khen thưởng/kỷ luật để không phá vỡ kiểm thử cũ), mỗi phần tử có trường phân biệt `"kind": "REWARD" | "DISCIPLINE"`.
- Bổ sung nhánh đầy đủ có cờ quyền cho giao diện tab Khen thưởng/Kỷ luật (`AGY-M4` Phần C):

| Method & Path | Quyền | Ý nghĩa |
|---|---|---|
| `GET /profiles/students/{studentId}/affairs?academicYearId=` | Như `GET /profiles/students/{studentId}` (BGH, `giao_vu`, `giam_thi` phạm vi trường, GVCN lớp mình, GVBM lớp dạy chỉ đọc, HS chính mình, PH `VERIFIED`) | Trả `{ rewards: [...], disciplines: [...], permissions: { canPropose, canDecide, canRevoke } }` |
| `POST /profiles/students/{studentId}/rewards` | GVCN lớp của HS (tạo đề xuất `PROPOSED`), `giao_vu` hoặc BGH (ghi quyết định `APPROVED` hoặc duyệt đề xuất) | Thêm khen thưởng cho HS |
| `PUT /profiles/students/{studentId}/rewards/{rewardId}` | Người đề xuất (khi `PROPOSED`), `giao_vu` hoặc BGH | Sửa khen thưởng hoặc duyệt đề xuất (`PROPOSED → APPROVED` / `REJECTED`) |
| `DELETE /profiles/students/{studentId}/rewards/{rewardId}` | Người đề xuất (khi `PROPOSED`), `giao_vu` hoặc BGH | Xóa đề xuất nháp hoặc bản ghi nhập nhầm |
| `POST /profiles/students/{studentId}/disciplines` | GVCN lớp của HS / `giam_thi` (đề xuất `PROPOSED`), `giao_vu` hoặc BGH (ghi quyết định `ACTIVE`) | Thêm kỷ luật (`KHIEN_TRACH` \| `CANH_CAO` \| `TAM_DINH_CHI`) |
| `PUT /profiles/students/{studentId}/disciplines/{disciplineId}` | Người đề xuất (khi `PROPOSED`), `giao_vu` hoặc BGH | Sửa nội dung hoặc duyệt đề xuất (`PROPOSED → ACTIVE` / `REJECTED`) |
| `POST /profiles/students/{studentId}/disciplines/{disciplineId}/revoke` | `giao_vu` hoặc BGH (`hieu_truong`, `pho_hieu_truong`, `principal`) | Thu hồi quyết định kỷ luật khi HS tiến bộ (`status = "REVOKED"`, ghi `revokedAt`, `revokeReason`) |

### Hình dạng `GET /profiles/students/{studentId}/affairs`
- Lưu ý phân quyền hiển thị cho HS/PH: HS/PH chỉ thấy các bản ghi đã có quyết định chính thức (`status = "APPROVED"` với khen thưởng, `status IN ("ACTIVE", "REVOKED")` với kỷ luật; ẩn đề xuất nháp `PROPOSED`/`REJECTED`).
```json
{
  "studentId": 337,
  "rewards": [
    {
      "id": 15,
      "kind": "REWARD",
      "studentId": 337,
      "academicYearId": 2,
      "academicYearName": "DEMO-SCHOOL 2025–2026",
      "level": "TRUONG",
      "title": "Học sinh Giỏi năm học 2025–2026",
      "content": "Đạt kết quả học tập Tốt, rèn luyện Tốt",
      "decisionNo": "QĐ-KT-2026-015",
      "decidedAt": "2026-05-28",
      "status": "APPROVED",
      "proposedBy": 105,
      "proposedByName": "Hoàng Thị E",
      "decidedBy": 143,
      "decidedByName": "Nguyễn Văn Hiệu Trưởng"
    }
  ],
  "disciplines": [
    {
      "id": 4,
      "kind": "DISCIPLINE",
      "studentId": 337,
      "academicYearId": 2,
      "academicYearName": "DEMO-SCHOOL 2025–2026",
      "form": "KHIEN_TRACH",
      "reason": "Đi học trễ nhiều lần trong tháng 10",
      "decisionNo": "QĐ-KL-2025-004",
      "decidedAt": "2025-11-02",
      "status": "REVOKED",
      "revokedAt": "2026-03-15",
      "revokeReason": "Đã khắc phục tốt và chấp hành nghiêm nội quy học kỳ II",
      "proposedBy": 105,
      "decidedBy": 143
    }
  ],
  "permissions": {
    "canPropose": true,
    "canDecide": false,
    "canRevoke": false
  }
}
```
### Mã giá trị `V31`
- `level` (khen thưởng): `LOP` Cấp lớp · `TRUONG` Cấp trường · `PHUONG_XA` Cấp phường/xã · `THANH_PHO` Cấp Thành phố · `QUOC_GIA` Cấp Quốc gia.
- `form` (kỷ luật): `KHIEN_TRACH` Khiển trách · `CANH_CAO` Cảnh cáo · `TAM_DINH_CHI` Tạm dừng học ở trường có thời hạn.
