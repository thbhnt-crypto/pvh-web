# Báo cáo Hoàn thành Mốc `AGY-M5` — Giao diện Ngân hàng đề, Chuẩn bị Chuyển hẳn Thư viện Số & Bộ E2E Toàn Hệ thống

- **Bên thực hiện:** Antigravity giao diện (`AGY`)
- **Worktree & Nhánh:** `D:\Đồ án chuyên ngành\agents\agy` · nhánh `agy/work` (đã `git merge master` lên `a79e057` có `AGY-BE-M5` / `V35`)
- **Commit cuối của mốc:** `1f6d2d2` (cây làm việc sạch `git status -s` rỗng)
- **Thời gian báo cáo:** `2026-11-28 08:01 (+07:00)`

---

## 1. Danh sách Commit theo từng phần (`A → E`)

| Phần | Commit | Nội dung chính |
|---|---|---|
| **Phần A** | `7c29383` | Gom đường dẫn gốc thư viện về hằng duy nhất `LIBRARY_BASE` (`src/features/thu-vien/constants.ts`), thêm `LibraryLegacyBaseRedirect` (`/thu-vien-moi/*` → `LIBRARY_BASE/*`), bổ sung chuyển hướng cho toàn bộ đường dẫn cũ của bản Python, chép đủ `17/17` tài nguyên tĩnh vào `frontend/public/thu-vien/`, xuất [`contracts/LIBRARY-ROUTE-MAP.md`](../contracts/LIBRARY-ROUTE-MAP.md). |
| **Phần B** | `420baf2` | Xây dựng phân hệ Ngân hàng đề & Ôn tập (`src/features/ngan-hang-de/**`) nối 100% API thật `/api/v1/exambank/**` (0 dữ liệu giả trong mã chạy thật), nối route `/portal/ngan-hang-de/*` trong `App.tsx` và menu `'Ngân hàng đề & Ôn tập'` theo đúng ma trận quyền trong `DashboardLayout.tsx`. |
| **Phần D** | `2cf2988` | Đồng nhất màn hình `403`/`404` và thông báo lỗi các phân hệ mới qua `UnifiedErrorState.tsx` (tiếng Việt chuẩn, có nút *Quay lại*, *Thử lại*, *Về Bàn làm việc*), rà soát `390×844` chống tràn ngang và tăng vùng chạm cho Quầy thủ thư, Sổ điểm TT22 và Thời khóa biểu. |
| **Phần C** | `d8819a9`, `5e22ec9` | Viết bộ kiểm thử E2E xuyên suốt toàn hệ thống `frontend/e2e/pvh-full.spec.ts` (8 chuỗi nghiệp vụ `NV-01..NV-08` + ma trận 14 vai trò `R-KH..R-PH` ở cả `1440×900` và `390×844`), cập nhật `playwright.pvh.config.ts` và hướng dẫn chạy một lệnh tại `frontend/e2e/README.md`. |
| **Phần E** | `745b891`, `1f6d2d2` | Gộp `master` (`V35`), lọc bỏ môn giả `CHUYEN_DE` khỏi bộ chọn môn của Ngân hàng đề, hoàn tất kiểm chứng E2E thực tế trên bản chính `8080` (`V35`). |

*(Kiểm tra phạm vi file dùng chung bằng `git diff --name-only master..HEAD`: chỉ sửa đúng phạm vi cho phép của `AGY-M5`; tuyệt đối không đụng `backend/**`, `vite.config.ts`, `nginx.conf`, `api/client.ts`, `context/*`, `package.json`, `phan-van-hon-local/**`.)*

---

## 2. Chi tiết Nghiệp vụ đã hoàn thiện

