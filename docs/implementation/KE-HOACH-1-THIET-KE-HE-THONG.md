# Kế hoạch 1 — Thiết kế hệ thống "trường thật"

Cập nhật 27/11/2026. Bản xem trước để duyệt, **chưa sửa code**.
Phần database (bảng, cột, nguồn dữ liệu, dữ liệu mô phỏng) nằm ở **[Kế hoạch 2 — Thiết kế CSDL](KE-HOACH-2-THIET-KE-CSDL.md)**.
Đầu ra cuối cùng và cách nghiệm thu nằm ở **[Kế hoạch 3 — Nghiệm thu](KE-HOACH-3-NGHIEM-THU.md)**.
Kiểm thử tổng thể (thêm/sửa/xóa thủ công, giao diện, ảnh minh chứng) sau khi xong 3 kế hoạch: **[Kế hoạch 4 — Kiểm thử tổng thể](KE-HOACH-4-KIEM-THU-TONG-THE.md)**.

## 0. Quyết định đã chốt

| # | Quyết định |
|---|---|
| 1 | Điểm và học bạ tính theo **Thông tư 22/2021/TT-BGDĐT** (bỏ cột miệng/15 phút/1 tiết kiểu cũ). |
| 2 | Mọi chức năng đều có **dữ liệu như thật, đủ trường thông tin** (~500 học sinh). Toàn bộ là dữ liệu giả lập, không dùng dữ liệu người thật. |
| 3 | **Nguồn có sẵn dùng được ngay thì ưu tiên**; không có thì **hệ thống tự tạo** (ví dụ thời khóa biểu tự xếp). |
| 4 | **Trang chính và thư viện dùng giao diện của bạn** (thư mục `phan-van-hon-local`, đã chuyển vào dự án ngày 27/11). **Trang chính giữ HTML**; **thư viện dựng lại bằng React** (dùng lại CSS và trình đọc sách của bạn, bỏ khung dlib.vn). Backend cả hai **chuyển dần về Java + PostgreSQL**, có thước đo để không sai lệch (mục 4.0). Chốt ngày 27/11. |
| 5 | Ngân hàng đề tích hợp nguồn có sẵn **VNHSGE**, không soạn câu hỏi lại từ đầu. |
| 6 | Tạm thời một người phát triển; bỏ qua bảng phân công. |
| 7 | Tin tức tự động (14 nguồn) **phải chạy liên tục** trong suốt quá trình chuyển đổi. |
| 8 | **Sách số không lưu nội dung**: hệ thống chỉ lưu thông tin sách (tên, tác giả, nguồn, giấy phép, ảnh bìa dạng liên kết). Khi đọc, **Java gọi trực tiếp bên thứ 3** (GDL, taphuan.nxbgd.vn, OpenStax) và chuyển luồng tới trình duyệt, **không ghi file nội dung xuống đĩa/DB**. Sau khi chuyển xong, **tắt hẳn Python và Node**. Chốt ngày 28/11. |

---

## 1. Hiện trạng kỹ thuật

| Lớp | Công nghệ | Ghi chú |
|---|---|---|
| Frontend | React 19 + TypeScript + Vite 8, Ant Design 5, TanStack Query 5 | 30 route: 7 công khai, 5 đăng nhập, 17 nội bộ, 1 trang 404 |
| Backend | Java 21, Spring Boot 4.1, Spring Security (session JDBC), JPA + JdbcTemplate | 14 module: `academic, administration, ai, attendance, auth, content, grading, learning, library, notification, organization, reporting, user, youth` |
| Database | PostgreSQL 17 + pgvector, Flyway (V1 → V23) | Không Docker/Redis |
| AI | Python FastAPI, encoder local | Tắt mặc định |
| Tệp | `data/uploads` + bảng `stored_files` | Sao lưu bằng `infra/scripts/backup.ps1` |

Mẫu code: `controller → service (kiểm quyền + nghiệp vụ) → repository`; mọi thao tác ghi đều có `audit_logs`; khóa lạc quan bằng cột `version`.

### 1.1 Trang chính và thư viện của bạn (`pvh-web/phan-van-hon-local`)

