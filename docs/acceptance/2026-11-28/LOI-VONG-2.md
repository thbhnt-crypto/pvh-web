# Lỗi vòng 2 — kiểm tra sâu đến 13:00 (28/11/2026)

Mẫu: **Mã** · bước tái hiện · mong đợi (căn cứ) · mức độ · trạng thái sửa + commit.

## AGY

- **LOI-V2-UI-01 — Hết phiên (`401`) giữa chừng hoặc nhấn Đăng xuất làm mất đường dẫn quay lại (`?redirect=`).**
  - Bước tái hiện: Mở `/portal/so-diem?tab=conduct` hoặc `/portal/thoi-khoa-bieu?view=class` → phiên máy chủ hết hạn (API trả `401`) hoặc bấm "Đăng xuất phiên làm việc" rồi đăng nhập lại.
  - Mong đợi: Tự động chuyển về `/login?redirect=<mã hóa pathname+search+hash>` và đưa người dùng về đúng trang/tab sau khi đăng nhập lại; chặn open-redirect ngoài miền.
  - Mức độ: Cao · Trạng thái: **ĐÃ SỬA** (`d18d4ab`, kiểm chứng bằng `authSession.test.tsx`, `loginRedirect.test.tsx`, `pvh-vong2.spec.ts`).
- **LOI-V2-UI-02 — Đường dẫn đăng nhập cũ của Thư viện số (`/thu-vien-so/app/login?next=...`, `/dang-nhap?tiep=...`) làm rơi `?query`/`#hash` và các trang tin thư viện.**
  - Bước tái hiện: Mở `/thu-vien-so/app/login?next=%2Fthu-vien-so%2Fsach-giao-khoa%3Fgrade%3D10` hoặc `?next=%2Fthu-vien-so%2Fdanh-muc%2Ftin-tuc-su-kien`.
  - Mong đợi: Giữ nguyên tham số truy vấn, neo `#hash` và hỗ trợ trọn bộ đường dẫn trong `LIBRARY-ROUTE-MAP.md`.
  - Mức độ: Trung bình · Trạng thái: **ĐÃ SỬA** (`d18d4ab`, kiểm chứng bằng `loginRedirect.test.tsx`, `pvh-vong2.spec.ts`).
- **LOI-V2-UI-03 (đồng thời xử lý trọn vẹn `CL-V2-01`) — Lọt mã thô tiếng Anh / mã CSDL ra giao diện, Breadcrumb không dấu và màu `<Tag color="teal">` ngoài chuẩn AntD 5.**
  - Bước tái hiện: Duyệt 14 vai trò trên các trang Nội bộ (`DashboardLayout` hiện `ACTIVE` và breadcrumb `to chuyen mon`/`tro ly ai`; Báo cáo hiện `UNEXCUSED_ABSENCE`, `EXCUSED_ABSENCE`, `PROFILE_SENSITIVE_READ`, `STAFF_PROFILE`, `AUTH_LOGIN`; Nội dung hiện `TIN_TUC`, `THONG_BAO`, `TUYEN_SINH`, `HOAT_DONG`; Tổ chuyên môn hiện `ACADEMIC`, `AM_NHAC`, `MI_THUAT`, `THE_DUC`, `VAN_PHONG`; Học vụ / Trang chủ `/portal` / Hồ sơ GV hiện `CHUYEN_DE`, `CONG_NGHE`, `THE_DUC`, `HDTN_HN`, `GLOBAL`; Hồ sơ hành chính hiện `XIN_CAP_BAN_SAO`; Trợ lý AI hiện `SCHOOL_POLICY`, `PUBLIC_NOTICE`; Điểm danh / Đoàn trường / Học trực tuyến / Nghiên cứu AI hiện `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`, `WAITING`; Ngân hàng câu hỏi dùng `TEACHER: 'teal'`).
  - Mong đợi: 100% nhãn trạng thái, vai trò, phạm vi, môn học, tổ bộ môn, loại thủ tục, nhật ký kiểm toán và Breadcrumb hiển thị tiếng Việt có dấu chuẩn mực; toàn bộ `<Tag color>` dùng đúng bảng màu Ant Design 5 (`cyan`, `gold`, `green`, `blue`...).
  - Mức độ: Cao · Trạng thái: **ĐÃ SỬA** (`a01bdb0`, `dc47095`, `93b5dfb`; kiểm chứng bằng `vong2Fixes.test.tsx` và `pvh-vong2.spec.ts`).
