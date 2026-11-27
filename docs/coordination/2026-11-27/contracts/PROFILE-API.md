# Hợp đồng API hồ sơ (học sinh, cán bộ) — do Claude chốt

Dùng chung cho **AGY-M2** (giao diện, dựng trước với dữ liệu mẫu) và **CODEX-M2** (backend). Bảng dữ liệu: Kế hoạch 2 mục V26 (hồ sơ HS), V27 (hồ sơ cán bộ). Phân quyền: Kế hoạch 1 mục 2.3.
Mọi API dưới `/api/v1`, cần đăng nhập, trả theo bọc chuẩn của dự án `{ "success": true, "data": …, "meta"?: { page, size, totalElements, totalPages } }`; lỗi theo `ProblemDetail` như các module hiện có. Ngày `YYYY-MM-DD`, thời điểm ISO-8601.

## 1. Học sinh

### `GET /profiles/students?classId=&grade=&q=&status=&page=&size=`
Danh sách theo phạm vi người xem (HS chỉ thấy mình; PH thấy con; GVCN lớp mình; GVBM lớp dạy; giáo vụ/BGH tất cả).
```json
{ "id": 13, "studentCode": "DEMO-HS-001", "moetStudentId": "7900000001", "fullName": "Nguyễn Minh Anh",
  "gender": "FEMALE", "dateOfBirth": "2009-03-14", "className": "12A1", "classId": 1, "status": "STUDYING",
  "photoUrl": "/api/v1/files/…" }
```

### `GET /profiles/students/{id}`
```json
{
  "id": 13, "version": 0, "studentCode": "DEMO-HS-001", "moetStudentId": "7900000001",
  "identity": { "lastName": "Nguyễn", "middleName": "Minh", "firstName": "Anh", "fullName": "Nguyễn Minh Anh",
    "gender": "FEMALE", "dateOfBirth": "2009-03-14", "birthPlace": "TP. Hồ Chí Minh", "ethnicity": "Kinh",
    "religion": "Không", "nationality": "Việt Nam", "hometown": "Xã Bà Điểm, TP. Hồ Chí Minh",
    "identityNumber": "0791•••••123", "photoUrl": null },
  "contact": { "permanentAddress": "…", "currentAddress": "…", "phone": "09•••••456", "personalEmail": "…" },
  "schooling": { "enrollmentYear": 2024, "currentClass": { "id": 1, "name": "12A1", "homeroomTeacher": "Trần Thị B" },
    "combination": { "code": "KHTN1", "name": "Lý – Hóa – Sinh – Tin" },
    "previousSchool": "THCS …", "admissionScore": 38.25, "admissionMethod": "THI_TUYEN",
    "youthUnionJoinedAt": "2025-03-26", "status": "STUDYING",
    "history": [ { "effectiveDate": "2025-09-05", "fromStatus": "STUDYING", "toStatus": "STUDYING",
      "fromClass": "11A2", "toClass": "12A1", "decisionNo": "…", "reason": "Lên lớp" } ] },
  "family": [ { "id": 51, "relation": "FATHER", "fullName": "…", "birthYear": 1980, "occupation": "…", "workplace": "…",
    "phone": "09•••••789", "email": null, "isPrimaryContact": true, "hasAccount": false } ],
  "sensitive": { "policyFlags": ["HO_NGHEO"], "healthInsuranceNo": "HS4•••••", "notesPrivate": null },
  "permissions": { "canEditContact": true, "canEditSchooling": false, "canViewSensitive": false }
}
```
- `sensitive` = **`null`** khi người xem không có quyền (HS/PH/GVBM). Khi có quyền (BGH, giáo vụ, GVCN lớp mình) thì có dữ liệu, và mỗi lần xem được ghi `audit_logs`.
- Các số CCCD/điện thoại trả **đã che** (`•`) trừ khi người xem có quyền sửa; giao diện chỉ hiển thị, không tự che lại.
- `permissions` để giao diện ẩn/hiện nút sửa.
- `version` (cấp ngoài cùng, bắt đầu 0) dùng chung cho cả hai PUT; mỗi PUT trả hồ sơ với `version` mới; sai version → 409.
- `schooling.combination` = `null` cho tới khi có V29 (tổ hợp môn).
- **GVBM xem HS lớp mình dạy:** vẫn trả đủ các nhánh để giao diện hiển thị, nhưng `contact = null`, `family = []`, `sensitive = null`; trong `identity` chỉ giữ họ tên, giới tính, ngày sinh, ảnh — các trường khác (CCCD, nơi sinh, quê quán, dân tộc, tôn giáo…) = `null`. HS/PH nhận dữ liệu đã che như trên.

