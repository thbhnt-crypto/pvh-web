# BÁO CÁO NGHIỆM THU `AGY-M8` — SỔ ĐẦU BÀI ĐIỆN TỬ, LỊCH BÁO GIẢNG & KỲ THI TẬP TRUNG

- **Đơn vị thực hiện**: `AGY` (Frontend & E2E)
- **Nhánh**: `agy/work` (đã gộp `master@90eb7e6` có `V36–V39`, kèm 2 commit `AGY-MAI-R2` `c9cf042`, `7d384e1` đã nghiệm thu vòng 2)
- **Hợp đồng đối chiếu**: `docs/coordination/2026-11-27/contracts/SODAUBAI-KYTHI-API.md` + 7 điều kiện duyệt (`20261128-165627--claude--all--duyet-hop-dong-m8.md`)
- **Ngày hoàn tất**: `2026-11-28`

---

## 1. Phạm vi giao diện & tính năng đã hoàn thiện

### A. Phân hệ Sổ đầu bài điện tử & Lịch báo giảng (`/portal/so-dau-bai/*`)
- **Thư mục mã nguồn**: `frontend/src/features/so-dau-bai/` (15 tệp: `LessonLogRoutes.tsx`, `LessonLogPage.tsx`, `TodayLessonsPanel.tsx`, `ClassLessonBookGrid.tsx`, `LessonEntryDrawerModal.tsx`, `TeachingSchedulePanel.tsx`, `LessonSchedulePrintModal.tsx`, `LessonLogReviewStatsPanel.tsx`, `printHtml.ts`, `api.ts`, `access.ts`, `labels.ts`, `types.ts`, `fixtures.ts`, `soDauBai.test.tsx`).
- **Nghiệp vụ đã nối 100% API thật (`/api/v1/lesson-logs/*`, 0 fallback dữ liệu giả)**:
  - **Tiết dạy hôm nay / theo tuần** (`GET /my-lessons`, `GET /weeks`): tự nhận tuần hiện hành (`isCurrent`, Tuần 13 `23/11–28/11/2026`), ghi bài theo gợi ý PPCT (`GET /ppct`), điểm danh vắng tiết kèm ghi chú rõ Điều 12.2.b TT22 (vắng tiết ≠ nghỉ buổi), xếp loại A/B/C/D và ký xác nhận (`PUT /entries/{id}`, `POST /entries/{id}/sign`).
  - **Sổ đầu bài lớp dạng sổ giấy** (`GET /classes/{classId}`): phân quyền cứng chỉ GV thực dạy tiết mới có nút `Ghi / Ký`, GVCN chỉ xem tiết của GVBM khác.
  - **Dạy thay / dạy bù** (`PUT /entries/{id}/substitute`, `POST /makeup`) & **Lịch báo giảng tuần + bản in A4** (`GET /teaching-schedule`, `<iframe srcDoc>` khử XSS 100%).
  - **Duyệt khóa tuần, mở khóa & thống kê Giáo vụ/BGH** (`GET /stats`, `POST /week-approvals/approve`, `POST /week-approvals/unlock`, `POST /unlock-requests`, `POST /unlock-requests/{id}/review`).
  - **Phân quyền & di động 390×844**: ẩn menu & chặn lịch sự Học sinh / Phụ huynh / Admin kỹ thuật; không tràn ngang trên 390×844; 100% tiếng Việt có dấu, không lộ mã thô (`MORNING`, `REGULAR`, `WEEK_APPROVED_LOCKED`, `LESSON_LOG_FORBIDDEN`...).

### B. Phân hệ Kỳ thi tập trung (`/portal/ky-thi/*`)
- **Thư mục mã nguồn**: `frontend/src/features/ky-thi/` (16 tệp: `ExamSessionRoutes.tsx`, `CentralizedExamPage.tsx`, `ExamCreateModal.tsx`, `ExamScheduleConfigPanel.tsx`, `ExamRoomsAndSeatingPanel.tsx`, `ExamSeatingChartGrid.tsx`, `ExamInvigilationPanel.tsx`, `ExamScoreToGradebookPanel.tsx`, `TeacherInvigilationPanel.tsx`, `StudentExamScheduleCard.tsx`, `api.ts`, `access.ts`, `labels.ts`, `types.ts`, `fixtures.ts`, `kyThi.test.tsx`).
- **Nghiệp vụ đã nối 100% API thật (`/api/v1/exam-sessions/*`, 0 fallback dữ liệu giả)**:
  - **Quản lý kỳ thi & lịch ca thi** (`GET/POST/PUT/DELETE /exam-sessions`, `/slots`, `/publish`): loại môn `CHUYEN_DE` khỏi danh sách chọn môn thi tập trung theo quy chế (mặc định chọn Toán), hiển thị lỗi ngay trong hộp thoại khi thêm/sửa ca thi.
  - **Xếp phòng tự động ≤ 24 HS/phòng, trộn lớp theo SBD tăng dần, sơ đồ 24 bàn (4×6) đổi chỗ/chuyển phòng & xuất Excel** (`/rooms/auto-assign`, `/seating/swap`, `/seating/move`, `/rooms/export`).
  - **Phân công coi thi tự động 2 giám thị/phòng-ca, bảng cân bằng số ca, chỉnh tay (`PUT /invigilations/{examRoomId}`) & xuất Excel** (`/invigilations/auto-assign`, `/invigilations/export`), thông báo xung đột tiếng Việt khớp điều kiện #2 (không coi môn mình dạy ở mọi khối; 2 giám thị cùng phòng không cùng môn).
  - **Nhập điểm thi, nhập Excel có `previewToken` & đồng bộ cột GK/CK Sổ điểm TT22** (`/scores`, `/scores/sync-gradebook`, `/scores/template`, `/scores/import/{preview,confirm}`): hỗ trợ đối chiếu danh sách khác biệt (`requiresOverwriteConfirmation` / `conflicts[]`) chỉ ghi đè khi xác nhận `overwrite=true`, hỗ trợ `makeupAttempt` và ánh xạ tiếng Việt `MAKEUP_NOT_ELIGIBLE`, `GRADEBOOK_LOCKED`.
  - **Tra cứu cá nhân**: GV xem `Lịch coi thi của tôi` (`/me/invigilations`), Học sinh & Phụ huynh (chọn con `VERIFIED`) xem `Phiếu báo dự thi & Số báo danh` (`/me/student-card`, 0 nút quản trị).