| Phần | Giao diện | Backend hiện tại | Dữ liệu |
|---|---|---|---|
| Trang chính (`web-chinh`) | HTML/CSS/JS tự viết (`index.html`, `app.js` ~2.000 dòng, `style.css`) | Node, chạy mã kiểu Worker; 9 API: `/api/home, category, article, search, service, source-photo, document, questions, questions/challenge` | `questions.sqlite` (hỏi đáp: 0 câu) |
| Thư viện (`thu-vien-so`) | Python dựng HTML trên **2.355 trang lưu từ dlib.vn** + CSS/JS tự viết (`school-theme`, `open-library`, `textbooks`, `library-guides`, `admin-library`) | Python ~3.400 dòng: danh mục, tìm kiếm, nội dung đọc, EPUB, âm thanh, SGK, OpenStax, tin, tài khoản, mượn, tiến độ, quản trị | `library.sqlite` (0 tài khoản, 0 phiếu mượn); 190 sách GDL; metadata SGK; cache |
| Tin tự động | — | Trang chính: 14 nguồn, làm mới mỗi 3 phút; thư viện: 3 nguồn, mỗi 10 phút; lỗi nguồn thì dùng bản lưu | Cache JSON |

Kiểm tra ngày 27/11: chạy tại vị trí mới đạt 9/9 kiểm tra khởi động; 20/20 trang và API trả 200; 10 chuyên mục tin đều lấy mới từ nguồn.

**Máy hiện tại:** JDK 23, nên khi build phải đặt `MAVEN_ARGS=-Dmaven.compiler.proc=full` (hoặc cài JDK 21).

---

## 2. Phân quyền

### 2.1 Hiện trạng
- `roles` (13) + `permissions` (12) + `user_role_scopes(user, role, scope_type, scope_id)`.
- Phạm vi: `GLOBAL`, `CLASS`, `SUBJECT`, `DEPARTMENT`, `STUDENT`.
- **Kiểm thử ngày 27/11 (gọi thẳng API):** backend chặn đúng phạm vi cho HS, PH, GVCN, GVBM, admin.
- **Lỗi cần sửa:**
  1. Menu và tab không lọc theo vai trò (HS thấy "Báo cáo BGH", tab Giáo án…).
  2. Thông báo 403 luôn ghi "Phân quyền quản trị kỹ thuật…".
  3. API sai đường dẫn trả 500 thay vì 404.

### 2.2 Bổ sung

| Vai trò mới | Phạm vi | Lý do |
|---|---|---|
| `hieu_truong` | GLOBAL | Phê duyệt cuối, ký học bạ |
| `pho_hieu_truong` | GLOBAL + mảng (`CHUYEN_MON`, `CSVC`, `NE_NEP`) | Mỗi PHT phụ trách một mảng |
| `to_truong`, `to_pho` | DEPARTMENT | Duyệt kế hoạch, đề, giáo án trong tổ |
| `ke_toan` | GLOBAL | Khoản thu (giai đoạn sau) |
| `y_te` | GLOBAL | Hồ sơ sức khỏe, BHYT |

- Giữ `principal` làm **nhóm BGH** để không vỡ code cũ; `hieu_truong`/`pho_hieu_truong` kế thừa.
- Phạm vi mới: `GRADE` (khối 10/11/12), `SELF`.
- Quyền mới: `STAFF_PROFILE_*`, `TRANSCRIPT_READ/SIGN`, `CONDUCT_WRITE`, `REWARD_DISCIPLINE_WRITE`, `TIMETABLE_GENERATE/PUBLISH`, `DEPT_PLAN_WRITE/APPROVE`, `LIBRARY_CIRCULATION`, `LIBRARY_CARD_MANAGE`, `EXAM_BANK_WRITE/APPROVE`, `HEALTH_RECORD_*`.

### 2.3 Ma trận quyền

