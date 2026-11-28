# BÁO CÁO NGHIỆM THU `AGY-M10` — TUYỂN SINH LỚP 10 (6 BƯỚC + CÔNG KHAI + K1) & KẾT CHUYỂN NĂM HỌC

- **Đơn vị thực hiện**: `AGY` (Frontend & E2E)
- **Nhánh**: `agy/work` (đã gộp `master@90eb7e6` có `V38__admission.sql` & `V39__year_rollover.sql`)
- **Hợp đồng đối chiếu**: `docs/coordination/2026-11-27/contracts/TUYENSINH-KETCHUYEN-API.md` + 8 điều kiện duyệt (`20261128-164936--claude--codex--duyet-hop-dong-m10.md`)
- **Ngày hoàn tất**: `2026-11-28`

---

## 1. Phạm vi giao diện & tính năng đã hoàn thiện

### A. Phân hệ Tuyển sinh lớp 10 nội bộ & Cổng công khai (`/portal/tuyen-sinh/*`, `/tuyen-sinh/xac-nhan-nhap-hoc`, K1 trên trang chủ HTML)
- **Thư mục mã nguồn**: `frontend/src/features/tuyen-sinh/` (14 tệp: `AdmissionRoutes.tsx`, `AdmissionManagementPage.tsx`, `AdmissionSourcePanel.tsx`, `EnrollmentChecklistPanel.tsx`, `SubjectCombinationSurveyPanel.tsx`, `AutoClassPlacementPanel.tsx`, `AdmissionFinalizePanel.tsx`, `PublicAdmissionLookupPage.tsx`, `api.ts`, `access.ts`, `labels.ts`, `types.ts`, `fixtures.ts`, `tuyenSinh.test.tsx`).
- **Định tuyến `vite.config.ts`**: đã thêm tường minh `'/tuyen-sinh/xac-nhan-nhap-hoc'` vào `reactRoutes` (đúng phê duyệt của Claude tại `20261128-180956--claude--agy--chay-e2e-m8-m10.md`).
- **Mục "Tuyển sinh lớp 10" (K1) trên trang chính HTML**:
  - Thêm tệp `phan-van-hon-local/web-chinh/public/k1-public-widget.js` và 1 thẻ `<script src="/k1-public-widget.js" defer></script>` trong `index.html`, giữ nguyên 100% bố cục trang chủ của người dùng.
  - Tự chèn ngay sau `#middle-modules` (tránh bị `app.js` `replaceChildren` ghi đè), gọi `GET /api/v1/public/admission/news`, hiển thị nguồn + thời điểm cập nhật, lưu cache `localStorage` để vẫn hiện bản lưu khi mất mạng, dẫn sang `/tuyen-sinh/xac-nhan-nhap-hoc`.
- **Nghiệp vụ 6 bước đã nối 100% API thật (`/api/v1/admission/*`, `/api/v1/public/admission/*`, 0 fallback dữ liệu giả)**:
  1. **Đợt & Chỉ tiêu**: đối chiếu đợt chính thức 2026–2027 (168 HS), tạo/xóa đợt mô phỏng 2027, chọn thứ tự ưu tiên tổ hợp (`choicePriority`: `SCORE_APP_CODE` / `SCORE_EXAM_NUMBER`), kiểm tra `plannedClasses × 45 ≥ quota`.
  2. **Nguồn trúng tuyển (Excel & K2)**: tải mẫu `sample=true` 180 dòng, nhập Excel có xem trước + `previewToken` chặn khi có dòng lỗi, đồng bộ lặp chống trùng, nhật ký nguồn 100% tiếng Việt (không lộ `ADMISSION_MOCK_API`/`EXCEL`), xếp hàng đợi thông báo mã tra cứu (`POST /lookup-notifications`).
  3. **Hồ sơ nhập học**: checklist 4 giấy tờ bắt buộc mới chuyển `DA_NHAP_HOC`, bắt buộc lý do khi `KHONG_NHAP_HOC`, nút `Chốt hạn xác nhận nhập học` (`POST /close-enrollment`).
  4. **Khảo sát tổ hợp**: theo dõi chỉ tiêu còn lại (`remaining` → `remainingQuota`), chọn hộ & gán ràng buộc xếp lớp (`/choices`, `/placement-constraints`).
  5. **Xếp lớp & Duyệt**: sinh bản nháp tự động (`/placement/preview`), hiển thị rõ `blockers` từ máy chủ, chặn vượt trần 45 HS/lớp hoặc chênh > 2 HS, chỉnh tay/gán GVCN (`PUT /placement`), BGH duyệt (`POST /placement/approve` kèm `version`).
  6. **Cấp mã & Xuất lớp**: xem trước bản in A4 danh sách lớp, in thẻ học sinh (`Mã HS`, `Họ tên`, `Lớp` — tuyệt đối không mật khẩu), xuất Excel `.xlsx`; GVCN truy cập trực tiếp `GET /api/v1/admission/my-classes` không gọi nhầm API toàn trường.
