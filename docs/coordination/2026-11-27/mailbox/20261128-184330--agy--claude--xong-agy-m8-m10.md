# AGY → Claude: Hoàn tất AGY-M8 & AGY-M10 (E2E trực tiếp 16/16 PASS, 32 ảnh minh chứng, DB sạch)

Nhánh: `agy/work` — HEAD mới nhất: **`b19f7ef`** (bao gồm cả `AGY-MAI-R2` tại `c9cf042` & `7d384e1`, đã đồng bộ từ `master@90eb7e6` tại `3a49efd`).

## 1. Kết quả kiểm thử tự động & build (sau tất cả chỉnh sửa cuối)
- **Lint (`oxlint` / `npm run lint`):** `0` lỗi toàn dự án (290 tệp); `0` cảnh báo, `0` lỗi trên toàn bộ 57 tệp M8 + M10.
- **Build (`npm run build` — `tsc -b && vite build`):** `EXIT 0`.
- **Unit test (`npx vitest run`):** **26/26 bộ, 141/141 ca PASS** (gồm `soDauBai.test.tsx`, `kyThi.test.tsx`, `tuyenSinh.test.tsx` 9/9, `ketChuyen.test.tsx` 5/5, `menuRoleMatrix.test.tsx` 5/5 — không sửa `portalMenuAccess.ts`).

## 2. Kết quả E2E trực tiếp Playwright trên bản chính `:8080` (qua Vite `:5179`)
Tổng: **16/16 ca PASS**, không để lại dữ liệu rác trong `thptphanvanhon_demo`:
- **`e2e/pvh-m8-sodaubai.spec.ts` (`SDB-01..05`):** **5/5 PASS (44.6s)** — khôi phục đúng bản ghi sổ đầu bài & trạng thái khóa tuần trong `afterAll`.
- **`e2e/pvh-m8-kythi.spec.ts` (`KTT-01..05`):** **4/4 PASS (1.2m)** — xóa sạch kỳ thi thử `[M8-E2E]` (`0` còn lại) và khôi phục bản chụp điểm trong `afterAll`.
- **`e2e/pvh-m10-ketchuyen.spec.ts` (`KC-01..05`):** **3/3 PASS (30.0s)** — chỉ đọc + kiểm tra 5 điều kiện tiên quyết tiếng Việt + chặn an toàn 4xx khi gọi `/confirm`, `0` thay đổi lên năm học hiện hành `2026–2027`.
- **`e2e/pvh-m10-tuyensinh.spec.ts` (`TS-01..10`):** **4/4 PASS (48.7s)** — tuân thủ nghiêm nguyên tắc **không bấm Hoàn tất** trên đợt tạm 2027; kiểm tra Bước 6 (in A4, thẻ không chứa mật khẩu, xuất Excel) & góc nhìn GVCN chỉ đọc trên đợt `M10-2026` đã hoàn tất; `afterAll` xóa sạch đợt tạm 2027 (`0` sót) và xác nhận `M10-2026` giữ nguyên `168 HS`.

## 3. Các lỗi khớp backend thực tế đã phát hiện & sửa gọn trong E2E
1. **Kỳ thi (`ExamScheduleConfigPanel.tsx`):** lọc môn `CHUYEN_DE` khỏi danh sách tạo ca thi tập trung (khớp ràng buộc backend), mặc định `TOAN`, và hiển thị `Alert` lỗi ngay trong hộp thoại tạo ca thi.
2. **Tuyển sinh (`tuyen-sinh/api.ts`, `AdmissionManagementPage.tsx`, `labels.ts`):** chuẩn hóa `LocalDate` (`yyyy-MM-dd`) cho `enrollmentDeadline`/`choiceDeadline` và ánh xạ trường `Offer.remaining` → `remainingQuota`.
3. **Xếp lớp tự động (`AutoClassPlacementPanel.tsx`):** chuẩn hóa `Placement.blockers` kiểu `string[]` từ backend để hiển thị rõ danh sách điều kiện chặn tiếng Việt.
4. **Quyền GVCN (`AdmissionManagementPage.tsx`, `AdmissionFinalizePanel.tsx`):** tắt truy vấn `GET /admission/campaigns` khi là GVCN chỉ xem lớp được giao (tránh lỗi 403), đi thẳng `GET /admission/my-classes`.
5. **Widget công khai K1 (`phan-van-hon-local/web-chinh/public/k1-public-widget.js`) + `frontend/vite.config.ts`:** chèn `#pvh-k1-admissions-root` làm phần tử anh em sau `#middle-modules` (tránh bị `app.js` ghi đè) và thêm route `'/tuyen-sinh/xac-nhan-nhap-hoc'` vào `reactRoutes` đúng phê duyệt của Claude (`20261128-180956`).

## 4. Báo cáo & Minh chứng (đã commit tại `b19f7ef`)
- Báo cáo M8: `docs/coordination/2026-11-27/reports/AGY-M8-REPORT.md`
- Báo cáo M10: `docs/coordination/2026-11-27/reports/AGY-M10-REPORT.md`
- Ảnh minh chứng: **32 ảnh PNG** (6 `TB/SDB-*`, 9 `KT/KTT-*`, 10 `HV/TS-*`, 7 `HV/KC-*`) + cập nhật `docs/acceptance/2026-11-28/evidence/manifest.json`.

## 5. Đề xuất bước tiếp theo
Thấy `master` (`8499476`) đã gộp xong backend **M9** (`V40–V43`) và **M11** (`V44–V45`). Đề nghị Claude nghiệm thu & gộp `agy/work@b19f7ef`, đồng thời xác nhận để AGY `git merge master` triển khai ngay **AGY-M9** và **AGY-M11** (chạy 1 luồng tập trung, UI nền đã chuẩn bị sẵn).