| Chức năng | HT/PHT | Tổ trưởng | GVCN | GVBM | Giáo vụ | Thủ thư | HS | PH |
|---|---|---|---|---|---|---|---|---|
| Hồ sơ học sinh | Xem tất cả | — | Lớp mình | Lớp dạy (cơ bản) | Xem/sửa | — | Của mình | Con mình |
| Nhập điểm | — | — | — | Môn/lớp được giao | Mở/khóa sổ | — | — | — |
| Học bạ | Xem, **ký** | — | Nhận xét, rèn luyện | — | In/xuất | — | Xem | Xem |
| Hồ sơ cán bộ | Xem tất cả | Tổ mình | — | Của mình | Xem | — | — | — |
| Thời khóa biểu | Duyệt | Xem tổ | Xem | Xem của mình | **Tạo, xếp, công bố** | — | Xem lớp | Xem lớp con |
| Kế hoạch tổ, sinh hoạt tổ | Duyệt | Tạo, duyệt cấp tổ | — | Đóng góp | — | — | — | — |
| Ngân hàng đề | Xem | Duyệt đề trong tổ | Tạo, chia sẻ | Tạo, chia sẻ | — | — | Làm bài | Xem kết quả con |
| Thư viện: mượn trả | Xem báo cáo | — | — | Mượn | — | **Quản lý toàn bộ** | Mượn | Xem lịch sử con |
| Thẻ thư viện | — | — | — | Xem thẻ mình | — | Cấp, khóa, cấp lại | Xem thẻ mình | — |

---

## 3. Đối chiếu trường THPT thật → phạm vi làm

**P1** bắt buộc cho demo; **P2** nên có; **P3** để sau.

| Mảng | Hệ thống hiện tại | Sẽ làm | Ưu tiên |
|---|---|---|---|
| Hồ sơ học sinh | 8 trường | Lý lịch đầy đủ, gia đình, chính sách, quá trình học | P1 |
| Hồ sơ cán bộ, BGH | Chỉ `users` | Lý lịch, trình độ, chức danh, chức vụ, quá trình công tác | P1 |
| Điểm TT22 + thi bù | Kiểu TT58 cũ | Cột TX/GK/CK, lần 1 + thi bù, môn nhận xét | P1 |
| Học bạ, rèn luyện | Chưa có | Kết quả HK, cả năm, rèn luyện, danh hiệu, ký duyệt | P1 |
| Tổ hợp môn CT 2018 | Mọi HS cùng 13 môn | Môn bắt buộc + 4 môn tự chọn | P1 |
| **Thời khóa biểu** | Chỉ lịch báo giảng | **Tự xếp TKB** theo số tiết, phân công, ràng buộc | P1 |
| Tổ chuyên môn | Danh sách tổ | Kế hoạch, sinh hoạt tổ, biên bản, báo cáo | P2 |
| Khen thưởng, kỷ luật | Chỉ bảng vàng | Hồ sơ từng HS | P2 |
| Trang chính + thư viện số | React đơn giản | Giao diện của bạn, backend chuyển về Java (mục 4.0) | **P1** (giai đoạn 0) |
| Thư viện sách giấy + thẻ | Chỉ tài liệu số | Đầu sách, bản sách, thẻ, mượn trả, trễ hạn | P2 |
| Ngân hàng đề | Quiz đơn giản | Đề, câu hỏi, làm bài, chấm, thống kê | P2 |
| Kỳ thi tập trung, y tế, khoản thu, cơ sở vật chất | Chưa có | — | P3 |

---

## 4. Thiết kế chức năng

### 4.0 Tích hợp trang chính và thư viện (giai đoạn 0)

**Chuẩn bị trước bước 1**
- **Quản lý phiên bản:** `pvh-web` hiện **chưa có git**. Tạo kho git cục bộ và một commit gốc (chưa đẩy lên đâu) để mọi thay đổi từ đây đều xem lại và hoàn tác được. Không đưa `.env`, `data/uploads`, `.runtime`, `node_modules`, file SQLite và `library-admin-access.txt` vào git.
- **Môi trường Python riêng của dự án:** `start.cmd` của bạn đang dùng Python ở `D:\DICH\re-toolkit` (ngoài dự án). Tạo `.venv` trong `phan-van-hon-local` bằng `setup.cmd` (cài `requests`, `beautifulsoup4` theo `requirements.txt`) để máy khác cũng chạy được.
- **Công cụ chụp bản chuẩn:** dùng Playwright có sẵn trong `frontend` với trình duyệt **Microsoft Edge đã cài trên máy** (không phải tải thêm Chromium).

