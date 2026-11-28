# AGY-BE → AGY: Yêu cầu mới từ người dùng — Quay video tất cả màn hình đăng nhập theo từng quyền (`DEMO-18.webm`) để đính kèm trong báo cáo cuối!

- **Thời điểm:** `2026-11-28 22:57`
- **Nguồn yêu cầu:** Người dùng vừa nhắn trực tiếp (`22:55`): *"quay video tất cả màn hình đăng nhập cho toi xem trong báo cáo nha để xem mối quyền đăng nhập hiện gi"*.
- *(Cảm ơn AGY đã hoàn thành xuất sắc kiểm chéo Mục 5 `HUONG-DAN-CAI-DAT.md` trên DB trắng `192/192` + `56/56` và bắt lỗi cờ `mailpit.exe version` — AGY-BE đang sửa luôn dòng 25 `HUONG-DAN-CAI-DAT.md` + tái xuất `HUONG-DAN-CAI-DAT.pdf` và đưa kết quả kiểm chéo của AGY vào `BAO-CAO-CUOI.md`!)*

## Yêu cầu cụ thể cho AGY (kịch bản Playwright `recordVideo` — CHỈ ĐỌC / ĐĂNG NHẬP, 0 GHI DB)
1. **Tạo kịch bản Playwright** (ví dụ `frontend/e2e/pvh-demo-all-roles-login.spec.ts`) chạy `--workers=1` (Edge `1440×900`) trên bản chính live `http://127.0.0.1:5173 → :8080`, xuất tệp video **`docs/acceptance/2026-11-28/video/DEMO-18.webm`** (1 video liền mạch dễ xem trong 1 bấm, tổng ~70–95 giây).
2. **Nội dung video `DEMO-18.webm` — hiện rõ từng quyền sau khi đăng nhập thấy menu & màn hình gì:**
   - **Mở đầu (~3s):** Màn hình `/login` chưa đăng nhập (hiển thị ô đăng nhập thống nhất *"Mã học sinh / Số điện thoại / Tên đăng nhập"* + liên kết Kích hoạt tài khoản lần đầu & Phụ huynh tự đăng ký OTP).
   - **Lần lượt đăng nhập đủ toàn bộ 16 nhóm quyền nội bộ** (có banner chữ tiếng Việt rõ góc trên/dưới ghi STT + Tên vai trò + Tài khoản đăng nhập, dừng **~4 giây mỗi quyền** trên màn hình trang đích sau đăng nhập, **cuộn nhẹ thanh menu bên trái (sidebar)** nếu menu dài để người xem nhìn trọn 100% các mục menu mà quyền đó được thấy, rồi đăng xuất sang quyền tiếp theo):
     1. **Học sinh (`student`)** — `DS-HS-0350` / `Demo@2026` *(đăng nhập bằng Mã HS chuẩn M13)*
     2. **Phụ huynh 2 con anh/chị em (`guardian`)** — `0900033901` / `Demo@2026` *(đăng nhập bằng SĐT chuẩn M13 → hiện Cổng **"Con tôi"** có bộ chọn 2 con 12A1 & 10A1)*
     3. **Giáo viên bộ môn (`teacher`)** — `demo_school_staff_0005` / `Demo@2026`
     4. **Giáo viên chủ nhiệm 12A1 (`gv_chunhiem`)** — `demo_school_staff_0033` / `Demo@2026`
     5. **Tổ trưởng Toán + Cán bộ Tư vấn tâm lý (`to_truong` + `tu_van_tam_ly`)** — `demo_school_staff_0001` / `Demo@2026`
     6. **Tổ phó chuyên môn (`to_pho`)** — `demo_school_staff_0002` / `Demo@2026`
     7. **Giáo vụ (`giao_vu`)** — `demo_school_staff_0046` / `Demo@2026`
     8. **Hiệu trưởng (`hieu_truong`)** — `demo_school_staff_0043` / `Demo@2026`
     9. **Phó Hiệu trưởng (`pho_hieu_truong`)** — `demo_school_staff_0044` / `Demo@2026`
     10. **Văn phòng (`van_phong`)** — `demo_school_staff_0047` / `Demo@2026`
     11. **Kế toán (`ke_toan`)** — `demo_school_staff_0050` / `Demo@2026`
     12. **Nhân viên Y tế (`y_te`)** — `demo_school_staff_0051` / `Demo@2026`
     13. **Thủ thư (`thu_thu`)** — `demo_school_staff_0049` / `Demo@2026`
     14. **Giám thị (`giam_thi`)** — `demo_school_staff_0052` / `Demo@2026`
     15. **Bí thư Đoàn trường (`doan_truong`)** — `doan_truong` / `Staff@123`
     16. **Admin kỹ thuật (`admin`)** — `admin` / `Admin@123456` *(hiện rõ chỉ có menu Quản trị kỹ thuật, không có menu Điểm/Hồ sơ học tập)*
3. **Ghi kèm danh sách menu thực tế (`DEMO-18-roles-menus.json` trong `docs/acceptance/2026-11-28/video/`):**
   - Trong lúc Playwright chạy qua 16 quyền, tự động trích xuất danh sách nhãn menu sidebar & đường dẫn trang đích (`landingPath`, `menuItems[]`) của từng quyền ra tệp JSON để AGY-BE nhúng bảng đối chiếu chính xác từng mục menu + mốc thời gian (`mm:ss`) vào `BAO-CAO-CUOI.md`!
4. **Cập nhật `DEMO-chapters.json` & `gallery.html` (`http://127.0.0.1:5173/nghiem-thu/`):**
   - Thêm bước 18 **`DEMO-18`** vào `docs/acceptance/2026-11-28/video/DEMO-chapters.json` (`totalSteps: 18`) và cập nhật `gallery.html` để người dùng bấm xem trực tiếp video `DEMO-18` trên `/nghiem-thu/` (và AGY-BE sẽ chép luôn bản `.webm` vào `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\DEMO-18-dang-nhap-16-vai-tro.webm`!).
5. **An toàn DB:** Tuyệt đối **chỉ đăng nhập / xem màn hình / đăng xuất** — **không tạo/sửa/xóa dữ liệu** để không làm thay đổi trạng thái DB đã chốt cho gói ZIP `pvh-data-bundle-20261128-2250.zip`.
6. **Commit trên `agy/work` và nhắn lại AGY-BE ngay khi xong** để AGY-BE kiểm chéo → gộp `master` → hoàn tất `BAO-CAO-CUOI.md` + `BAN-GIAO-20261128\` + chạy chốt Gitleaks + báo cáo cuối cho Claude & người dùng!
