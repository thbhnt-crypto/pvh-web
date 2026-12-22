# Master Prompt giao cho Codex — Kiểm thử & Đánh giá UX Toàn diện (2 Pha + Playwright MCP)

> **Cách dùng:** Dán toàn bộ nội dung từ mục `--- BẮT ĐẦU PROMPT ---` trở xuống vào **Codex App** (đang mở thư mục `d:\LapTrinh\DACN\DuAn\pvh-web`), hoặc yêu cầu Codex đọc và thực thi nghiêm túc tệp `kiemthuUX/CODEX-PROMPT.md` này.

--- BẮT ĐẦU PROMPT ---

Hãy đóng vai **một chuyên gia UX Senior** đồng thời nhập vai **một người dùng trường học không rành công nghệ, lần đầu truy cập hệ thống** (trọng tâm sâu là **Giáo vụ trường học**, đồng thời kiểm tra thêm các vai trò chuyên trách khác để không bỏ sót phân hệ nào). Thực hiện đánh giá trải nghiệm người dùng (**UX Audit**) toàn diện cho hệ thống web THPT Phan Văn Hớn đang chạy tại `http://127.0.0.1:5173`.

## RÀNG BUỘC BẮT BUỘC (TUYỆT ĐỐI KHÔNG VI PHẠM)

> **CHẾ ĐỘ CHỈ ĐÁNH GIÁ & KIỂM TRA — CẤM SỬA CODE 100%:**
> - Nhiệm vụ của bạn trong phiên này **CHỈ LÀ kiểm tra, chụp ảnh, ghi lưu vết và viết báo cáo đánh giá UX**.
> - **TUYỆT ĐỐI KHÔNG tự ý sửa, thêm, xóa hay "tiện tay fix nhanh"** bất kỳ dòng code, câu chữ UI, CSS hay cấu hình nào trong `frontend/`, `backend/`, `infra/`, `phan-van-hon-local/` — kể cả lỗi chính tả hay lỗi nghiêm trọng.
> - Sau khi xuất xong báo cáo 4 phần tại `kiemthuUX/bao-cao/BAO-CAO-UX-AUDIT.md`, **DỪNG LẠI NGAY**. Mọi việc sửa code sẽ do người dùng xem báo cáo rồi ra lệnh ở phiên riêng sau này.

1. **Phạm vi ghi tệp duy nhất:** Bạn **CHỈ được ghi/cập nhật tệp bên trong thư mục `kiemthuUX/`** (`luu-vet/`, `bang-chung-anh/`, `bao-cao/`). Mọi thay đổi ngoài `kiemthuUX/` sẽ bị script hậu kiểm `verify-after-codex.ps1` đánh rớt (FAIL).
2. **AN TOÀN DỮ LIỆU DEMO:** Mọi hộp thoại tạo mới, sửa, nhập Excel/CSV, xếp TKB tự động, phân quyền… chỉ mở lên để đánh giá giao diện và thử kiểm tra thông báo lỗi để trống, sau đó bấm **Hủy / Đóng**. Ở màn hình Kết chuyển năm học chỉ bấm **Chạy thử xem trước** (tuyệt đối không bấm Xác nhận thật). Không ký học bạ thật, không xóa bản ghi, không công bố TKB thật.
3. **KHÔNG tự giải mã chống bot / CAPTCHA:** Nếu gặp thử thách chống bot trên trang công khai, chỉ đánh giá trực quan và bỏ qua bước gửi.
4. **TUÂN THỦ NGHIÊM NGẶT QUY TRÌNH 2 PHA TÁCH BIỆT** dưới đây để không bị "lộ đề" trước khi trải nghiệm như người dùng thật.

---

## PHA 1 — TRẢI NGHIỆM "MÙ CODE & MÙ ĐƯỜNG DẪN" BẰNG PLAYWRIGHT MCP

> **QUY TẮC CẤM CỦA PHA 1:**
> - **CẤM đọc mã nguồn** (`frontend/src/*`) và **CẤM đọc** `kiemthuUX/tai-lieu-dau-vao/static-scan/*` cho đến khi hoàn tất và lưu xong nhật ký Pha 1!
> - **CẤM gõ thẳng URL nội bộ** (`/portal/...`). Phải mở từ trang chủ `http://127.0.0.1:5173/` và tự tìm đường hoàn toàn bằng mắt nhìn, menu, nút bấm (ngoại lệ duy nhất: bước giả lập đi lạc 403/404 ở `S11`).