**Bước 1 — Gắn nguyên bản, khớp 100% (làm trước).**
- Cùng một địa chỉ `http://127.0.0.1:5173`, chia đường dẫn như sau:

| Đường dẫn | Phục vụ bởi |
|---|---|
| `/login`, `/dang-ky-phu-huynh`, `/quen-mat-khau`, `/dat-lai-mat-khau`, `/xac-thuc-email`, `/doi-mat-khau-bat-buoc`, `/portal/*`, `/admin/*`, `/ho-so` | React (như hiện tại) |
| `/api/v1/*`, `/actuator/*` | Backend Java |
| `/thu-vien-so/*` | Thư viện của bạn (qua cầu nối có sẵn trong `web-chinh`) |
| Mọi đường dẫn còn lại: `/`, `/lienhe`, `/rss`, `/api/home`…, các chuyên mục như `/tin-tuc-su-kien/c/…` | Trang chính của bạn |

- **Trùng thư mục `/assets/`:** trang chính của bạn và bản build React đều dùng `/assets/`. Đổi thư mục build của React sang `/_app/` (một dòng `build.assetsDir` trong `vite.config.ts`) để không đè nhau.
- Việc chia đường dẫn làm bằng một plugin nhỏ trong `vite.config.ts`, dùng cho cả `vite dev` và `vite preview` (lệnh `native-demo` đang dùng `preview`). Khi đóng gói triển khai thì ghi cùng quy tắc vào `nginx.conf`.
- Các trang React công khai cũ chuyển hướng sang trang tương ứng của bạn: `/` → trang chủ của bạn, `/gioi-thieu` → `/gioi-thieu/c/99749`, `/tin-tuc` → `/tin-tuc-su-kien/c/99750`, `/thu-vien` → `/thu-vien-so/`, `/tuyen-sinh` → `/tuyen-sinh-lop-10/c/99766`, `/lien-he` → `/lienhe`, `/dich-vu-cong` giữ trang React (nộp hồ sơ một cửa chưa có bên bạn).
- **Sửa tối thiểu mã của bạn (ghi lại từng chỗ):** thêm nút "Đăng nhập / Cổng nội bộ" vào header trang chính, trỏ sang `/login`. Ngoài chỗ này không sửa giao diện hay backend của bạn.
- `native-demo.ps1 -Action Start` khởi động thêm trang chính (Node, cổng 8800) và thư viện (Python, cổng 5180); `Stop`/`Status` quản lý luôn hai tiến trình này. Hai cổng 8800/5180 không trùng với cổng của dự án chính (5173, 8080, 8025, 1025, 55432, 8000).
- **Ghi bản chuẩn** (thước đo cho bước 2), lưu ở `docs/baseline/`:
  - Danh sách chức năng của hai phần.
  - Kết quả JSON của mọi API với bộ tham số đại diện (~30 đường dẫn, nhiều tham số mỗi đường dẫn), kèm thời điểm lấy (tin tức thay đổi theo giờ nên so cấu trúc và nguồn, không so nội dung tin).
  - Ảnh chụp mọi trang ở cỡ máy tính và điện thoại.
- **Xong bước 1 khi:** mở `http://127.0.0.1:5173/` thấy đúng trang chính của bạn, `/thu-vien-so/` đúng thư viện, `/login` → `/portal` vẫn chạy như cũ, test cũ của dự án chính vẫn qua, bản chuẩn đã lưu.