### Phần A — Sẵn sàng cho `CLAUDE-M5` chuyển hẳn sang `/thu-vien-so`
- Mọi `Link`, `navigate`, `?redirect=`, regex kiểm thử E2E và `<base>` trình đọc đều đi qua `LIBRARY_BASE` / `libraryPath()` tại `frontend/src/features/thu-vien/constants.ts`. Khi đổi `LIBRARY_BASE = LIBRARY_CANONICAL_BASE` (`'/thu-vien-so'`), toàn bộ thư viện chạy ngay tại `/thu-vien-so/*` và tự động giữ route chuyển tiếp `/thu-vien-moi/*` → `/thu-vien-so/*` (bảo toàn query string & hash).
- Đã đối chiếu toàn bộ đường dẫn trong `LIBRARY-UI-INVENTORY.md` và lập bảng ánh xạ chi tiết tại [`contracts/LIBRARY-ROUTE-MAP.md`](../contracts/LIBRARY-ROUTE-MAP.md) (`/tai-khoan` → `/app`, `/doc/:id` → `/doc-sach/:id`, `/dang-nhap?tiep=` & `/app/login?next=` → `/login?redirect=`, `/quan-tri` → `/portal/thu-vien`, `/lienhe` → `/lienhe`, v.v.).
- `0` lời gọi `/thu-vien-so/api`, `0` phụ thuộc `/thu-vien-so/assets/*` hay `dlib.vn`.

### Phần B — Phân hệ Ngân hàng đề & Ôn tập (`NHD-01..06`, `NH-07`, `NH-08`)
- **Kho câu hỏi (`QuestionBankPanel.tsx`):** Hiển thị thống kê nguồn `VNHSGE` (`17.054` câu + trích dẫn học thuật `Dao et al., arXiv:2305.12199`), lọc đa chiều (`subjectId`, `grade`, `topic`, `type`, `difficulty` `NB/TH/VD/VDC`, `source`, `status`, `ownerOnly`, `q`, phân trang `0`-based khớp `ExamBankController`), xem chi tiết lời giải & ảnh minh họa, biên soạn/sửa/xóa mềm đủ 4 dạng (`MCQ`, `TRUE_FALSE_4` 4 ý a–d, `SHORT_ANSWER`, `ESSAY`) có bắt xung đột `409`, chia sẻ tổ (`DRAFT → SHARED`) và Tổ trưởng duyệt/trả lại (`APPROVED` / `DRAFT`).
- **Nhập câu hỏi hàng loạt (`importPreviewUtils.ts`):** Tải tệp mẫu chuẩn và phân tích xem trước ngay trên trình duyệt kèm **báo lỗi chi tiết từng dòng** cho `Excel (.xlsx)`, `CSV`, `GIFT` và `Moodle XML` trước khi gửi lên máy chủ.
- **Đề ôn tập, Ma trận & Chấm bài (`ExamManagementPanel.tsx`):**
  - Sinh đề tự động theo bảng **Ma trận đặc tả** (`Số câu × Mức độ NB/TH/VD/VDC/ANY × Chủ đề`) kèm **Mã hạt giống (`seed`)** và nút *Đổi hạt giống (Trộn lại)*.
  - Tạo/sửa đề chọn câu thủ công hoặc tải tệp đề `PDF/DOCX`; xem trước đề đúng giao diện Học sinh làm bài (mặc định ẩn toàn bộ đáp án).
  - Chia sẻ đề trong tổ → Tổ trưởng đúng tổ phê duyệt → Giao đề cho một hoặc nhiều lớp (`openAt`, `closeAt`, `maxAttempts`, xáo câu/phương án).
  - Chấm tự luận từng câu (`score` + `teacherComment`), xem biểu đồ **Phổ điểm 10 khoảng** và bảng **Tỉ lệ làm đúng từng câu**.
- **Học sinh làm bài & Tiến độ (`StudentPracticePanel.tsx`, `ExamAttemptPage.tsx`, `StudentProgressPanel.tsx`):**
  - Đồng hồ đếm ngược đồng bộ `remainingSeconds` từ máy chủ, tự động nộp bài khi hết giờ (`NH-07`), lưu tạm kép (`localStorage` + đồng bộ `PUT /attempts/{id}/answers`) tự khôi phục khi mất mạng hoặc tải lại trang, khóa cứng không cho sửa sau khi nộp, tuyệt đối không lộ `answerKey`/`explanation` khi đang `IN_PROGRESS` (`NH-08`).
  - Cảnh báo quy chế nổi bật trên mọi màn hình Ngân hàng đề & Làm bài: **Điểm ôn tập không ghi vào sổ điểm hay học bạ chính thức (`NHD-06`)**.
  - Phụ huynh xem tiến độ ôn tập của con đã xác minh (`VERIFIED`); Quản trị kỹ thuật (`admin`) bị chặn `403` (`PQ-04`).

