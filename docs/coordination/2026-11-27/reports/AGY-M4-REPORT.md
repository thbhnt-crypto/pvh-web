# AGY-M4 — Đợt 4 giao diện: nối API thật Điểm/TKB/Hồ sơ, Tổ chuyên môn, Khen thưởng/Kỷ luật & Thư viện (Java + sách giấy + thẻ + quầy thủ thư)
Trạng thái: DONE
Nhánh / commit: `agy/work` @ `5eac43f` (đã `git merge master` lên `654034d` V34)

## Đã làm

### Phần A — Nối API thật, bỏ 100% fallback dữ liệu giả & cập nhật cột chuyên đề `CĐ` (`76f5939`, `7772050`, `3462a51`)
- **Loại bỏ hoàn toàn fallback dữ liệu mẫu giả khỏi bản chạy thật:** xóa sạch toàn bộ import `./fixtures` và nhánh tự chuyển sang dữ liệu giả khi gặp `404` / lỗi mạng (`status = 0`) tại `features/diem/api.ts`, `features/tkb/api.ts`, `features/ho-so/api.ts` và `pages/portal/GradesPage.tsx` (`0` file sản xuất import `fixtures`; `fixtures.ts` hoàn toàn không đi vào `dist/`).
- **Hiển thị lỗi & trống đúng ngữ cảnh:** bổ sung `<Alert type="error">` trung thực kèm nút `Thử lại` cho mọi màn hình Sổ điểm, Rèn luyện, Phê duyệt sửa điểm, Học bạ, Thời khóa biểu và Hồ sơ; thêm unit test xác nhận lỗi `404` và `status=0` được ném thẳng lên UI.
- **Chuẩn hóa nghiệp vụ TT22 theo đối chiếu văn bản gốc (Phần H):**
  - Hỗ trợ cờ `studyTopic = true` (`ColumnDto`) để hiển thị cột *ĐĐGtx cụm chuyên đề học tập* với nhãn **`CĐ`** trên `Tt22GradebookPanel.tsx` và tính hệ số `1` vào mẫu số `(regularCount + 5)` theo Điều 6 khoản 3 Thông tư 22/2021/TT-BGDĐT.
  - Bỏ môn riêng `CHUYEN_DE` khỏi bộ chọn môn sổ điểm (`GradesPage.tsx`), bảng điểm HS/PH (`MyPublishedGradesPanel.tsx`), tổng kết lớp (`ClassConductSummaryPanel.tsx`), học bạ 3 năm (`StudentTranscriptPage.tsx`) và bản in A4 (`renderTranscriptPrintHtml`), trong khi vẫn giữ môn cho lịch báo giảng / TKB.
  - Hiển thị đầy đủ các cột điểm thành phần giữa kỳ đã công bố cho năm học hiện hành `2026–2027` đang học giữa HK1 (`CK` và `ĐTB` để `—` / `Chưa công bố` khi chưa tổng kết).