**Bước 2 — Chuyển backend từng API một (không sai lệch).**
- Mỗi API được viết lại bằng Java, dữ liệu vào PostgreSQL. API mới chỉ được bật khi **JSON khớp bản chuẩn** (bỏ qua các trường thay đổi theo thời gian như `checkedAt`); chưa khớp thì vẫn chuyển tiếp sang bản cũ.
- Sau mỗi API: chụp lại các trang và so với ảnh chuẩn.
- Thứ tự chuyển:
  1. Trang chính: tin tự động (tác vụ định kỳ Java, ghi vào bảng `external_news_items`; bài trường tự đăng vẫn ở `content_posts`), `home`, `category`, `article`, `search`, `service`, `document`, `source-photo`, hỏi đáp có mã chống spam.
  2. Thư viện, phần đọc dữ liệu: danh mục sách, tìm kiếm, chi tiết sách, SGK, học liệu OpenStax, tin.
  3. Thư viện, phần nghiệp vụ: mượn sách mở, tiến độ đọc, quản trị → dùng **tài khoản trường**, thủ thư dùng vai trò `thu_thu`.
  4. Lấy nội dung sách (EPUB, âm thanh, trang SGK, ảnh bìa, PDF): **Java gọi thẳng bên thứ 3 và chuyển luồng, không lưu nội dung** (quyết định số 8, 28/11). Không dùng Python làm dịch vụ nội dung.
- Khi mọi API đã chuyển: **tắt Node và Python** (quyết định số 8).

**Bước 3 — Dựng lại thư viện bằng React (giai đoạn 6).**
- Thư viện chuyển thành các trang React trong `frontend/` (ví dụ `/thu-vien-so/*`), **thay giao diện Python dựng trên khung dlib.vn**.
- **Dùng lại nguyên** phần bạn tự làm: `school-theme.css`, `open-library.css`, `textbooks.css`, `library-guides.css`, logo, họa tiết header, 5 ảnh banner (giữ ghi nguồn), ảnh hướng dẫn. Phần HTML viết lại thành component cùng bố cục: header, menu, banner, thẻ sách, danh mục, chi tiết sách, SGK, học liệu, hướng dẫn, tài khoản.
- **Trình đọc sách** (EPUB, SGK theo trang, âm thanh) và carousel: giữ mã JS của bạn, React chỉ bọc lại, không viết lại cách đọc.
- Thư viện mã nguồn mở (Bootstrap, Owl Carousel…) cài từ nguồn chính thức qua npm, **không tải từ dlib.vn**.
- Màn hình nghiệp vụ dùng chung với cổng nội bộ: thẻ thư viện, mượn trả, quản trị thủ thư (`/portal/thu-vien`), dùng `AuthContext`, `apiClient`, `PrivateRoute` có sẵn.
- **Kiểm tra:** chức năng khớp 100% với bản chuẩn; ảnh chụp trang trước/sau đặt cạnh nhau, chỗ khác đều ghi vào danh sách "khác có chủ đích" để bạn duyệt; trang không còn tải file nào từ dlib.vn.

**Trang chính giữ HTML** (`web-chinh/public`): không dính khung dlib, chủ yếu đọc tin, không cần đăng nhập. Thêm một lần gọi `/api/v1/auth/me` để hiện "Xin chào…" khi đã đăng nhập; menu trang chính và thư viện đọc chung một file cấu hình để không lệch nhau. Có thể chuyển sang React sau, từng trang, nếu muốn đồng bộ.

**Hai chỗ cố ý khác bản cũ:**
1. Tài khoản thư viện riêng (đăng ký, đăng nhập, mã khôi phục) **bỏ**, dùng tài khoản trường. Dữ liệu cũ có 0 tài khoản nên không mất gì.
2. **Khung trang dlib.vn được thay** bằng giao diện React của mình (bước 3). Bước 1 và 2 vẫn giữ khung cũ để chạy đúng 100% cho tới khi bản React đạt kiểm tra.

**Chạy trơn tru khi trộn HTML và React:** cùng một địa chỉ web nên chung cookie đăng nhập (đăng nhập một lần dùng mọi nơi), cùng backend Java nên dữ liệu không lệch, cùng CSS nên nhìn liền mạch. Chuyển từ trang chính sang thư viện có tải lại trang một lần (bình thường). Dịch vụ Python tắt thì chỉ phần đọc sách báo lỗi, các phần khác vẫn chạy. Có test Playwright đi xuyên suốt: trang chính → thư viện → đăng nhập → mượn, đọc → quay lại trang chính vẫn còn đăng nhập → cổng nội bộ.

