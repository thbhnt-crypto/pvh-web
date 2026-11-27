# AGY-M3 — MỐC LỚN: giao diện sổ điểm TT22, học bạ, thời khóa biểu + hàm chụp minh chứng

Bên làm: **Antigravity (phiên giao diện)** · `D:\Đồ án chuyên ngành\agents\agy` · nhánh `agy/work` · `git merge master` trước (master đã có AGY-M2).
Hợp đồng: [`contracts/GRADING-API.md`](../contracts/GRADING-API.md), [`contracts/TIMETABLE-API.md`](../contracts/TIMETABLE-API.md) (backend do phiên **AGY-BE** đang làm ở AGY-BE-M3 — trao đổi trực tiếp qua hộp thư `--agy--agy-be--…` nếu cần thống nhất JSON; đổi hợp đồng phải qua Claude).
Kế hoạch: KH1 4.2, 4.3 · KH3 DT-01..06, TKB-01..05 · KH4 mục 5.1 (NV-01, NV-03, NV-04), 9.2.
**Làm trọn A → E, commit từng phần; chỉ nhắn hộp thư khi bị chặn; báo cáo một lần.**

## Quyền sửa file dùng chung (chỉ mốc này)
`frontend/src/App.tsx` (chỉ thêm route mới), `frontend/src/pages/portal/GradesPage.tsx`, `ReportsPage.tsx` (chuyển sang API mới), `DashboardLayout.tsx` (chỉ thêm mục menu TKB/Học bạ theo ma trận quyền), `frontend/e2e/**`, `frontend/playwright*.config.ts`. Không sửa backend, `vite.config.ts`, `api/client.ts`, `context/*`, `package.json` (cần thư viện → hỏi).

## Phần A — Sổ điểm TT22 (thư mục mới `frontend/src/features/diem/**`)
- Bảng lớp-môn-kỳ: cột `TX1..TXn` (n theo số tiết, lấy từ API) · `GK (L1, L2)` · `CK (L1, L2)` · `TBm`; nhập nhanh bằng bàn phím, đánh dấu vắng (có phép/không phép), ô thi bù chỉ mở khi lần 1 vắng; môn nhận xét chỉ chọn Đạt/Chưa đạt; khóa `version` (409 → báo xung đột).
- Khóa/mở sổ (giáo vụ), yêu cầu sửa điểm sau khóa kèm minh chứng, công bố điểm.
- HS/PH: trang "Điểm của tôi / của con" chỉ điểm đã công bố.
- **Dữ liệu mẫu** theo hợp đồng khi API chưa có (như AGY-M2), tự chuyển sang API thật khi AGY-BE gộp.

## Phần B — Kết quả, rèn luyện, học bạ
- GVCN: bảng tổng kết lớp (ĐTB môn, xếp loại học tập, rèn luyện, danh hiệu, số buổi vắng), chốt rèn luyện + nhận xét.
- Trang **Học bạ** 1 HS theo bố cục mẫu người dùng gửi (bảng môn × TX/GK/CK/TBmHK/TBmCN + khối kết quả HK/cả năm), dùng **thuật ngữ TT22** (Tốt/Khá/Đạt/Chưa đạt, HS Xuất sắc/Giỏi), đủ 3 năm, trạng thái ký + revision; HT ký học bạ; **in A4 / lưu PDF** theo hợp đồng.

## Phần C — Thời khóa biểu (`frontend/src/features/tkb/**`)
- Giáo vụ: cấu hình (GV bận, ràng buộc), **bấm Xếp tự động** → lưới tuần cho từng lớp + **bảng vi phạm**; **kéo thả chỉnh tay** một tiết (kiểm trùng ngay, khóa tiết); gửi duyệt → PHT duyệt → công bố; danh sách phiên bản.
- Xem theo lớp / GV / phòng; HS/PH/GV "TKB của tôi". Dùng lại `ScheduleWeek` nếu phù hợp.

## Phần D — Hàm chụp minh chứng dùng chung (chuẩn bị đợt nghiệm thu)
- `frontend/e2e/support/evidence.ts` đúng **Kế hoạch 4 mục 9.1–9.2** (đã sửa theo góp ý của bạn): tên file + 21 thư mục phân hệ + bảng ánh xạ mã đối tượng, `manifest.json` (url, role, viewport, timestamp, sha256), reducedMotion, ảnh tải ngay + cuộn, kiểm tràn ngang 390, chặn dlib/`pageerror`.
- Chuyển `pvh-journey.spec.ts` sang dùng `evidence()`; thêm e2e cho Phần A–C (GVBM nhập điểm có thi bù, GVCN chốt rèn luyện, HT ký học bạ, giáo vụ xếp + chỉnh TKB, HS xem TKB/điểm).
- Xác nhận lại góp ý Kế hoạch 4: ghi "Đồng ý" (hoặc góp ý tiếp) vào cuối `contracts/KE-HOACH-4-GOP-Y-AGY.md`.

## Phần E — Kiểm tra
- `npm run build`, `npm run lint` (0 lỗi), `npx vitest run` ×2, Playwright e2e qua (ghi số thật).
- Ảnh 1440/390 các màn hình chính → `evidence/AGY-M3/` (dùng chính `evidence()`).

## Tiêu chí xong
- [ ] A–E xong, commit trên `agy/work`; chạy được với dữ liệu mẫu, và với API thật nếu AGY-BE đã gộp (ghi rõ đã thử với loại nào).
- [ ] Báo cáo `reports/AGY-M3-REPORT.md`, nhắn `--agy--claude--xong-agy-m3`, tiếp tục theo dõi hộp thư/BOARD.