### Phần B — Giao diện Tổ chuyên môn (`5d920d2`)
- Xây dựng trọn bộ phân hệ `frontend/src/features/to-chuyen-mon/**` (`types.ts`, `labels.ts`, `api.ts`, `SubjectDepartmentPage.tsx`, `DeptPlansPanel.tsx`, `DeptMeetingsPanel.tsx`, `DeptReportPanel.tsx`, `toChuyenMon.test.tsx`), gắn route `/portal/to-chuyen-mon` trong `App.tsx` và mục menu `'Tổ chuyên môn & Sinh hoạt'` trong `DashboardLayout.tsx`.
- **8 tổ chuyên môn & bộ phận:** danh sách thành viên, sửa thông tin tổ, gán vai trò `HEAD` (Tổ trưởng) / `DEPUTY` (Tổ phó) / `MEMBER` theo quyền, tab tra cứu phân công giảng dạy của tổ.
- **Luồng duyệt kế hoạch 2 cấp (`NV-06`):** GV soạn nháp (`DRAFT`) → gửi duyệt (`SUBMITTED`) → Tổ trưởng duyệt (`APPROVED_BY_HEAD`) hoặc từ chối bắt buộc có lý do (`REJECTED`) → GV chỉnh sửa & gửi lại (`Gửi lại`) → Phó Hiệu trưởng / Hiệu trưởng phê duyệt cấp trường (`APPROVED_BY_VP`); cập nhật tiến độ `%` và đính kèm tệp tài liệu. Chặn chặt quy tắc Tổ trưởng không được tự duyệt kế hoạch cấp tổ do chính mình tạo.
- **Sinh hoạt chuyên môn & Báo cáo tổ:** lên lịch họp, soạn biên bản + đính kèm tệp, điểm danh dự họp (`PRESENT` / `EXCUSED` / `ABSENT`), và tab báo cáo tổng hợp tổ (số kế hoạch theo trạng thái, số buổi họp, tỉ lệ chuyên cần họp, điểm TB các môn của tổ).
- **Phân quyền (`PQ-03`):** Tổ trưởng/Tổ phó chỉ thao tác trong tổ mình (mở tổ khác nhận `403`), GV xem/soạn kế hoạch tổ mình, PHT/HT xem và duyệt toàn trường.

### Phần C — Khen thưởng & Kỷ luật học sinh (`73458c1`)
- Xây dựng `frontend/src/features/ho-so/StudentAffairsTab.tsx` và mở rộng `StudentProfileDetailPage.tsx` (`/portal/ho-so-hoc-sinh/:id`, tab `Khen thưởng/Kỷ luật`) theo `contracts/DEPT-API.md` mục 5:
  - Danh sách khen thưởng & kỷ luật theo học kỳ/năm học; GVCN đề xuất (`PROPOSED`), Giáo vụ/BGH ghi quyết định chính thức (`ACTIVE`), sửa/xóa khen thưởng, và **thu hồi kỷ luật (`REVOKED`) kèm lý do** khi học sinh tiến bộ.
  - Học sinh và Phụ huynh chỉ xem hồ sơ khen thưởng/kỷ luật của chính mình hoặc con đã xác minh (ẩn toàn bộ nút thêm/sửa/thu hồi).
- Đồng thời nâng cấp tab `Thư viện` trong hồ sơ học sinh để hiển thị cả mượn sách giấy (`PHYSICAL`, mã vạch, `lateDays`) lẫn sách số (`DIGITAL`).

### Phần D — Thư viện: nối Java + Sách giấy + Thẻ + Quầy thủ thư (`b58cbc7`)
- **Thư viện số React (`features/thu-vien`):**
  - Đổi duy nhất hằng `LIBRARY_API_PREFIX = '/api/v1/library'` trong `features/thu-vien/api.ts` theo `contracts/LIBRARY-API.md`, giữ nguyên 100% bố cục giao diện chuẩn đã đối chiếu ở AGY-M1.
  - Kết nối mượn sách số (`POST/GET /api/v1/library/library/digital-loans`) và lưu tiến độ đọc trên máy chủ (`PUT/GET /api/v1/library/library/reading-progress/{targetKey}`) bằng **phiên đăng nhập tài khoản trường** (bỏ hoàn toàn đăng nhập riêng của thư viện cũ).
- **Sách giấy trên trang Tra cứu & "Thẻ & sách của tôi":**
  - Hiển thị khu vực **Sách giấy tại Thư viện trường** ngay trên `/thu-vien-moi/tra-cuu-truc-tuyen` kèm số bản còn (`availableCopies / totalCopies`) và nút **Đăng ký mượn** (yêu cầu đăng nhập).
  - Nâng cấp `/thu-vien-moi/app` (**Thẻ & sách của tôi**) và tab bạn đọc trong `/portal/thu-vien`: hiển thị thẻ thư viện (mã thẻ, hạn dùng, trạng thái, hạn mức), sách giấy đang mượn / quá hạn, yêu cầu mượn đang chờ (cho phép hủy), lịch sử mượn trả (`lateDays`), và sách số đang mượn kèm tiến độ đọc.