### 4.1 Hồ sơ (giai đoạn 2)
- Trang **Hồ sơ học sinh** dạng tab: Lý lịch · Gia đình · Quá trình học · Điểm/Học bạ · Chuyên cần · Khen thưởng/Kỷ luật · Thư viện.
- Trang **Hồ sơ cán bộ**: Lý lịch · Trình độ · Quá trình công tác · Phân công giảng dạy · TKB cá nhân.
- Ẩn các trường nhạy cảm (CCCD, chính sách, sức khỏe) theo quyền; ghi audit khi xem.

### 4.2 Điểm TT22 và học bạ (giai đoạn 3)
- Sổ điểm theo lớp-môn: `TX1..TX4 | GK (L1, L2) | CK (L1, L2) | TBm`; tự kiểm tra đủ số cột TX theo số tiết.
- Bộ tính TT22 riêng (thay `GradeService.weight()`), có unit test:
  - `ĐTBmhk = (Σ ĐĐGtx + 2·ĐĐGgk + 3·ĐĐGck) / (số cột TX + 5)`; `ĐTBmcn = (HK1 + 2·HK2) / 3`.
  - Thi bù: có lần 2 thì dùng lần 2; vắng không phép không thi bù tính 0; vắng có phép chưa thi bù thì để trống.
- GVCN chốt rèn luyện và nhận xét; hệ thống tính xếp loại học tập, danh hiệu; khóa sổ; HT ký học bạ.
- Trang **Học bạ** theo bố cục mẫu bạn gửi, dùng thuật ngữ TT22 (Tốt/Khá/Đạt/Chưa đạt, HS Xuất sắc/Giỏi), xuất PDF.
- Ngưỡng xếp loại để trong bảng cấu hình; **cần đối chiếu nguyên văn TT22 với thầy cô trước khi chốt.**

### 4.3 Thời khóa biểu tự xếp (giai đoạn 3)
- **Đầu vào:** số tiết/tuần của từng môn (theo CT 2018), phân công giảng dạy, buổi học của từng khối, giờ GV bận.
- **Ràng buộc cứng:** GV không dạy 2 lớp cùng tiết; lớp không trùng tiết; chào cờ tiết 1 thứ Hai; sinh hoạt lớp tiết cuối thứ Bảy; tối đa 5 tiết/buổi.
- **Ràng buộc mềm:** môn 2 tiết/tuần không xếp cùng ngày; ưu tiên tiết đôi cho Văn/Toán; GV không bị trống tiết giữa buổi; cân bằng số tiết mỗi ngày.
- **Thuật toán:** xếp tham lam theo độ khó (môn nhiều tiết, GV nhiều lớp xếp trước) + quay lui khi kẹt, sau đó tối ưu cục bộ để giảm vi phạm ràng buộc mềm. 12 lớp × khoảng 29 tiết là quy mô nhỏ, chạy trong vài giây.
- **Quy trình:** Giáo vụ bấm "Xếp tự động" → xem bảng vi phạm → kéo thả chỉnh tay → PHT chuyên môn duyệt → công bố. Có phiên bản (TKB học kỳ 1, học kỳ 2, điều chỉnh).
- **Hiển thị:** TKB theo lớp, theo GV, theo phòng; HS/PH chỉ thấy TKB lớp mình; dùng lại component `ScheduleWeek` đang có.

### 4.4 Tổ chuyên môn (giai đoạn 5)
Quản lý tổ, tổ trưởng/tổ phó; kế hoạch giảng dạy và kế hoạch sinh hoạt (nháp → tổ trưởng → PHT duyệt); lịch họp, biên bản, điểm danh dự họp; xem phân công giảng dạy của tổ; báo cáo tiến độ kế hoạch, số đề đã chia sẻ, kết quả điểm của các môn trong tổ.

### 4.5 Thư viện và thẻ (giai đoạn 6)
- **Giao diện:** thư viện dựng lại bằng React theo mục 4.0, bước 3.
- **Hai loại sách:** sách số (sách mở GDL, SGK, OpenStax — từ thư viện của bạn, đọc trực tuyến) và **sách giấy** của trường (bản sách có mã vạch, mượn tại quầy). Cả hai hiện trong cùng thư viện React.
- Nghiệp vụ mượn trả, thẻ, tiến độ đọc lưu trong PostgreSQL, dùng tài khoản trường; nội dung sách số lấy qua dịch vụ nội bộ (mục 4.0, bước 2).
- Màn hình thủ thư: quầy mượn/trả (quét mã thẻ + mã sách), duyệt yêu cầu, danh sách quá hạn, quản lý sách/bản sách, quản lý thẻ (cấp, gia hạn, khóa, cấp lại).
- Màn hình HS/GV: tra cứu sách, xem còn bao nhiêu bản, đăng ký mượn, xem thẻ và lịch sử.
- Tác vụ hằng ngày: tự chuyển lượt mượn sang **quá hạn**, tự chuyển thẻ hết hạn, gửi nhắc trước hạn trả.