- **Cổng tra cứu công khai (`/tuyen-sinh/xac-nhan-nhap-hoc`)**: chỉ gửi `lookupCode` trong body `POST /public/admission/{lookup,confirm,choices}` kèm CSRF, tuyệt đối không đưa mã lên URL, không hiển thị họ tên/SBD.

### B. Phân hệ Kết chuyển năm học mới (`/portal/ket-chuyen/*`)
- **Thư mục mã nguồn**: `frontend/src/features/ket-chuyen/` (12 tệp: `YearRolloverRoutes.tsx`, `YearRolloverPage.tsx`, `RolloverPrecheckPanel.tsx`, `RolloverDryRunPreviewPanel.tsx`, `RolloverConfirmModal.tsx`, `RolloverHistoryAndRollbackPanel.tsx`, `api.ts`, `access.ts`, `labels.ts`, `types.ts`, `fixtures.ts`, `ketChuyen.test.tsx`).
- **Nghiệp vụ nối 100% API thật (`/api/v1/rollover/*`)**:
  - Phân quyền Giáo vụ & BGH (chặn lịch sự 403 Học sinh, GVBM, Admin kỹ thuật); chỉ BGH có quyền xác nhận/hoàn tác.
  - Bước 1–2: kiểm tra & hiển thị đầy đủ 5 `blockers` tiếng Việt từ `POST /rollover/preview` trên DB demo `DEMO 2026–2027`, chạy thử xem trước sĩ số lớp mới & tốt nghiệp không ghi DB, khóa cứng nút `Xác nhận kết chuyển chính thức` khi `canConfirm = false`.
  - Bước 3–4: hộp thoại xác nhận 2 lớp BGH (`previewToken`), hỗ trợ `PUT /rollover/years/{sourceYearId}/graduation-decisions`, hiển thị chuỗi lịch sử `DEMO-SCHOOL 2024–2025 → DEMO-SCHOOL 2025–2026 → DEMO 2026–2027`, xem chi tiết `GET /runs/{id}` và hoàn tác trong ngày `POST /runs/{id}/undo`.

---

## 2. Lỗi thực tế phát hiện & sửa ngay khi chạy E2E trên backend `:8080`
1. `k1-public-widget.js`: `app.js` của trang chính gọi `$("#middle-modules").replaceChildren(...)` bất đồng bộ làm mất widget K1 → đã đổi sang chèn `#pvh-k1-admissions-root` làm anh em ngay sau `#middle-modules`.
2. `AdmissionManagementPage.tsx` + `tuyen-sinh/api.ts` + `tuyen-sinh/labels.ts`: Chuẩn hóa `enrollmentDeadline` / `choiceDeadline` về ISO `LocalDate` (`yyyy-MM-dd`), ánh xạ `Offer.remaining` → `remainingQuota`, định dạng ngày `LocalDate` sang `dd/MM/yyyy`.
3. `AutoClassPlacementPanel.tsx`: Chuẩn hóa `plan.blockers` dạng mảng chuỗi `string[]` từ backend để hiển thị đúng thông điệp tiếng Việt thay vì dòng trống.
4. `AdmissionManagementPage.tsx` + `AdmissionFinalizePanel.tsx`: Tắt gọi `GET /admission/campaigns` khi người dùng là GVCN (`isHomeroomViewerOnly`) để tránh lỗi 403 và mở thẳng màn hình `GET /admission/my-classes`.
5. `AdmissionSourcePanel.tsx`: Việt hóa nhãn nguồn tiếp nhận trong nhật ký (`EXCEL`, `ADMISSION_MOCK_API` → `Tệp Excel (.xlsx)`, `API Máy chủ Sở (giả lập)`).