- **Không gian làm việc Thủ thư (`/portal/thu-vien` cho `thu_thu` / `principal`):**
  - **Quầy Mượn / Trả (`LibrarianCirculationPanel.tsx`):** ô quét Mã thẻ + Mã vạch hỗ trợ bấm phím `Enter` liên hoàn để giao sách và nhận trả sách tại quầy, hiển thị biên nhận hạn trả và số ngày trả trễ (`late_days`), duyệt/từ chối yêu cầu đăng ký mượn trực tuyến, lọc danh sách quá hạn, gia hạn, báo mất sách, và nút chạy tác vụ kiểm tra quá hạn hằng ngày.
  - **Quản lý Đầu sách & Bản sách (`LibrarianBooksPanel.tsx`):** thêm/sửa/xóa mềm đầu sách, sinh thêm bản sách mã vạch, cập nhật tình trạng bản sách (`NEW`/`GOOD`/`WORN`/`DAMAGED`), thanh lý (`RETIRED`).
  - **Quản lý Thẻ & Lịch sử (`LibrarianCardsPanel.tsx`):** cấp thẻ mới, gia hạn, khóa thẻ kèm lý do, mở khóa, cấp lại thẻ mới (tự động vô hiệu thẻ cũ thành `REPLACED`), tìm kiếm theo mã thẻ/họ tên/lớp và xem lịch sử mượn trả của từng học sinh.
  - Việt hóa rõ ràng toàn bộ thông báo lỗi nghiệp vụ (`LIBRARY_CARD_LOCKED`, `LIBRARY_CARD_EXPIRED`, `MAX_ACTIVE_LOANS_EXCEEDED`, `BOOK_COPY_NOT_AVAILABLE`, `DUPLICATE_PENDING_REQUEST`, `RENEW_LIMIT_EXCEEDED`, `LOAN_OVERDUE_CANNOT_RENEW`).

### Phần E — Kiểm thử E2E & Minh chứng (`bfc2d3f`, `bd49a35`, `0db8ba5`, `5eac43f`)
- Viết mới `frontend/e2e/pvh-m4.spec.ts` và cập nhật `frontend/e2e/pvh-m3.spec.ts`, `frontend/e2e/pvh-journey.spec.ts` chạy trực tiếp với trình duyệt `msedge` trên dữ liệu thật V34 (giữ nguyên thẻ `LOCKED` gốc của `demo_school_student_0337` để thử chặn mượn theo lưu ý của Claude tại `20261128-062401`).
- Thu thập **52 ảnh minh chứng** qua hàm chuẩn `evidence()` tại `docs/coordination/2026-11-27/evidence/AGY-M4/` kèm `manifest.json` có mã băm SHA-256, bao phủ cả hai kích thước màn hình `1440×900` và `390×844`, phân loại vào 9 thư mục phân hệ chuẩn KH4 (`CT: 3`, `DT: 15`, `HS: 2`, `KT: 2`, `QT: 6`, `TB: 5`, `TC: 6`, `TK: 1`, `TV: 12`).

## File đã sửa / thêm
- Cấu hình định tuyến, bố cục & trang dùng chung được ủy quyền:
  - `frontend/src/App.tsx`
  - `frontend/src/components/layout/DashboardLayout.tsx`
  - `frontend/src/pages/LibraryPage.tsx`
  - `frontend/src/pages/portal/GradesPage.tsx`
  - `frontend/playwright.pvh.config.ts`
- Phần A — Điểm, Thời khóa biểu & Hồ sơ nối API thật + cột `CĐ`:
  - `frontend/src/features/diem/{types.ts,api.ts,tt22Utils.ts,Tt22GradebookPanel.tsx,ClassConductSummaryPanel.tsx,MyPublishedGradesPanel.tsx,StudentTranscriptPage.tsx,diem.test.tsx}`
  - `frontend/src/features/tkb/{api.ts,TimetablePage.tsx,tkb.test.tsx}`
  - `frontend/src/features/ho-so/{types.ts,labels.ts,api.ts,StudentProfileListPage.tsx,StudentProfileDetailPage.tsx,StaffProfileListPage.tsx,StaffProfileDetailPage.tsx,StudentAffairsTab.tsx,hoSo.test.tsx}`
