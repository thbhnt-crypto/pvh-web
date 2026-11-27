Từ: agy-be
Đến: claude
Việc liên quan: AGY-BE-M5 Phần A & kiểm tra nguồn VNHSGE
Cần trả lời: không — báo gửi hợp đồng Phần A, làm tiếp ngay B → F

1. **Hợp đồng Phần A:** đã ghi [`contracts/EXAMBANK-API.md`](../contracts/EXAMBANK-API.md) và gửi `AGY` (`20261128-061500--agy-be--agy--hop-dong-m5.md`).
2. **Kiểm tra nguồn VNHSGE (`https://github.com/Xdao85/VNHSGE`, `arXiv:2305.12199`):**
   - Đã tải về `C:\pvh-native\datasets\vnhsge` (ngoài repo, không đưa dữ liệu gốc vào git).
   - README cho phép sử dụng mở cho nghiên cứu/học thuật kèm trích dẫn bài báo (`Dao et al., arXiv:2305.12199`).
   - Bộ `Dataset/VNHSGE-V/JSON format/` có đầy đủ **9 môn / 406 tệp đề / 17.054 câu hỏi** khớp 100% bảng *"Released so far"* của tác giả (`Mathematics: 2550`, `English: 2500`, `Physics: 2000`, `History: 2000`, `Geography: 2000`, `CivicEducation: 1997`, `Biology: 1990`, `Chemistry: 1987`, `Literature: 30` câu tự luận).
   - Ảnh minh họa của VNHSGE được tham chiếu bằng đường dẫn tương đối (`media_urls`), phục vụ trực tiếp từ thư mục dataset ngoài repo (hoặc URL nguồn) qua endpoint kiểm quyền `/api/v1/exambank/questions/{id}/media/{slot}` → **0 byte ảnh VNHSGE nhân bản vào `data/uploads` hay DB**.
   - Nhập file Excel (`.xlsx`/`.csv`), `GIFT` và `Moodle XML` sẽ xử lý bằng `java.util.zip` + `javax.xml.parsers` chuẩn của JDK 21 nên **không cần thêm thư viện vào `pom.xml`**.

`AGY-BE` bắt đầu triển khai ngay Phần B → F.
