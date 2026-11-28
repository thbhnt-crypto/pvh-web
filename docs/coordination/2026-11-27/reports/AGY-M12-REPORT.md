# Báo cáo Hoàn thành AGY-M12 gọn (8 Phân hệ Vận hành trường — Phần A & Phần B)

- **Phụ trách:** Antigravity (`AGY` — Frontend & E2E)
- **Nhánh:** `agy/work` (nối trên nền `master` đã gộp M9+M11 & backend M12A+M12B chạy sống tại `:8080`)
- **Ngày nghiệm thu:** 28/11/2026

## 1. Phạm vi triển khai & Khớp 100% hợp đồng Backend thật (`VAN-HANH-A-API.md` & `VAN-HANH-B-API.md`)

| Nhóm | Phân hệ | Đường dẫn UI | Đầu nối Backend thật (0 fallback mock) | Kiểm chứng vai trò & nghiệp vụ chính |
|---|---|---|---|---|
| **M12A-1** | **Thi đua nề nếp lớp** | `/portal/thi-dua/*` (`src/features/thi-dua/`) | `/api/v1/emulation/{criteria,entries,weekly-ranking}` (`EmulationController`) | Giám thị (`0052`) xem xếp hạng tuần 12 lớp liên kết điểm Sổ đầu bài A/B/C/D (M8) + Sổ phiếu + Tiêu chí cố định; HS (`0338`) xem lớp mình di động `390×844`; Admin kỹ thuật bị chặn. |
| **M12A-2** | **Văn thư & Lịch công tác tuần** | `/portal/van-thu/*` (`src/features/van-thu/`) | `/api/v1/correspondence/*`, `/api/v1/work-calendar/*` (`CorrespondenceController`) | Văn phòng (`0047`) xem sổ >100 công văn đi/đến, cờ cảnh báo quá hạn, hoàn thành xử lý & Lịch công tác tuần; HS bị chặn `403` cả UI lẫn API. |
| **M12A-3** | **Nghỉ phép GV & Dạy thay** | `/portal/nghi-phep/*` (`src/features/nghi-phep/`) | `/api/v1/staff-leaves/{,id,id/review,id/suggest-substitutes,id/substitutions}` (`StaffLeaveController`) | BGH (`0043`) duyệt 1 cấp, mở Drawer dạy thay & gợi ý GV cùng môn không trùng TKB (đồng bộ M8); Tổ trưởng (`0001`) chỉ xem tổ mình (banner chỉ-xem, không có nút duyệt BGH). |
| **M12A-4** | **Họp phụ huynh** | `/portal/hop-phu-huynh/*` (`src/features/hop-phu-huynh/`) | `/api/v1/parent-meetings/{,id,id/send-invitations,id/rsvp,id/attendance,id/minutes}` (`ParentMeetingController`) | GVCN (`0033`) xem buổi họp, phát giấy mời đa kênh M9, mở Drawer biên bản & danh sách tham dự; PH (`guardian_0337`) xem & RSVP di động `390×844`; Thủ thư (`0049`) bị chặn. |
| **M12B-1** | **Đánh giá GV & BDTX** | `/portal/danh-gia-gv/*` (`src/features/danh-gia-gv/`) | `/api/v1/staff-evaluations/*` (`StaffEvaluationController`) | Hiệu trưởng (`0043`) xem toàn trường, nhãn chuyển tiếp `TT20/2018 → TT30/2026` (đánh giá nội bộ), tiến độ BDTX chuẩn `120 tiết/năm`, `externalReviewRequired` cho phiếu HT; GV (`0033`) chỉ thấy phiếu bản thân (1 dòng); HS bị chặn `403`. |
| **M12B-2** | **Tư vấn tâm lý (Bảo mật)** | `/portal/tu-van-tam-ly/*` (`src/features/tu-van-tam-ly/`) | `/api/v1/counseling/{appointments,counselors,appointments/{id}/record,cancel}` (`CounselingController`) | Cán bộ tư vấn (`0001`) xem lịch tối thiểu & mở hồ sơ chi tiết (ghi audit `COUNSELING_RECORD_READ`, 0 nội dung trong audit); GVCN (`0033`) & HS (`0338`) chỉ thấy lịch tối thiểu và bị **`403`** khi gọi `/record`; PH (`0337`) bị chặn toàn phân hệ. Banner bảo mật `TT18/2025` rõ ràng. |
| **M12B-3** | **Câu lạc bộ học sinh** | `/portal/cau-lac-bo/*` (`src/features/cau-lac-bo/`) | `/api/v1/clubs/{,id,id/membership,id/meetings,attendance,classes/{id}/memberships}` (`ClubController`) | BGH (`0043`) xem đủ 8 CLB + Drawer lịch buổi sinh hoạt & điểm danh; HS (`0338`) xem & đăng ký theo sức chứa di động `390×844`, không lộ danh sách thành viên khác. |
| **M12B-4** | **Báo cáo thống kê gửi Sở** | `/portal/bao-cao-so/*` (`src/features/bao-cao-so/`) | `/api/v1/sdo-reports/periods/{,id,id/lock,id/export.xlsx}` (`SdoReportController`) | BGH (`0043`) xem đủ 4 biểu (`ENROLLMENT`, `LEARNING_CONDUCT`, `STAFF_QUALIFICATIONS`, `FACILITIES` liên kết `rooms + facility_assets` M9) hiển thị 100% tiếng Việt qua `*Label`, tải & kiểm chứng file Excel 4 sheet thật bằng `readXlsxWorkbook`; Thủ thư bị chặn `403`. |