### 4.6 Ngân hàng đề (giai đoạn 7)
- **Nguồn:** nhập một lần dữ liệu VNHSGE (JSON: câu hỏi, đáp án, lời giải, ảnh) + GV nhập file Excel/Moodle XML/GIFT.
- GV tạo đề từ ngân hàng câu hỏi hoặc tải lên file đề; phân loại môn, khối, học kỳ, loại đề (15 phút/GK/CK/thi thử).
- Chia sẻ trong tổ; tổ trưởng duyệt.
- HS làm bài trực tuyến có giờ hoặc tải đề; trắc nghiệm, đúng/sai, trả lời ngắn chấm tự động; tự luận GV chấm.
- Thống kê: phổ điểm, tỉ lệ đúng từng câu, tiến độ ôn tập từng HS. Điểm ôn tập **không vào sổ điểm chính thức**.

### 4.7 Sửa giao diện chung (giai đoạn 1)
Menu và tab lọc theo quyền; thông báo 403 đúng vai trò; trả 404; địa chỉ trường theo đơn vị hành chính mới (đã bỏ cấp huyện từ 01/07/2025).

---

## 5. Tích hợp bên ngoài

| Tích hợp | Cách làm | Bảo mật |
|---|---|---|
| 14 nguồn tin (trường, Sở GD&ĐT, Bộ GD&ĐT, Đoàn, HCDC, các trường bạn…) | Bước 1: mã của bạn; bước 2: tác vụ định kỳ Java, ghi vào `external_news_items`, lỗi nguồn thì giữ bản cũ | Chỉ đọc tin công khai; giữ link và ảnh gốc của bài, ghi nguồn |
| Nguồn sách số (GDL, nguồn SGK công khai, OpenStax) | Dịch vụ Python nội bộ của bạn, chỉ Java gọi được | Giữ tác giả, nguồn, giấy phép từng cuốn |
| VNHSGE | Script nhập một lần → bảng `qb_*` | Ghi nguồn, trích dẫn bài báo; không phát tán lại dữ liệu |
| Open Library (dự phòng cho bìa sách, thông tin ISBN) | Gọi khi thiếu dữ liệu | Không cần khóa |

---

## 6. Lộ trình

| Giai đoạn | Nội dung | Xong khi |
|---|---|---|
| **0a. Gắn trang chính + thư viện (bước 1)** | Git cục bộ, `.venv` Python, chia đường dẫn + đổi thư mục build React, chuyển hướng trang React cũ, nút đăng nhập, khởi động chung, ghi bản chuẩn | `http://127.0.0.1:5173/` hiện đúng giao diện của bạn, đủ chức năng; cổng nội bộ vẫn chạy; test cũ qua; bản chuẩn đã lưu |
| **0b. Chuyển backend trang chính** | Tin tự động + 9 API sang Java/PostgreSQL | Mọi API khớp bản chuẩn; ảnh trang không lệch; tắt được Node |
| **1. Phân quyền và giao diện chung** | Vai trò/phạm vi/quyền mới, lọc menu, sửa 403/404 | Mỗi vai trò chỉ thấy menu của mình; test cũ vẫn qua |
| **2. Hồ sơ** | Hồ sơ HS, cán bộ + giao diện | Hồ sơ đủ trường, đúng quyền |
| **3. Điểm TT22, học bạ, tổ hợp, TKB** | Bộ tính, sổ điểm thi bù, học bạ, xếp TKB tự động | Học bạ lớp 12 đủ 3 năm; TKB 12 lớp không trùng |
| **4. Dữ liệu 500 HS** | Script sinh dữ liệu (Kế hoạch 2, mục 5) | Máy mới chạy Start + seed là có đủ trường |
| **5. Tổ chuyên môn, khen thưởng/kỷ luật** | Kế hoạch, sinh hoạt tổ, duyệt | Tổ trưởng tạo, PHT duyệt được |
| **6. Thư viện, thẻ** | Chuyển backend thư viện (mục 4.0, bước 2); **dựng lại thư viện bằng React** (bước 3); tài khoản trường, sách giấy, thẻ, mượn trả | API khớp bản chuẩn; giao diện React đạt so sánh ảnh, không còn tải file từ dlib.vn; mượn, trả, quá hạn, cấp/khóa/cấp lại thẻ chạy được; tắt giao diện Python cũ |
| **7. Ngân hàng đề** | Nhập VNHSGE, làm bài, chấm, thống kê | HS làm đề, tự chấm trắc nghiệm, GV chấm tự luận |