- **LOI-V2-UI-04 (xử lý trọn vẹn `CL-V2-02`) — Chọn mặc định lớp/học sinh ngoài phạm vi khi vừa mở Học bạ (`/portal/hoc-ba`) và Sổ điểm tab Rèn luyện (`/portal/so-diem?tab=conduct`) gây lỗi `403`.**
  - Bước tái hiện: Đăng nhập GV bộ môn `demo_school_staff_0001` mở `/portal/hoc-ba` (tự gọi học bạ HS `#6345` ngoài phạm vi chủ nhiệm → `403`) hoặc `/portal/so-diem?tab=conduct` (tự chọn lớp `225` → `403`).
  - Mong đợi: Không cần thêm API backend mới — `StudentTranscriptPage` và `GradesPage` lọc danh sách lớp/học sinh theo đúng phạm vi chủ nhiệm (`homeroomTeacherId === user.id`) cho Học bạ & Tổng kết rèn luyện, và theo đúng phân công giảng dạy (`teaching_assignments`) cho Sổ điểm bộ môn; GVBM không chủ nhiệm lớp thấy thông báo hướng dẫn tiếng Việt rõ ràng, **0 lệnh gọi API lỗi `403`**.
  - Mức độ: Cao · Trạng thái: **ĐÃ SỬA** (`a01bdb0`; kiểm chứng trực tiếp với `demo_school_staff_0001` & `demo_school_staff_0033` trong `vong2Fixes.test.tsx` và `pvh-vong2.spec.ts`: `0` lỗi `403`).
- **LOI-V2-UI-05 — Lỗi `400` từ máy chủ chỉ hiển thị chuỗi chung `"Dữ liệu yêu cầu không hợp lệ"`, ẩn chi tiết trường lỗi trong `problem.errors`.**
  - Bước tái hiện: Máy chủ trả ProblemDetails `400` kèm `errors` theo từng trường.
  - Mong đợi: `ApiClient` nối thông điệp chi tiết từng trường vào `ApiError.message` để người dùng biết chính xác trường cần sửa.
  - Mức độ: Trung bình · Trạng thái: **ĐÃ SỬA** (`dc47095`; kiểm chứng trong `vong2Fixes.test.tsx`).
- **LOI-V2-UI-06 — Ca biên ngày tháng trên biểu mẫu (`endDate <= startDate`, ngày trống gây `RangeError`, ngày sinh tương lai, tuần thi đua không phải Thứ Hai).**
  - Bước tái hiện: Xóa ngày mở/đóng khi giao đề kiểm tra (`ExamManagementPanel` ném `RangeError: Invalid time value`); nhập ngày kết thúc trước ngày bắt đầu ở Năm học/Học kỳ (`AcademicPage`), Đơn xin phép & Lịch sử chuyên cần (`AttendancePage`), Lịch báo giảng (`GradesPage`), Hoạt động Đoàn (`YouthPage`); chọn ngày Thứ Ba–Chủ Nhật ở Thi đua tuần (`YouthPage`); chọn hạn nộp/lên lịch ở quá khứ (`LearningPage`, `ContentPage`).
  - Mong đợi: Chặn ngay trên biểu mẫu với thông báo tiếng Việt rõ ràng trước khi gọi API; tự động chuẩn hóa Thứ Hai đầu tuần cho Thi đua Đoàn.
  - Mức độ: Cao · Trạng thái: **ĐÃ SỬA** (`a01bdb0`, `dc47095`, `93b5dfb`; kiểm chứng trong `pvh-vong2.spec.ts`).
- **LOI-V2-UI-07 — Ca biên số học & lệch kiểu `initialCopies` khi thêm đầu sách giấy (`LibrarianBooksPanel`).**
  - Bước tái hiện: Tạo đầu sách giấy mới với `initialCopies = 2` nhưng không sinh bản sách vật lý do lệch kiểu dữ liệu; nhập số thập phân vào các ô số nguyên (`publishYear`, `initialCopies`, `userId` thẻ thư viện, `matrixSeed`, `durationMin`, `points` thi đua = `0` hoặc `5.5`) hoặc nhập 3 chữ số thập phân (`8.555`) khi chấm tự luận.
  - Mong đợi: Tự động gọi tạo đủ số bản sách vật lý ban đầu; khóa `precision={0}` cho mọi trường nguyên, `precision={2}` cho điểm đề/chấm tự luận, chặn `points === 0` ở thi đua.
  - Mức độ: Cao · Trạng thái: **ĐÃ SỬA** (`dc47095`, `93b5dfb`).
- **LOI-V2-UI-08 — Ca biên chuỗi toàn khoảng trắng (`'   '`) làm nâng phạm vi quyền thành `'*'` (`UserModal`) hoặc lưu `"Mệnh đề a..d"` rỗng (`QuestionBankPanel`).**
  - Bước tái hiện: Tạo người dùng mới với phạm vi `CLASS`/`DEPARTMENT` và nhập `'   '` vào `scopeId` → tự suy diễn thành `'*'`; tạo câu hỏi Đúng/Sai 4 ý với `'   '` → lưu `"Mệnh đề a..d"`; đặt mật khẩu gồm 8 dấu cách.
  - Mong đợi: Bắt buộc `whitespace: true` / `.trim()` hợp lệ trên mọi biểu mẫu, mật khẩu và mã phạm vi.
  - Mức độ: Cao · Trạng thái: **ĐÃ SỬA** (`dc47095`, `93b5dfb`; kiểm chứng trong `pvh-vong2.spec.ts`).
