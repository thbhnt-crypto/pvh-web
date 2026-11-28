# Báo cáo Hoàn thành AGY-M9 (4 Phân hệ M9-A, M9-B, M9-C, M9-D)

- **Phụ trách:** Antigravity (`AGY` — Frontend & E2E)
- **Nhánh:** `agy/work` (nối trên bản chính `master@3cc8f3a` — `V1..V49`, backend M9/M11/M12 đều chạy sống tại `:8080`)
- **Ngày nghiệm thu:** 28/11/2026

## 1. Phạm vi triển khai & Khớp hợp đồng Backend thật

| Phân hệ | Đường dẫn UI | Đầu nối Backend thật (0 fallback mock) | Vai trò chính |
|---|---|---|---|
| **M9-A · Y tế học đường** | `/portal/y-te/*` (`frontend/src/features/y-te/`) | `/api/v1/health/{records,students/{id},classes/{id}/alerts,me,visits,checkups,stats}` (`HealthController`) | Y tế (`0051`), BGH (`0043`), GVCN (`0033`, chỉ xem cảnh báo dị ứng — bị `403` bệnh án chi tiết), PH (`guardian_0337`), HS (`student_0338`); Thủ thư (`0049`) bị chặn lịch sự |
| **M9-B · Khoản thu mô phỏng nội bộ** | `/portal/khoan-thu/*` (`frontend/src/features/khoan-thu/`) | `/api/v1/fees/{categories,exemptions,invoices,invoices/{id}/payments,invoices/{id}/receipt,me,stats,export.xlsx}` (`FeeController`) | Kế toán (`0050`), BGH (`0043`), GVCN (`0033`), PH (`guardian_0337`), HS (`student_0338`). Banner NQ `217/2025/QH15` (học phí 0 ₫, BHYT 884.520 ₫), chỉ ghi nhận thủ công, biên lai A5 `<iframe srcDoc>` thoát HTML chống XSS, xuất `.xlsx` thật |
| **M9-C · Cơ sở vật chất & Thiết bị** | `/portal/co-so-vat-chat/*` (`frontend/src/features/csvc/`) | `/api/v1/facilities/{rooms,assets,bookings,maintenance,inventories,inventories/{id},inventories/{id}/items,inventories/{id}/finalize,stats}` (`FacilityController`) | Văn phòng (`0047`), Giáo viên (`0001`), BGH (`0043`), Giáo vụ; Học sinh (`student_0338`) bị chặn lịch sự. Kiểm trùng lịch đặt phòng trả `409 FACILITY_BOOKING_CONFLICT` tiếng Việt rõ ràng; quy trình báo hỏng 3 bước; kiểm kê cuối năm |
| **M9-D · Thông báo phụ huynh đa kênh** | `/portal/thong-bao` (`frontend/src/features/thong-bao/`) + `NotificationBell` | `/api/v1/notifications/{me,unread-count,preferences,send,deliveries,stats}` (`MultichannelNotificationController`) | PH (`guardian_0337` — `IN_APP` luôn bật & khóa, bật/tắt SMS/Zalo giả lập lưu bền vững PostgreSQL), GVCN (`0033` — hàng đợi & nhật ký gửi kèm ghi chú giả lập minh bạch), BGH (`0043` — thống kê gửi/đọc), HS (`student_0338`) |

### Nối cổng nội bộ & sửa lỗi thực tế phát hiện trong kiểm thử
- Nối lazy routes trong `frontend/src/App.tsx`, menu vai trò & breadcrumb trong `frontend/src/components/layout/DashboardLayout.tsx` (giữ nguyên không sửa `portalMenuAccess.ts`), bọc `NotificationsPage` trong `frontend/src/pages/portal/NotificationsPage.tsx`, thêm spec vào `frontend/playwright.pvh.config.ts`.
- Truyền chủ động `academicYearId` trong `GuardianFeeLookupPanel.tsx` và `AnnualInventoryPanel.tsx` (`FacilitiesPage.tsx`).
- Khắc phục lỗi `useEffect` reset biểu mẫu khi `rooms` tải bất đồng bộ trong `BookingRequestModal.tsx` và `DamageTicketModals.tsx`; bổ sung `showSearch` cho hộp chọn phòng chức năng để tìm nhanh trong 16 phòng.

## 2. Kết quả kiểm chứng tự động (Đơn luồng — 100% ĐẠT)

| Hạng mục | Lệnh kiểm tra | Kết quả |
|---|---|---|
| **Lint (`oxlint`)** | `npx oxlint` trên toàn bộ mã M9 + wiring + 4 spec E2E | **0 cảnh báo, 0 lỗi** |
| **Build (`tsc -b && vite build`)** | `npm run build` | **PASS (`1.72s`, exit 0)** |
| **Vitest (Đơn vị & Phân quyền)** | `yTe.test.tsx`, `khoanThu.test.tsx`, `csvc.test.tsx`, `thongBao.test.tsx`, `menuRoleMatrix.test.tsx` | **25/25 PASS** (`5+5+5+5+5`) |
| **Playwright E2E thật (`:5179 → :8080`)** | `npx playwright test --config=playwright.pvh.config.ts --project=msedge-desktop --workers=1 e2e/pvh-m9-{yte,khoanthu,csvc,thongbao}.spec.ts` | **13/13 PASS** (`csvc` 4/4, `khoan-thu` 3/3, `thong-bao` 3/3, `y-te` 3/3) |

## 3. Kiểm chứng sạch dữ liệu mẫu & Bằng chứng ảnh (28 PNG)

- **0 rác CSDL demo sau E2E:**
  - `pvh-m9-yte.spec.ts`, `pvh-m9-khoanthu.spec.ts`: chỉ đọc, lọc, kiểm `403`, tải & giải mã `.xlsx` bằng `readXlsxWorkbook`, mở/đóng hộp thoại không tạo bản ghi mới.
  - `pvh-m9-csvc.spec.ts`: kích hoạt kiểm trùng lịch thật trả `409` (backend từ chối, không ghi DB) + mở/đóng biểu mẫu kiểm tra trường tiếng Việt.
  - `pvh-m9-thongbao.spec.ts`: chụp snapshot `GET /api/v1/notifications/preferences` của `demo_school_guardian_0337`, đổi & kiểm tra lưu bền vững qua `reload`, sau đó khôi phục nguyên trạng 100% trong `test.afterAll`.
- **0 mã thô tiếng Anh / 0 tràn ngang di động `390×844` / 0 lỗi console & 5xx:** được kiểm soát tự động bằng `attachEvidenceGuards(page)` + `evidence(...)`.
- **Thư mục bằng chứng:** `docs/coordination/2026-11-27/evidence/m9/` (**28 ảnh PNG**, đầy đủ `YT-01..YT-05`, `KTHU-01..KTHU-05`, `CSVC-01..CSVC-05`, `TBPH-01..TBPH-04`, kèm 4 ảnh di động `390px`).