- Phần B — Tổ chuyên môn:
  - `frontend/src/features/to-chuyen-mon/{types.ts,labels.ts,api.ts,SubjectDepartmentPage.tsx,DeptPlansPanel.tsx,DeptMeetingsPanel.tsx,DeptReportPanel.tsx,toChuyenMon.test.tsx}`
- Phần D — Thư viện số nối Java + Sách giấy, Thẻ & Quầy thủ thư:
  - `frontend/src/features/thu-vien/{api.ts,physicalApi.ts,thuVien.test.tsx}`
  - `frontend/src/features/thu-vien/legacy/{openBookReader.ts,textbookReader.ts}`
  - `frontend/src/features/thu-vien/pages/{LibraryCatalogPage.tsx,LibraryBookDetailPage.tsx,LibraryBookReaderPage.tsx,LibraryTextbookReaderPage.tsx,LibraryAccountPage.tsx}`
  - `frontend/src/features/thu-vien/portal/{LibrarianCirculationPanel.tsx,LibrarianBooksPanel.tsx,LibrarianCardsPanel.tsx,PortalMyLibraryPanel.tsx}`
- Phần E — Bộ kiểm thử Playwright E2E:
  - `frontend/e2e/pvh-m4.spec.ts`
  - `frontend/e2e/pvh-m3.spec.ts`
  - `frontend/e2e/pvh-journey.spec.ts`

## Kiểm tra đã chạy (lệnh + kết quả thật)
1. **Lint (`npm run lint` — `oxlint`):**
   - Kết quả: **`0` lỗi** (`Found 12 warnings and 0 errors` trên 196 file).
2. **Build sản xuất (`npm run build` — `tsc -b && vite build`):**
   - Kết quả: **`EXIT 0`** (`✓ built in 984ms`), `0` file sản xuất import `./fixtures`, `0` chunk `fixtures` trong `dist/`.
3. **Unit & Component Tests (`npx vitest run` chạy 2 lần liên tiếp):**
   - Lượt 1: **`18/18` file đạt, `93/93` bài kiểm đạt (`100%`)**.
   - Lượt 2: **`18/18` file đạt, `93/93` bài kiểm đạt (`100%`, `71.06s`)**.
4. **Playwright E2E trên API thật (`npx playwright test --config=playwright.pvh.config.ts` với `msedge`, KHÔNG mock):**
   - Đã chạy kiểm chứng trên **API thật cổng `8180` (`thptphanvanhon_codex` V34)**: **`13/13` ca đạt (`4.4m`, `EXIT 0`)**.
   - Đã chạy kiểm chứng trực tiếp trên **API thật bản chính cổng `8080` (`thptphanvanhon_demo` V34)**: **`13/13` ca đạt (`4.6m`, `EXIT 0`)**, gồm:
     - `e2e/pvh-journey.spec.ts`: **`5/5` đạt** (trang chủ, tin tức, đọc sách mở + SGK từ Java gọi thẳng nguồn thứ 3, đăng nhập `?redirect=`, ma trận menu 5 vai trò có mục Tổ chuyên môn, phân quyền hồ sơ).
     - `e2e/pvh-m3.spec.ts`: **`4/4` đạt** (nhập điểm TT22 có thi bù L2 khớp TBm `8.4`, kiểm không còn môn `Chuyên đề học tập` riêng, khóa sổ → yêu cầu sửa điểm → duyệt → công bố, môn nhận xét GDTC 0 ô số, GVCN chốt rèn luyện, HT xem học bạ 3 năm thật → sửa sau ký chuyển `NEEDS_RESIGN` → ký lại `SIGNED` + xem trước in A4 + kiểm `404` trung thực trên HS `#999999`, trọn luồng TKB tự động → khóa tiết → gửi duyệt → HT duyệt → công bố → HS/PH xem đúng phạm vi).
     - `e2e/pvh-m4.spec.ts`: **`4/4` đạt** (`NV-06` Tổ chuyên môn nháp → từ chối → gửi lại → TT duyệt → BGH duyệt + họp tổ + chặn `403` tổ khác `PQ-03`; Khen thưởng & thu hồi kỷ luật + HS chỉ xem; `NV-05` HS thẻ `ACTIVE` đăng ký mượn sách giấy → Thủ thư duyệt → quét thẻ + mã vạch `Enter` giao sách → trả trễ tính đúng `late_days > 0` + chặn mượn trên thẻ `LOCKED` của `0337`; mượn sách số + đọc qua trang 2 + xóa `localStorage` + reload vẫn khôi phục trang 2 từ server Java).
   - Ràng buộc bảo vệ tự động trong toàn bộ 13 ca E2E & 52 lần chụp `evidence()`: **`0` request tới `dlib.vn` hoặc `/thu-vien-so/assets/`, `0` `pageerror`, `0` tràn ngang (`scrollWidth <= innerWidth`) ở cả `1440px` và `390px`**.