### Nối cổng nội bộ (giữ nguyên toàn bộ file cấm sửa)
- Nối 8 lazy routes trong `frontend/src/App.tsx`, 8 mục menu vai trò + breadcrumb + nhãn vai trò `tu_van_tam_ly` trong `frontend/src/components/layout/DashboardLayout.tsx` (tuyệt đối không sửa `portalMenuAccess.ts`), gom hàm định dạng/xử lý lỗi dùng chung trong `frontend/src/features/van-hanh/opsHelpers.ts`, đăng ký 2 spec vào `frontend/playwright.pvh.config.ts`.

## 2. Kết quả kiểm chứng tự động (Đơn luồng — 100% ĐẠT)

| Hạng mục | Lệnh kiểm tra | Kết quả |
|---|---|---|
| **Lint (`oxlint`)** | `npx oxlint` trên cả 8 phân hệ M12 + `van-hanh` + wiring + 2 spec E2E (38 file) | **0 cảnh báo, 0 lỗi** |
| **Build (`tsc -b && vite build`)** | `npm run build` | **PASS (`3.777` modules, exit 0)** |
| **Vitest (Đơn vị & Phân quyền)** | `src/features/van-hanh/m12Operations.test.tsx` (8) + `src/test/menuRoleMatrix.test.tsx` (5) | **13/13 PASS** |
| **Playwright E2E thật (`:5179 → :8080`)** | `npx playwright test -c playwright.pvh.config.ts e2e/pvh-m12-vanhanh-a.spec.ts e2e/pvh-m12-vanhanh-b.spec.ts --project=msedge-desktop --workers=1` | **8/8 PASS (`1.8m`)** (`vanhanh-a` 4/4, `vanhanh-b` 4/4) |

## 3. Kiểm chứng sạch dữ liệu mẫu & Bằng chứng ảnh (25 PNG)

- **0 rác CSDL demo sau E2E:** Cả 2 kịch bản `pvh-m12-vanhanh-a.spec.ts` và `pvh-m12-vanhanh-b.spec.ts` chạy 100% ở chế độ đọc/lọc/mở Drawer & Modal hồ sơ bảo mật/xuất `.xlsx` 4 sheet thật & giải mã bằng `readXlsxWorkbook`/kiểm chứng `403` phân quyền — không tạo hay ghi đè dữ liệu vào CSDL demo.
- **0 mã thô tiếng Anh / 0 tràn ngang di động `390×844` / 0 lỗi console & 5xx:** được kiểm soát tự động bằng `attachEvidenceGuards(page)` + `evidence(...)`.
- **Thư mục bằng chứng:** `docs/coordination/2026-11-27/evidence/m12/` (**25 ảnh PNG**, phủ đủ `TD-01..03`, `VT-01..03`, `NP-01..03`, `HP-01..03`, `DG-01..03`, `TV2-01..03`, `CLB-01..03`, `BC-01..03`, gồm 4 ảnh di động `390px`).
