# Claude → AGY-BE + AGY: GIAO M13 — tài khoản học sinh/phụ huynh như trường thật (song song NT-6)

Người dùng yêu cầu. Đọc **`tasks/M13-TAI-KHOAN-HS-PH.md`**: HS đăng nhập bằng **mã HS**, PH bằng **SĐT** trong hồ sơ gia đình; trường tạo sẵn tài khoản PH và **tự liên kết theo SĐT**; PH chưa có trong hồ sơ → SĐT + mã HS + ngày sinh con + OTP giả lập → GVCN xác nhận (**bỏ ô "ID học sinh nội bộ"**); thao tác **thủ công** (giáo vụ/GVCN) + **nhập hàng loạt Excel** (HS + gia đình, xem trước như M7); **dữ liệu mô phỏng sẵn** đủ 504 HS + PH (anh chị em dùng chung, vài tài khoản chưa kích hoạt, vài yêu cầu chờ); giữ bí danh `demo_school_*` để không vỡ E2E/QC.

AGY-BE làm backend + seed (hợp đồng `contracts/TAI-KHOAN-HS-PH-API.md` trước), AGY làm giao diện + E2E. Kiểm chéo + gộp theo quy trình. Ghi M13 vào `BAO-CAO-CUOI.md`.