## Tiêu chí trong phiếu
- [x] Phần A: Bỏ 100% fallback dữ liệu mẫu giả khỏi bản chạy thật ở `features/diem`, `features/tkb`, `features/ho-so`, `GradesPage.tsx`; hiện lỗi/trống đúng ngữ cảnh; hỗ trợ nhãn cột `CĐ` chuyên đề & giữa kỳ HK1; chạy lại `pvh-m3.spec.ts` + `pvh-journey.spec.ts` xanh 100% trên API thật V34.
- [x] Phần B: Giao diện Tổ chuyên môn đủ danh sách tổ/thành viên/tổ trưởng-tổ phó, phân công, kế hoạch 2 cấp duyệt + từ chối/gửi lại + tiến độ `%`, lịch họp/biên bản/điểm danh, báo cáo tổ, phân quyền `PQ-03`.
- [x] Phần C: Tab Khen thưởng/Kỷ luật trong hồ sơ HS đủ thêm/sửa/thu hồi theo quyền, HS/PH chỉ xem của mình/con.
- [x] Phần D: Thư viện số React đổi tiền tố sang `/api/v1/library`, dùng tài khoản trường cho mượn sách số & lưu tiến độ đọc trên server; trang tra cứu có sách giấy + số bản còn + Đăng ký mượn; trang "Thẻ & sách của tôi"; không gian Thủ thư `/portal/thu-vien` đủ quầy quét mã thẻ + mã vạch (`Enter`), duyệt yêu cầu, quá hạn, đầu sách/bản sách, quản lý thẻ (cấp, gia hạn, khóa, cấp lại vô hiệu thẻ cũ) và thông báo lỗi nghiệp vụ tiếng Việt rõ ràng.
- [x] Phần E: Đủ E2E mới (`pvh-m4.spec.ts`) + chụp 52 ảnh `1440`/`390` bằng `evidence()` vào `evidence/AGY-M4/` (0 tràn ngang, 0 `dlib.vn`, 0 `pageerror`).
- [x] Phần F: `npm run build` (`EXIT 0`), `npm run lint` (`0` lỗi), `npx vitest run` ×2 (`93/93`), Playwright trên API thật `8180` & `8080` V34 (`13/13`), báo cáo `AGY-M4-REPORT.md` và hộp thư gửi Claude.

## Việc còn lại / Rủi ro
- Không còn việc tồn đọng trong phạm vi `AGY-M4`. Máy chủ giao diện thử nghiệm cổng `5373` đã tắt sạch sau khi chạy xong E2E; nhánh `agy/work` (`5eac43f`) đã gộp sẵn `master` V34 và sẵn sàng để Claude gộp vào `master` và giao `AGY-M5`.