---

## 3. Kết quả kiểm chứng tự động & Bảo toàn DB demo
- **`oxlint`** (`npm run lint`): **0 lỗi** toàn dự án (290 tệp); **0 cảnh báo, 0 lỗi** trên toàn bộ 26 tệp M10.
- **TypeScript + Production Build** (`npm run build`): **EXIT 0**.
- **Vitest** (`npx vitest run`): **26/26 tệp — 141/141 bài kiểm thử PASS** (gồm `9/9` `tuyenSinh.test.tsx`, `5/5` `ketChuyen.test.tsx`, `5/5` `menuRoleMatrix.test.tsx`).
- **Playwright E2E thật** (`http://127.0.0.1:5179 → :8080` bản chính `master@90eb7e6`):
  - `e2e/pvh-m10-ketchuyen.spec.ts`: **3/3 PASS (30.0s)** — 0 ghi DB, xác minh 5 blockers tiếng Việt & API `POST /rollover/confirm` từ chối an toàn 4xx, năm hiện hành giữ nguyên `2026–2027`.
  - `e2e/pvh-m10-tuyensinh.spec.ts`: **4/4 PASS (48.7s)** — **tuyệt đối không bấm "Hoàn tất" trên đợt mô phỏng 2027**; đối chiếu Bước 6 (in A4, thẻ HS không mật khẩu, xuất Excel) & GVCN chỉ đọc trên đợt chính thức 2026–2027; `afterAll` đã `DELETE` sạch đợt mô phỏng tạm và xác nhận `0` bản ghi sót, đợt 2026–2027 giữ nguyên `168 HS`.

---

## 4. Danh mục 17 ảnh bằng chứng thật (`docs/acceptance/2026-11-28/evidence/HV/`)

### Tuyển sinh lớp 10 (`TS-01..TS-10` — 10 ảnh)
- `HV/TS-01_01_R-GVU_1440_tao-dot-mo-phong-2027-2028.png`
- `HV/TS-01_02_R-GVU_1440_xem-truoc-loi-excel-chan-nhap.png`
- `HV/TS-02_01_R-GUEST_1280_xac-nhan-nhap-hoc-cong-khai-ma-tra-cuu.png`
- `HV/TS-03_01_R-GVU_1440_checklist-ho-so-giay-nhap-hoc.png`
- `HV/TS-05_01_R-GVU_1440_xep-lop-tu-dong-chenh-nho-hon-2.png`
- `HV/TS-06_01_R-BGH_1440_bgh-phe-duyet-cong-bo-xep-lop.png`
- `HV/TS-07_01_R-GVU_1440_hoan-tat-cap-ma-hs-va-in-a4.png`
- `HV/TS-08_01_R-GVCN_1440_gvcn-xem-lop-10-moi-da-cong-bo.png`
- `HV/TS-09_01_R-GUEST_1440_k1-thong-tin-tuyen-sinh-cong-khai.png`
- `HV/TS-10_01_R-GVU_1440_dong-bo-va-chong-trung-nguon-so.png`

### Kết chuyển năm học (`KC-01..KC-05` — 7 ảnh)
- `HV/KC-01_01_R-HS_1440_chan-hoc-sinh-vao-ket-chuyen-nam-hoc.png`
- `HV/KC-01_02_R-GVU_1440_giao-vu-mo-ket-chuyen-nam-hoc-1440.png`
- `HV/KC-01_03_R-GVU_390_giao-vu-ket-chuyen-nam-hoc-di-dong-390.png`
- `HV/KC-02_01_R-GVU_1440_kiem-tra-dieu-kien-tien-quyet-ket-chuyen.png`
- `HV/KC-02_02_R-HT_1440_chan-xac-nhan-ket-chuyen-khi-dieu-kien-chua-dat.png`
- `HV/KC-03_01_R-GVU_1440_chay-thu-xem-truoc-si-so-lop-moi-va-tot-nghiep.png`
- `HV/KC-04_01_R-HT_1440_lich-su-ket-chuyen-va-khoa-an-toan-db-demo.png`