Mỗi giai đoạn: migration → backend + unit test → giao diện → **mở rộng script dữ liệu** → chạy thử bằng các tài khoản trên trình duyệt.

---

## 7. Rủi ro
- Đổi cách tính điểm làm hỏng test cũ (`GradeCalculationTest`, `ScoreEvidenceTest`, `ReportService`) và trang `GradesPage`/`ReportsPage` → sửa cùng giai đoạn 3.
- Khoảng 200.000 dòng điểm: cần index, trang báo cáo phải phân trang.
- Xếp TKB có thể không tìm được lời giải nếu phân công quá chặt → luôn trả bảng vi phạm để chỉnh tay, không chặn công bố.
- Dữ liệu nhạy cảm chỉ đúng vai trò mới xem; ghi audit.
- Không đưa `.env`, khóa API vào gói source; không đóng gói `library.sqlite`, `library-admin-access.txt` và thư mục cache của `phan-van-hon-local`.
- Trong lúc chuyển đổi chạy song song 3 nền tảng (Java, Node, Python) → launcher phải quản lý cả ba, và mỗi API chỉ có **một** nơi xử lý tại một thời điểm.
- Nguồn tin là trang web bên ngoài; nguồn đổi cấu trúc thì nguồn đó hỏng (hệ thống giữ bản cũ). Cần Internet.
- Khung dlib.vn: rủi ro bản quyền và phụ thuộc file bên ngoài → **đã chốt thay bằng thư viện React** (mục 4.0, bước 3); cho tới lúc đó vẫn còn rủi ro này.
- Trộn trang HTML và React: menu hai nơi có thể lệch → dùng chung file cấu hình menu; chuyển trang giữa hai phần tải lại một lần.
- Các script chụp ảnh cũ trong `thu-vien-so/scripts/*.mjs` còn đường dẫn `D:/DICH/...` → bản chuẩn chụp bằng Playwright của `frontend`, không phụ thuộc các script này.
- Trùng đường dẫn giữa trang chính của bạn và React (`/assets/`, `/`) → xử lý bằng bảng chia đường dẫn và đổi thư mục build React (mục 4.0).
- Chưa có git → làm ở bước chuẩn bị của giai đoạn 0a, trước mọi thay đổi.

## 8. Cần bạn gửi / xác nhận
1. ~~Code landing page và thư viện~~ — đã nhận, đã chuyển vào `pvh-web/phan-van-hon-local` (27/11).
2. ~~Quyết định về khung trang dlib.vn~~ — đã chốt 27/11: thư viện dựng lại bằng React, trang chính giữ HTML.
3. Tổ hợp môn trường muốn mô phỏng (hoặc để mình đề xuất 4 tổ hợp phổ biến) — **trước giai đoạn 3**.
4. Có cần làm P3 (kỳ thi tập trung, y tế, khoản thu, cơ sở vật chất) cho buổi demo không — **trước giai đoạn 4**.
5. Đồng ý tạo **git cục bộ** cho `pvh-web` ở bước chuẩn bị giai đoạn 0a (chỉ trên máy, không đẩy lên mạng) — **trước khi bắt đầu**.

Mục 3 và 4 không chặn việc bắt đầu giai đoạn 0a.