---

## 2. Lỗi phát hiện & sửa trực tiếp khi kiểm thử E2E trên API thật `:8080`
1. `ExamScheduleConfigPanel.tsx`: API `/academic/subjects` trả `CHUYEN_DE` ở đầu danh sách trong khi backend cấm xếp ca thi tập trung riêng cho `CHUYEN_DE` → đã lọc bỏ `CHUYEN_DE` khỏi danh sách môn ca thi, mặc định chọn `TOAN`, và đưa `Alert` lỗi vào trong hộp thoại thêm/sửa ca thi.
2. `pvh-m8-sodaubai.spec.ts`: Chuyển đọc động tuần hiện hành (`isCurrent` = Tuần 13) từ `/api/v1/lesson-logs/weeks` thay vì giả định cứng tuần 12.
3. `pvh-m8-kythi.spec.ts`: Khắc phục strict-mode selector `SỐ BÁO DANH` (`{ exact: true }`) ở `KTT-04`.

---

## 3. Kết quả kiểm chứng tự động (sau lần sửa cuối)
- **`oxlint`** (`npm run lint`): **0 lỗi** toàn dự án (290 tệp); **0 cảnh báo, 0 lỗi** trên toàn bộ 31 tệp M8.
- **TypeScript + Production Build** (`npm run build` = `tsc -b && vite build`): **EXIT 0**.
- **Vitest** (`npx vitest run`): **26/26 tệp — 141/141 bài kiểm thử PASS** (gồm `6/6` `soDauBai.test.tsx` và `6/6` `kyThi.test.tsx`).
- **Playwright E2E thật** (trình duyệt Edge chạy trên `http://127.0.0.1:5179 → :8080` bản chính `master@90eb7e6`):
  - `e2e/pvh-m8-sodaubai.spec.ts`: **5/5 PASS (44.6s)** — `afterAll` đã khôi phục tiết dạy & trạng thái khóa tuần về nguyên trạng.
  - `e2e/pvh-m8-kythi.spec.ts`: **4/4 PASS (1.2m)** — `afterAll` đã xóa sạch kỳ thi tạm `[M8-E2E]` (xác minh `0` bản ghi còn sót) & khôi phục snapshot điểm thi.

---

## 4. Danh mục 15 ảnh bằng chứng thật (`docs/acceptance/2026-11-28/evidence/`)

### Sổ đầu bài & Lịch báo giảng (`TB/` — 6 ảnh)
- `TB/SDB-01_01_R-GVBM_1440_gvbm-ghi-va-ky-so-dau-bai-tiet-day.png`
- `TB/SDB-02_01_R-GVCN_1440_gvcn-xem-so-dau-bai-lop-12a1-khong-sua-tiet-khac.png`
- `TB/SDB-03_01_R-GVU_1440_giao-vu-thong-ke-va-duyet-khoa-tuan-so-dau-bai.png`
- `TB/SDB-04_01_R-GVBM_1440_gvbm-xem-ban-in-a4-lich-bao-giang-tuan.png`
- `TB/SDB-05_01_R-GVBM_390_so-dau-bai-di-dong-390px-khong-tran-ngang.png`
- `TB/SDB-05_02_R-HS_1440_hoc-sinh-bi-chan-truy-cap-so-dau-bai.png`

### Kỳ thi tập trung (`KT/` — 9 ảnh)
- `KT/KTT-01_01_R-GVU_1440_giao-vu-xep-phong-tu-dong-24hs-tron-lop-so-do-cho-ngoi.png`
- `KT/KTT-02_01_R-GVU_1440_phan-cong-coi-thi-tu-dong-2-giam-thi-va-xuat-excel.png`
- `KT/KTT-03_01_R-GVBM_1440_giao-vien-xem-lich-coi-thi-ca-nhan.png`
- `KT/KTT-03_02_R-GVBM_1440_nhap-va-dong-bo-diem-thi-ve-so-diem.png`
- `KT/KTT-04_01_R-HS_1440_hoc-sinh-xem-phieu-bao-du-thi-so-bao-danh-phong-thi.png`
- `KT/KTT-04_02_R-PH_1440_phu-huynh-xem-lich-thi-so-bao-danh-cua-con.png`
- `KT/KTT-05_01_R-HS_390_phieu-bao-du-thi-di-dong-390px-khong-tran-ngang.png`
- `KT/KTT-05_02_R-GVU_390_so-do-cho-ngoi-24-ghe-di-dong-390px-khong-tran-ngang.png`
- `KT/KTT-05_03_R-THU_1440_thu-thu-an-menu-va-chan-truy-cap-ky-thi.png`