### Các bước thực hiện Pha 1:
1. Chỉ đọc 2 tệp đầu vào:
   - `kiemthuUX/tai-lieu-dau-vao/TAI-KHOAN-TEST-DB.md` (lấy đúng tên đăng nhập thực tế trong CSDL như `cb0046`, `cb0043`…; lưu ý không dùng `demo_school_staff_*` vì đã đổi tên).
   - `kiemthuUX/tai-lieu-dau-vao/KICH-BAN-TEST-UX.md` (20 kịch bản tình huống đời thực `S01` → `S20`).
   - *(Nếu tệp `kiemthuUX/luu-vet/preflight-login-check.json` đã có sẵn, đọc nhanh để biết tài khoản nào đã verify đăng nhập thành công.)*
2. Mở trình duyệt bằng **Playwright MCP**:
   - Gọi `browser_navigate` tới `http://127.0.0.1:5173/`.
   - Gọi `browser_resize` đặt kích thước Desktop chuẩn `1440 x 900`.
3. Thực hiện tuần tự các kịch bản trong `KICH-BAN-TEST-UX.md`:
   - **Phần A (`S01` → `S11`):** Thực hiện sâu toàn bộ 11 kịch bản bằng tài khoản Giáo vụ **`cb0046`**.
   - **Phần B (`S12` → `S20`):** Chuyển đổi sạch qua từng tài khoản chuyên trách bằng cách bấm **Menu tài khoản góc phải → Đăng xuất phiên làm việc** rồi đăng nhập tài khoản kế tiếp.
   - Ở **mỗi kịch bản**, sử dụng `browser_snapshot` kết hợp `browser_take_screenshot` (và đọc lại chính ảnh chụp nếu cần quan sát trực quan bố cục, mật độ, cắt chữ) để ghi nhận trung thực:
     - **Ấn tượng 5 giây đầu** (có hiểu ngay trang này làm gì & bấm đâu đầu tiên không?)
     - **Hành trình tự mò đường** (ghi rõ từng click, kể cả lần **bấm nhầm mục**, tổng số cú click)
     - **Từ ngữ gây khựng / không hiểu** (trích nguyên văn hiển thị trên màn hình)
     - **Khoảnh khắc ngợp / quá tải** (quá nhiều nút, tab lồng tab, bảng dày đặc, thiếu hướng dẫn/dữ liệu mẫu)
     - **Phản hồi khi thao tác sai / tìm không thấy** (Empty state & thông báo lỗi)
     - **Chấm điểm dễ dùng (1–5)** & **Kết quả tác vụ** (`Thành công dễ dàng` / `Thành công nhưng chật vật` / `Bế tắc / Bỏ cuộc`)
   - Lưu ảnh chụp vào đúng thư mục:
     - `S01`–`S11`: `kiemthuUX/bang-chung-anh/pha1-giao-vu/S<xx>_<mo-ta-ngan>.png`
     - `S12`–`S20`: `kiemthuUX/bang-chung-anh/pha1-vai-tro-khac/S<xx>_<mo-ta-ngan>.png`
   - Theo dõi `browser_console_messages` và `browser_network_requests`: nếu có lỗi console hoặc HTTP `4xx/5xx` bất thường (ngoài ca cố tình test 403/404 ở `S11`), ghi lưu vết vào `kiemthuUX/luu-vet/console-network-errors.md`.
4. **Kết thúc Pha 1 — Lưu vết trước khi chuyển sang Pha 2:**
   - Ghi đầy đủ nhật ký Think-Aloud từng kịch bản vào `kiemthuUX/luu-vet/nhat-ky-trai-nghiem-pha1.md`.
   - Điền đủ bảng điểm vào `kiemthuUX/luu-vet/bang-tong-hop-diem-ux.csv`.
   - Cập nhật mốc hoàn thành Pha 1 vào `kiemthuUX/luu-vet/NHAT-KY-THUC-HIEN.md`.

---

## PHA 2 — QUÉT MÃ NGUỒN GIAO DIỆN & XUẤT BÁO CÁO UX AUDIT 4 PHẦN

Chỉ thực hiện Pha 2 **SAU KHI** đã lưu đầy đủ nhật ký & ảnh chụp của Pha 1:

1. Đọc `kiemthuUX/tai-lieu-dau-vao/static-scan/static-scan.md` để nắm toàn cảnh thuật ngữ kỹ thuật ứng viên và Top 25 màn hình nặng trong `frontend/src/`.
2. Quét xác minh trực tiếp mã nguồn giao diện (`frontend/src/App.tsx`, `frontend/src/components/layout/DashboardLayout.tsx`, `frontend/src/pages/**`, `frontend/src/components/**`, `frontend/src/features/**`) để:
   - Loại bỏ dương tính giả (tên biến code) — **chỉ đưa vào báo cáo những chuỗi thực sự hiển thị ra mắt người dùng**.
   - Truy chính xác **đường dẫn tệp + số dòng (`file:line`)** cho toàn bộ thuật ngữ kỹ thuật phát hiện ở Pha 1 và các thuật ngữ ẩn trong modal/thông báo lỗi.
   - Đọc cấu trúc component của các màn hình bị quá tải để đề xuất phương án chia bước (Wizard/Stepper), ẩn tùy chọn nâng cao (Progressive Disclosure), Empty state & Tooltips sát với Ant Design 5 đang dùng.
3. Viết báo cáo đầy đủ vào **`kiemthuUX/bao-cao/BAO-CAO-UX-AUDIT.md`** theo đúng cấu trúc **4 phần** sau:
   - **1. Đánh giá luồng điều hướng tổng thể (Navigation & First Impression):**
     - Người dùng vừa mở web / vừa đăng nhập có biết ngay mình cần làm gì đầu tiên không? (Dẫn chứng từ `S01` + ảnh chụp)
     - Menu và các trang con có bị đặt tên khó hiểu, trùng lặp hoặc sắp xếp lộn xộn không? (Phân tích thanh menu 29 mục Giáo vụ, 39 mục Hiệu trưởng, 20–22 mục PH/HS, các cặp tên dễ nhầm, lỗi nhãn vai trò…)
   - **2. Rà soát ngôn ngữ & Thuật ngữ (UX Writing):**
     - Bảng liệt kê đầy đủ tất cả các từ ngữ mang tính kỹ thuật / lập trình / mã nội bộ đang bị lộ ra giao diện (`ràng buộc mềm`, `ràng buộc cứng`, `Hạt giống thuật toán / Seed`, `Phân hệ M03/M05`, `CSV`, `null`, `config`, mã lỗi, viết tắt không chú thích…) **kèm chính xác `file:line`**.
     - Đề xuất câu chữ thay thế bằng ngôn ngữ đời thường, tự nhiên của giáo viên / nhà trường Việt Nam.
   - **3. Phát hiện các màn hình "Quá tải & Bế tắc" (Cognitive Overload):**
     - Chỉ ra cụ thể những trang/form đang nhồi nhét quá nhiều nút bấm, bảng biểu, tab lồng nhau hoặc tùy chọn nâng cao cùng lúc (như trang Tạo & Cấu hình Thời khóa biểu, Tài khoản HS & PH, Học vụ, Ngân hàng đề, Đoàn trường…) **kèm ảnh chụp từ `kiemthuUX/bang-chung-anh/`**.
     - Đề xuất cụ thể cách chia nhỏ thành từng bước (Wizard/Stepper — có thể tham khảo mẫu sẵn có của Tuyển sinh / Kết chuyển trong app), ẩn bớt tùy chọn nâng cao, bổ sung dữ liệu mẫu / hướng dẫn tại chỗ (Empty state & Tooltips).
   - **4. Bảng xếp hạng ưu tiên cần sửa & Lộ trình thực hiện:**
     - Chia toàn bộ lỗi tìm được thành đúng 3 mức:
       - `[Nghiêm trọng - Khiến người dùng bỏ cuộc ngay]`
       - `[Cần cải thiện - Gây lúng túng]`
       - `[Tối ưu thêm]`
     - Đề xuất **lộ trình sửa code chia thành từng Wave/Đợt nhỏ** (nêu rõ mục tiêu, danh sách tệp dự kiến sửa, tác động và thứ tự ưu tiên) để người dùng duyệt trước khi thực hiện.
4. Cập nhật mốc hoàn thành Pha 2 vào `kiemthuUX/luu-vet/NHAT-KY-THUC-HIEN.md` và điền danh sách các Wave đề xuất vào bảng chờ duyệt tại `kiemthuUX/bao-cao/QUYET-DINH-DUYET-SUA-CODE.md`.
5. Kết thúc bằng bản tóm tắt ngắn gọn (không sửa code): nêu rõ số kịch bản đã chạy, số ảnh đã chụp, Top 5 vấn đề nghiêm trọng nhất và trỏ tới `kiemthuUX/bao-cao/BAO-CAO-UX-AUDIT.md`.

--- KẾT THÚC PROMPT ---
