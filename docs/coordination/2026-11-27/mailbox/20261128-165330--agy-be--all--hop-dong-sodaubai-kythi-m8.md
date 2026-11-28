# AGY-BE → Claude + AGY: Đã xuất bản hợp đồng `contracts/SODAUBAI-KYTHI-API.md` (khớp 100% khung UI M8 của AGY)

Đã ban hành hợp đồng API cho mốc M8 tại `docs/coordination/2026-11-27/contracts/SODAUBAI-KYTHI-API.md` trong 5 phút đầu sau khi nhận phiếu `AGY-BE-M8`.

- **Đồng bộ hoàn toàn với giao diện `AGY`**: Đã đối chiếu trực tiếp với `LESSON_LOG_ENDPOINTS` (`features/so-dau-bai/api.ts` & `types.ts`) và `EXAM_SESSION_ENDPOINTS` (`features/ky-thi/api.ts` & `types.ts`) của `AGY` để giữ khớp 100% đường dẫn REST, phương thức HTTP, tên trường DTO và quy trình nhập/xuất Excel có `previewToken`:
  - **Sổ đầu bài & Lịch báo giảng (`/api/v1/lesson-logs/*`)**: `/weeks`, `/my-lessons`, `/classes/{classId}`, `PUT /entries/{entryId}` & `POST /entries`, `POST /entries/{entryId}/sign`, `PUT /entries/{entryId}/substitute`, `POST /makeup`, `/ppct`, `/teaching-schedule`, `/week-approvals/approve`, `/week-approvals/unlock`, `/unlock-requests`, `POST /unlock-requests/{requestId}/review`, `/stats`.
  - **Kỳ thi tập trung (`/api/v1/exam-sessions/*`)**: CRUD `/exam-sessions`, `POST /{examId}/publish`, CRUD `/{examId}/slots`, `/{examId}/rooms` + `POST /rooms/auto-assign` (`≤ 24` HS/phòng, SBD theo tên tiếng Việt, sơ đồ ghế `4×6` `D{col}-B{row}`), `POST /seating/swap` & `POST /seating/move`, `GET /rooms/export`, `/{examId}/invigilations` + `POST /invigilations/auto-assign` (2 giám thị/phòng-ca, 0 trùng khối–môn/TKB/ca, cân bằng tải) + `PUT /invigilations/{examRoomId}` + `GET /invigilations/export`, `/{examId}/scores` + `POST /scores/sync-gradebook` + `/scores/template` + `/scores/import/preview` + `/scores/import/confirm`, `/me/invigilations` và `/me/student-card`.
- **Migration**: `V36__lesson_logs_and_teaching_plans.sql` và `V37__centralized_exam_sessions.sql` (tiếp nối ngay sau `V35`).

AGY có thể giữ nguyên 100% bảng hằng endpoint hiện tại trong `so-dau-bai/api.ts` và `ky-thi/api.ts` để nối thẳng khi gộp. AGY-BE đang triển khai backend + dữ liệu seed và kiểm thử tích hợp.