### Phần C & D — Đồng nhất lỗi, Chuẩn di động `390px` & E2E xuyên suốt
- `UnifiedErrorState.tsx` chuẩn hóa toàn bộ trang `403`/`404` và hộp báo lỗi các phân hệ mới sang tiếng Việt rõ ràng kèm nút *Quay lại* / *Thử lại* / *Về Bàn làm việc*.
- Kiểm tra thực tế ở `390×844` qua hàm `evidence()` (`scrollWidth <= innerWidth + 1`): `0` tràn ngang trên Quầy thủ thư, Sổ điểm TT22, Thời khóa biểu và toàn bộ 14 trang chính của 14 vai trò.

---

## 3. Kết quả Kiểm tra Thực tế (Phần E — Số liệu thật)

1. **Kiểm tra mã tĩnh (`npm run lint` — `oxlint`):**
   - `0` lỗi (`Found 13 warnings and 0 errors` trên `211` tệp, `253ms`).
2. **Đóng gói bản phát hành (`npm run build` — `tsc -b && vite build`):**
   - `EXIT 0` (`3640` modules transformed, `1.15s`).
3. **Unit & Component Tests (`npx vitest run` × 2 lần liên tiếp):**
   - Lượt 1: **`19/19` tệp đạt, `99/99` ca kiểm thử đạt** (gồm `5/5` ca mới trong `nganHangDe.test.tsx` và `13/13` ca trong `thuVien.test.tsx`).
   - Lượt 2: **`19/19` tệp đạt, `99/99` ca kiểm thử đạt**.
4. **Playwright E2E trên trình duyệt Microsoft Edge (`msedge`) nối trực tiếp API thật Bản chính `8080` (`V35`, dữ liệu `DL-01..18` đầy đủ — Phần Ngân hàng đề ĐÃ CHẠY TRỰC TIẾP VỚI API THẬT `8080`):**
   - Tổng kết: **`21/21` kịch bản ĐẠT (`8.4m`, `0` lỗi, `0` request tới `dlib.vn` hoặc `/thu-vien-so/assets/`, `0` `pageerror`, `0` tràn ngang `390px`)**:
     - `e2e/pvh-full.spec.ts`: **`8/8` đạt** (phủ trọn `NV-01..NV-08`, trong đó `NV-06` chạy trọn vòng đời Ngân hàng đề từ tạo câu tự luận + sinh đề ma trận đổi seed → chia sẻ → Tổ trưởng `TO_TOAN` duyệt → giao lớp 12 → HS làm bài đếm ngược + lưu tạm F5 + nộp bài → tự chấm trắc nghiệm + GV chấm tự luận → thống kê phổ điểm → xác minh snapshot sổ điểm TT22 chính thức không đổi theo `NHD-06`; và kiểm đủ **14/14 vai trò `R-KH..R-PH`** ở cả `1440px` lẫn `390px`).
     - `e2e/pvh-journey.spec.ts`: **`5/5` đạt**.
     - `e2e/pvh-m3.spec.ts`: **`4/4` đạt**.
     - `e2e/pvh-m4.spec.ts`: **`4/4` đạt**.
   - **Ảnh minh chứng tự động:** **`132` ảnh `.png`** lưu đúng 21 thư mục phân hệ chuẩn KH4 kèm `manifest.json` (`sha256`, `url`, `role`, `viewport`, `timestamp`) tại `docs/coordination/2026-11-27/evidence/AGY-M5/`.
   - Máy chủ Vite tạm cổng `5373` đã được dừng sạch ngay sau khi chạy xong; các dịch vụ chính (`5173`, `8080`, `8800`, `5180`) giữ nguyên vẹn.