- **LOI-V2-UI-09 — Nhấn đúp nhanh (2x click / quét mã vạch 2x Enter) gửi trùng yêu cầu POST.**
  - Bước tái hiện: Nhấn đúp nhanh nút Lưu/Gửi ở Đoàn trường (`YouthPage`), Nghiên cứu AI (`ResearchPage`), Xác thực email (`VerifyEmailPage`), Quầy mượn trả thư viện (`LibrarianCirculationPanel`), Học vụ (`AcademicPage`), Ngân hàng đề (`QuestionBankPanel`, `ExamManagementPanel`).
  - Mong đợi: Khóa đồng bộ bằng `useRef` + `isPending` để chỉ phát đúng 1 yêu cầu mạng.
  - Mức độ: Trung bình · Trạng thái: **ĐÃ SỬA** (`dc47095`, `93b5dfb`).
- **LOI-V2-UI-10 — Khung di động `390px`: 36 bảng `<Table>` thiếu `scroll={{ x }}`, `<Drawer width={520}>` tràn màn hình và thiếu liên kết Cổng công khai trong Drawer.**
  - Bước tái hiện: Mở các trang quản trị/nội bộ và `/dich-vu-cong` ở kích thước `390×844`.
  - Mong đợi: Bổ sung `scroll={{ x }}` cho toàn bộ 36 bảng còn thiếu, đổi Drawer AI sang `width="min(520px, 100vw)"`, lưới biểu mẫu quản trị tự co giãn, nút mở menu/chuông đạt chuẩn chạm `40×40px` và có liên kết Cổng công khai + Thư viện số trong menu di động.
  - Mức độ: Trung bình · Trạng thái: **ĐÃ SỬA** (`a01bdb0`, `dc47095`, `93b5dfb`; kiểm chứng ở `390×844` trong `pvh-vong2.spec.ts`).

## AGY-BE

## Claude

- **CL-V2-01 — Mã thô tiếng Anh lọt ra giao diện** (Claude quét 8 vai trò × 21 trang, 11:50). Mong đợi: người dùng trường học chỉ thấy tiếng Việt. Trang/mã: Báo cáo (`UNEXCUSED_ABSENCE`, `EXCUSED_ABSENCE`, `PROFILE_SENSITIVE_READ`, `STAFF_PROFILE`, `AUTH_LOGIN`); Nội dung (`TIN_TUC`, `THONG_BAO`, `TUYEN_SINH`, `HOAT_DONG`); Tổ chuyên môn (`AM_NHAC`, `MI_THUAT`, `THE_DUC`, `VAN_PHONG`); Học vụ + trang chủ/hồ sơ GV (`CHUYEN_DE`, `CONG_NGHE`, `THE_DUC`, `HDTN_HN`); Hồ sơ hành chính (`XIN_CAP_BAN_SAO`); Trợ lý AI (`SCHOOL_POLICY`, `PUBLIC_NOTICE`). Mức: nên sửa trước 12:30. Giao: AGY.
- **CL-V2-02 — Chọn mặc định ngoài phạm vi gây 403 khi vừa vào trang.** GV `demo_school_staff_0001`: `/portal/hoc-ba` tự gọi học bạ HS #6345 (không thuộc lớp mình) → 403; `/portal/so-diem?tab=conduct` tự chọn lớp 225 → 403. Mong đợi: GVCN mở trang thấy ngay lớp chủ nhiệm/HS lớp mình; GVBM thấy lớp-môn được phân công; danh sách chọn chỉ gồm lớp/HS trong phạm vi. Mức: nên sửa trước 12:30. Giao: AGY (cần API danh sách lớp/HS theo phạm vi → hỏi AGY-BE nếu thiếu).
- **CL-V2-03 — So sánh với trường thật:** website thptphanvanhon.hcm.edu.vn không công bố cơ cấu tổ chức (trang "Cơ cấu tổ chức" ghi "Đơn vị chưa cập nhật"), tổ hợp môn, thời khóa biểu, ban giám hiệu (trang trống); PDF kế hoạch quý IV bị máy chủ chặn (403). Không có số liệu công khai để đối chiếu → cấu trúc dữ liệu đối chiếu theo văn bản quy định (TT22, TT32/2020, CT 2018). Ghi vào biên bản: **cần thầy cô cung cấp** danh sách tổ, số lớp/khối, tổ hợp môn, khung giờ để khớp đúng trường.
- **Đã kiểm, không lỗi:** 0 lỗi 5xx, 0 trang trắng/vỡ trên 8 vai trò × 21 trang; 401/403 trong console đều là chặn quyền đúng; log backend 0 ERROR.