### `PUT /profiles/students/{id}/contact` — sửa liên lạc (GVCN, giáo vụ)
Thân: `{ "version": 3, "permanentAddress", "currentAddress", "phone", "personalEmail" }` → trả hồ sơ đầy đủ.
### `PUT /profiles/students/{id}/family` — thay danh sách gia đình (GVCN, giáo vụ)
Thân: `{ "version": 3, "members": [ …như trên, không có hasAccount… ] }`.
- `id` của member: có `id` = sửa dòng đó (giữ nguyên liên kết tài khoản `guardian_user_id` nếu là dòng của chính HS này); không có `id` = thêm mới (không tự gán tài khoản). Xóa một dòng **đang liên kết tài khoản** → 409 (phải hủy liên kết bằng thao tác riêng ở mốc sau).
### `GET /profiles/students/{id}/attendance-summary`, `/rewards`, `/library` — các tab phụ; trả mảng rỗng tới khi các mốc sau có dữ liệu.

## 2. Cán bộ, giáo viên, BGH

### `GET /profiles/staff?departmentId=&position=&q=&page=&size=`
```json
{ "userId": 8, "staffCode": "GV-0008", "fullName": "Trần Thị B", "position": "GIAO_VIEN",
  "department": { "id": "TO_TOAN", "name": "Tổ Toán" }, "mainSubject": "Toán", "photoUrl": null }
```
### `GET /profiles/staff/{userId}`
```json
{
  "userId": 8, "staffCode": "GV-0008",
  "identity": { "fullName": "Trần Thị B", "gender": "FEMALE", "dateOfBirth": "1985-07-02", "ethnicity": "Kinh",
    "hometown": "…", "identityNumber": "0791•••••001", "photoUrl": null },
  "contact": { "phone": "09•••••001", "email": "…@demo.example.test", "currentAddress": "…" },
  "job": { "position": "GIAO_VIEN", "department": { "id": "TO_TOAN", "name": "Tổ Toán", "roleInDept": "HEAD" },  // department = null nếu chưa thuộc tổ
    "mainSubject": "Toán", "employmentType": "BIEN_CHE", "professionalRank": "HANG_II",
    "joinedSectorAt": "2008-09-01", "joinedSchoolAt": "2026-08-15" },
  "qualifications": { "degree": "THAC_SI", "major": "Toán học", "trainingInstitution": "ĐH Sư phạm TP.HCM",
    "politicalTheory": "TRUNG_CAP", "partyJoinedAt": "2012-05-19", "foreignLanguageCert": "B2", "itCert": "CNTT cơ bản" },
  "workHistory": [ { "fromDate": "2008-09-01", "toDate": "2026-08-14", "unit": "THPT …", "position": "Giáo viên" } ],
  "rewards": [ { "year": 2025, "title": "Chiến sĩ thi đua cơ sở", "level": "TRUONG", "decisionNo": "…" } ],
  "teaching": [ { "className": "12A1", "subject": "Toán", "termName": "HK1 2026–2027" } ],
  "permissions": { "canEdit": false, "canViewSensitive": false }
}
```
### `GET /profiles/me` — hồ sơ của chính người đăng nhập: `{ "kind": "STUDENT" | "STAFF" | "GUARDIAN", "profile": … }`.
- `STUDENT` → như `GET /profiles/students/{id}`; `STAFF` → như `GET /profiles/staff/{userId}`.
- `GUARDIAN` → `{ "userId": 20, "fullName": "…", "email": "…", "phone": "09•••••789", "children": [ StudentListItem… ] }` — chỉ con có liên kết `VERIFIED`.

## 3. Mã giá trị (hiển thị tiếng Việt ở giao diện)
- `gender`: `MALE` Nam · `FEMALE` Nữ
- `status` HS: `STUDYING` Đang học · `RESERVED` Bảo lưu · `TRANSFERRED_OUT` Chuyển trường · `DROPPED` Thôi học · `GRADUATED` Đã tốt nghiệp
- `relation`: `FATHER` Cha · `MOTHER` Mẹ · `GUARDIAN` Người giám hộ · `OTHER` Khác
- `position`: `HIEU_TRUONG` Hiệu trưởng · `PHO_HIEU_TRUONG` Phó hiệu trưởng · `TO_TRUONG` Tổ trưởng · `TO_PHO` Tổ phó · `GIAO_VIEN` Giáo viên · `NHAN_VIEN` Nhân viên
- `roleInDept`: `HEAD` Tổ trưởng · `DEPUTY` Tổ phó · `MEMBER` Thành viên
- `degree`: `CU_NHAN` Cử nhân · `THAC_SI` Thạc sĩ · `TIEN_SI` Tiến sĩ
- `professionalRank`: `HANG_I` · `HANG_II` · `HANG_III` (GV THPT hạng I/II/III)
- `employmentType`: `BIEN_CHE` Biên chế · `HOP_DONG` Hợp đồng
- `policyFlags`: `CON_THUONG_BINH`, `CON_LIET_SI`, `HO_NGHEO`, `HO_CAN_NGHEO`, `KHUYET_TAT`, `DAN_TOC_THIEU_SO`

Thay đổi hợp đồng: chỉ Claude sửa file này; Codex/AGY đề xuất qua hộp thư.

Lịch sử: 28/11 — bổ sung theo CODEX-M2-Q1 (`version`, `family[].id`, hồ sơ GUARDIAN, `department` null, `combination` null, quy tắc GVBM).
