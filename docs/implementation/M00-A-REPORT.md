# BÁO CÁO NGHIỆM THU M00-A — AGY WORKER A: KIẾN TRÚC & THIẾT KẾ DỮ LIỆU/API

> **Đơn vị thực hiện:** AGY Account A — Worker A (Chịu trách nhiệm độc quyền: Kiến trúc hệ thống, Lộ trình Master Plan, Thiết kế ERD dữ liệu & Hợp đồng API).  
> **Dự án:** Website THPT Phan Văn Hớn với AGENT  
> **Căn cứ tài liệu trong repository:** Kế hoạch gốc đồ án 10 tuần (`Ke_hoach_Website_THPT_Phan_Van_Hon_AI_10_tuan.docx`), Lộ trình thực hiện (`docs/ROADMAP.md`), Mã nguồn nguyên bản từ ZIP lưu trữ (`thptphanvanhon.zip`).  
> *(Tham chiếu thêm ngữ cảnh bàn giao điều phối ngoài repository: `APPROVED-BRIEF.md` và `ORIGINAL-PLAN.txt`)*  
> **Trạng thái:** `READY_FOR_REVIEW` (Chờ Điều phối viên duyệt nghiệm thu).

---

## 1. TÌNH TRẠNG QUAN SÁT THỰC TẾ (OBSERVED STATE)

### 1.1. Khảo sát Mã nguồn và Tài liệu Hiện trạng
1. **Kho mã nguồn gốc từ ZIP lưu trữ (`thptphanvanhon.zip`):**
   - Đã khảo sát chi tiết cấu trúc prototype Express/SQLite tại `server/db.js` (46 KB, định nghĩa 29 bảng dữ liệu) và `server/index.js` (95 KB, 2.322 dòng mã nguồn với hơn 60 endpoint API).
   - Đã khảo sát giao diện `teacher-dashboard.html` (81 KB, 1.636 dòng HTML/Tailwind) chứa toàn bộ các phân hệ Sổ chủ nhiệm, Lịch báo giảng 5 tiết/ngày, Giao bài tập & chấm điểm, Đấu trường Quiz trắc nghiệm mã PIN, Vòng quay may mắn gọi học sinh, Bục vinh danh thi đua (Podium 3 cấp bậc), và Thiết lập Bảng vàng danh hiệu (Stepper 4 bước).
   - Đã khảo sát các thành phần React lớn: `AcademicAffairsPortal.jsx` (154 KB), `PrincipalDashboard.jsx` (135 KB), `TeacherPortal.jsx` (109 KB), `YouthUnionPortal.jsx` (169 KB), `StudentPortal.jsx` (74 KB), `SmasGradeTable.jsx` (29 KB), `AdminDashboard.jsx` (46 KB).
   - **Nhận định:** Prototype có nhiều tính năng thực tế có giá trị cao cho trường học nhưng được viết dưới dạng nguyên mẫu Express/SQLite nhanh, chưa có cấu trúc phân tầng công nghiệp, sử dụng cổng cứng `localhost:5000` và bảo mật token cơ bản. Toàn bộ các khả năng này đã được tiếp thu và chuẩn hóa vào kiến trúc mới mà không bị cắt giảm bất kỳ tính năng nào.

2. **Ghi nhận Sự thật Môi trường Hạ tầng do Điều phối viên cung cấp (Supplied Coordinator Facts):**
   - **Java:** Đã ghi nhận Java 21 tại đường dẫn Microsoft JDK 21 (không suy đoán ID bản dựng cụ thể).
   - **Node.js:** Đã ghi nhận Node 24.12.0.
   - **Python:** Python 3.9 và Python 3.13 có sẵn trên máy, nhưng Python 3.12 chưa có sẵn.
   - **Maven:** Maven vắng mặt trong biến môi trường PATH (dự án sẽ sử dụng Maven Wrapper `mvnw` tại M01).
   - **Docker:** Tệp thực thi Docker đã được cài đặt, nhưng Docker Engine (dịch vụ nền) hiện không khả dụng (engine unavailable; không tự ý khởi động trong M00).
   - **Phân biệt rành mạch giữa Quan sát Cung cấp và Kiểm tra Tĩnh (Distinction):** Các dữ kiện hạ tầng trên là những sự thật được Điều phối viên xác minh và cung cấp cho phiên làm việc. Chúng được phân biệt rõ ràng với các kiểm tra tĩnh (static checks) độc lập do Worker A thực hiện (phân tích mã nguồn và tệp schema ZIP, đối chiếu tài liệu đề cương gốc, kiểm tra cú pháp và tính toàn vẹn của ERD/hợp đồng API). Worker A không thực hiện bất kỳ lệnh kiểm thử runtime nào trong M00 và không đưa ra tuyên bố kiểm thử ứng dụng đã vượt qua trong giai đoạn M00.

---

## 2. CÁC TỆP TIN ĐÃ KHỞI TẠO VÀ SỞ HỮU (FILES WRITTEN)

Worker A đã hoàn thành và chịu trách nhiệm độc quyền các tài liệu sau tại đường dẫn `docs/implementation/`:

1. **`docs/implementation/MASTER-PLAN.md`:**
   - Đặc tả toàn diện lộ trình 14 mô-đun (từ M00 đến M13) theo cơ chế Cổng nghiệm thu (Acceptance Gates), không cam kết theo ngày lịch cứng nhắc.
   - Bảo toàn 100% phạm vi nghiệp vụ gốc và toàn bộ các tính năng từ kho ZIP: Lịch báo giảng, giáo án, lịch coi thi, sổ nhận xét học sinh, giao và chấm bài tập về nhà, ngân hàng câu hỏi SGK 12, đấu trường Quiz trực tiếp qua mã PIN, vòng quay may mắn, hệ sinh thái Đoàn trường (chi đoàn, đoàn viên, hoạt động, bảng điểm thi đua cộng/trừ, bục vinh danh, bảng vàng), bảng điểm SMAS demo và dịch vụ công trực tuyến.
   - Quy định chi tiết các tiêu chí nghiệm thu cho từng phân lớp Backend, Frontend và Kiểm thử.

2. **`docs/implementation/DATA-AND-API.md`:**
   - Thiết kế ERD chuẩn hóa trên PostgreSQL 17 + pgvector gồm 12 phân vùng nghiệp vụ (Domain Boundaries) bao phủ đầy đủ tất cả các thực thể cần thiết.
   - Ma trận phân quyền phân cấp 2 chiều chặt chẽ: Vai trò (RBAC) kết hợp Phạm vi dữ liệu (Scope: Toàn trường, Phòng ban, Tổ chuyên môn, Lớp học, Môn học, Học sinh bản thân, Con đã liên kết).
   - Quy chuẩn API Java `/api/v1/*` với xác thực Cookie phiên HttpOnly/Secure/SameSite kết hợp chống CSRF, định dạng lỗi RFC 7807, phân trang và kiểm soát tương tranh lạc quan (`@Version` + `reason`).
   - Giao thức tích hợp an toàn Java — Python qua dịch vụ nội bộ với token ngữ cảnh dịch vụ có chữ ký số chuẩn JWT/JWS (RFC 7519 / RFC 7515; issuer, audience, issued-at, expiry <= 60s, request body hash, authorized source revisions; xác thực qua thư viện chuẩn nimbus-jose-jwt / PyJWT; loại bỏ hoàn toàn mật mã tự chế hoặc header không ký), thực thi nghiêm ngặt luồng 4 bước: **Retrieve → Authorize (Java) → Generate (Python LLM) → Revalidate (Java)**. Chi tiết kiểm thử triển khai thuộc M11.
   - Chuẩn hóa tường minh toàn bộ các siêu tham số của mô hình nghiên cứu học đa nhịp Nested Learning (3-MLP 1/4/8) lấy ý tưởng từ CMS: bộ tối ưu AdamW, cắt tỉa gradient 1.0, kích thước minibatch 8, bộ đệm FIFO, chiến lược cách ly nhóm tình huống (Group-Split Isolation) trên 1.200 mẫu và 120 câu OOD, 7 cấu hình đối chứng trên 3 hạt ngẫu nhiên (seeds 42, 43, 44). Cấu hình baseline Replay giữ nguyên luồng 8 mẫu mới và lấy thêm 8 mẫu từ reservoir 64 mẫu (tính toán kết hợp 0.5 * loss_new + 0.5 * loss_replay cho 1 bước tối ưu); cấu hình ablation 1/4 (no-slow) tổng hợp xác suất bằng nhau 1/2; lưu đầy đủ trạng thái RNG và các bộ đệm trong checkpoint.
   - Chiến lược migration schema bằng Flyway (áp dụng migration có phiên bản đúng một lần duy nhất, khởi động lại kiểm tra checksum bảo toàn cơ sở dữ liệu) và bộ sinh dữ liệu mẫu tổng hợp (Synthetic Fixtures) thuần túy giáo dục Việt Nam, tách biệt độc lập với migration cấu trúc.

3. **`docs/implementation/M00-A-REPORT.md`:**
   - Bản báo cáo nghiệm thu hiện tại của Worker A.

4. **`C:\Users\ductr\.codex\visualizations\2026\10\31\01a19221-22e1-7cc1-9abb-0f54c00c2a00\agy-handoff\M00-A-status.json`:**
   - Tệp trạng thái giao tiếp điều phối bên ngoài dự án, cập nhật trạng thái `ready_for_review`.

---

## 3. CÁC HIỆU CHỈNH TRỌNG TÂM THEO Ý KIẾN ĐIỀU PHỐI VIÊN (COORDINATOR REVIEW CORRECTIONS)

Sau khi nhận ý kiến rà soát của Điều phối viên (Coordinator review), Worker A đã thực hiện các hiệu chỉnh chuẩn hóa và nhất quán trên toàn bộ các tài liệu do mình sở hữu:

1. **Hiệu chỉnh Hạ tầng Redis (Điểm 1):**
   - Loại bỏ hoàn toàn khái niệm Redis Cluster khỏi sơ đồ kiến trúc và nội dung mô tả.
   - Chuẩn hóa thành **01 phiên bản Redis duy nhất (Single Instance)** với 2 namespace độc lập: `session:*` cho Spring Session và `rq:*` cho hàng đợi tác vụ AI. Không đưa thêm hạ tầng phân cụm hay quy mô sản xuất dư thừa.

2. **Chuẩn hóa Bảng điểm SMAS Demo & Quyền riêng tư (Điểm 2):**
   - Loại bỏ các tuyên bố chưa có căn cứ về "chuẩn chính thức SMAS" hay tuân thủ pháp lý học bạ.
   - Ghi nhận rõ ràng bảng điểm kiểu SMAS và công thức tính toán (ví dụ: `(Oral + 15m + 1p*2 + Midterm*2 + Final*3) / 9`) là **tính năng mô phỏng demo (demo behavior)** kế thừa từ ZIP prototype.
   - Khẳng định rõ điểm số cá nhân hiển thị an toàn cho nhân sự nhà trường có thẩm quyền trong phạm vi được giao (GV bộ môn, GVCN, Giáo vụ, BGH) và học sinh / phụ huynh đã xác minh liên kết.

3. **Bám sát Chỉ tiêu Định lượng Nghiên cứu AI Đề cương Gốc (Điểm 3):**
   - Giữ nguyên các mục tiêu ban đầu theo đề cương: Macro-F1 định tuyến >= 0.80, độ đúng câu hỏi RAG >= 85%, tỷ lệ nguồn trích dẫn hỗ trợ >= 90%.
   - Loại bỏ cam kết võ đoán 100% từ chối OOD; năng lực từ chối ngoài phạm vi được đánh giá khách quan trên tập test với ngưỡng xác định duy nhất từ tập validation.
   - Xác định rõ: Không có rò rỉ dữ liệu ngoài quyền hạn (Zero unauthorized disclosure) trên bộ kiểm thử bảo mật là cổng kiểm soát cứng (hard gate).
   - Tuân thủ kỷ luật khoa học: Giữ lại và báo cáo trung thực kết quả thực nghiệm (bao gồm cả kết quả âm nếu cấu hình 1/4/8 không vượt trội các baseline); checkpoint tối ưu được lựa chọn dựa trên tập validation; không đặt điều kiện bắt buộc mô hình 1/4/8 phải thắng mọi baseline.

4. **Chuẩn hóa Đường dẫn Tài liệu Căn cứ (Điểm 4):**
   - Chuẩn hóa tài liệu căn cứ trong repository về đúng các tệp: `Ke_hoach_Website_THPT_Phan_Van_Hon_AI_10_tuan.docx` và `docs/ROADMAP.md` (đảm bảo repository clone sạch sẽ tìm thấy đầy đủ).
   - Ghi nhận `ORIGINAL-PLAN.txt` và `APPROVED-BRIEF.md` là tài liệu ngữ cảnh bàn giao điều phối ngoài repository, không phải sản phẩm nội bộ repository.

5. **Giải thích Chính xác Cơ chế Flyway Migration (Điểm 5):**
   - Làm rõ: Các migration có phiên bản (`V__*.sql`) chỉ được áp dụng đúng một lần duy nhất theo thứ tự; khi khởi động lại, Flyway kiểm tra tính toàn vẹn (checksum) và bảo tồn dữ liệu hiện có, không chạy lại các tệp SQL đã áp dụng.
   - Tác vụ seed dữ liệu mẫu tổng hợp (synthetic seeding) được phân tách hoàn toàn độc lập với migration cấu trúc và hỗ trợ chạy lặp lại.

6. **Lộ trình Chuyển đổi TypeScript Tiệm tiến (Điểm 6):**
   - Khẳng định rõ việc hoàn thiện 100% TypeScript nghiêm ngặt là mục tiêu của M13.
   - Khung M01 thiết lập shell React 19/Vite 8/TypeScript và Ant Design, cho phép tạm thời chứa các thành phần JSX cũ được kế thừa từ ZIP trong quá trình các mô-đun được chuyển đổi dần dần từ M02 đến M12; không yêu cầu viết lại toàn bộ frontend kiểu big-bang ngay tại M01.

7. **Phạm vi Bàn giao M00 & Cổng Chuyển tiếp sang M01 (Điểm 7):**
   - Xác định M00 bàn giao bản thiết kế kiến trúc, ERD chuẩn hóa và các hợp đồng nhóm API chuyển đổi `/api/v1`.
   - Không đặt ra rào cản hành chính yêu cầu phải hoàn thành toàn bộ DTO Java chi tiết cuối cùng của mọi mô-đun tương lai trước khi bắt đầu M01. M00 ở trạng thái `READY_FOR_REVIEW` chờ Điều phối viên chấp thuận để bước vào M01.

8. **Hiệu chỉnh Cuối cùng theo Rà soát Trọng tâm (Final Targeted Review - Items A, B, C):**
   - **Mục A — Thuật toán Replay & Ensemble 1/4 (No-Slow):**
     - Làm rõ: Minibatch của dòng dữ liệu đầu vào chung luôn giữ nguyên $B = 8$ mẫu; tuyệt đối không bỏ rơi mẫu mới nào và giữ nguyên thứ tự dòng dữ liệu.
     - Xử lý toàn bộ 8 mẫu mới mỗi bước. Khi reservoir chưa có mẫu, tính loss hoàn toàn trên mẫu mới. Khi reservoir đã có dữ liệu (non-empty), lấy mẫu ngẫu nhiên 8 ví dụ từ quá khứ và kết hợp hàm mất mát với trọng số bằng nhau: $\mathcal{L} = 0.5 \cdot \overline{\mathcal{L}}_{\text{new}} + 0.5 \cdot \overline{\mathcal{L}}_{\text{replay}}$ cho đúng 1 bước tối ưu duy nhất (ONE optimizer step), sau đó mới đưa 8 mẫu mới vào reservoir dung lượng 64 theo Reservoir Sampling.
     - Ghi nhận chi phí tính toán: Minibatch dòng dữ liệu là 8, replay tính thêm 8 mẫu (tổng 16 mẫu forward/backward); báo cáo minh bạch chi phí tính toán và thời gian cập nhật. Tuyệt đối không cho mẫu Test/Validation vào reservoir.
     - Cấu hình ablation 1/4 (No-Slow) tổng hợp xác suất bằng nhau với trọng số $1/2$ ($P(y|x) = 0.5 P_1 + 0.5 P_2$). Lưu đầy đủ trạng thái reservoir, các bộ đệm FIFO, và tất cả trạng thái sinh số ngẫu nhiên (RNG states: PyTorch, NumPy, Python random) vào checkpoint.
   - **Mục B — Chuẩn hóa Token Dịch vụ Nội bộ JWT/JWS:**
     - Loại bỏ công thức mã băm tự chế `HMAC-SHA256(timestamp + secret_key)`.
     - Thay thế bằng tiêu chuẩn token dịch vụ có chữ ký số (Signed Service-Context Token) dựa trên chuẩn công nghiệp JWT/JWS (RFC 7519 / RFC 7515), xác thực qua thư viện tiêu chuẩn (`nimbus-jose-jwt` và `PyJWT` / `authlib`).
     - Yêu cầu đầy đủ claims: issuer (`iss`), audience (`aud`), issued-at (`iat`), expiry (`exp` $\le 60$s), HTTP method (`mth`), request URI (`uri`), SHA-256 body hash (`bhash`), và danh sách ID phiên bản tài liệu đã duyệt quyền (`auth_doc_revs`). Từ chối ngay nếu chữ ký sai, hết hạn hoặc sai lệch hash/path. Tuyệt đối không đề xuất mật mã tự chế hay header không ký.
     - Java vẫn toàn quyền duyệt ứng viên và tái thẩm tra trích dẫn cuối. Các bài kiểm thử tích hợp chi tiết thuộc phạm vi M11.
   - **Mục C — Chuẩn hóa Dữ kiện Môi trường Cung cấp:**
     - Báo cáo môi trường ghi nhận đúng các dữ kiện do Điều phối viên xác minh và cung cấp (Java 21 tại đường dẫn Microsoft JDK 21, Node 24.12.0, Python 3.9 và 3.13 có sẵn nhưng 3.12 vắng mặt, Maven vắng mặt trong PATH, Docker executable cài đặt nhưng engine unavailable); không suy đoán phiên bản Docker client cụ thể hay Java build ID.
     - Phân định rõ ràng các sự thật được cung cấp này với các phân tích tĩnh của Worker A; không đưa ra tuyên bố sai lệch rằng các kiểm thử runtime đã chạy trong M00.

---

## 4. QUẢN TRỊ RỦI RO & SỰ PHỤ THUỘC (RISKS & DEPENDENCIES)

1. **Tương thích Spring Boot 4.1.1 & Java 21:**
   - Phiên bản Spring Boot 4.1.1 là mục tiêu chỉ định trong đề cương. Tại M01, việc khởi tạo dự án với Maven Wrapper sẽ kiểm tra tính tương thích của hệ sinh thái thư viện Spring Security 7.x và Spring Data JPA 4.x.
2. **Snapshot Mô hình Ngôn ngữ LLM:**
   - Snapshot `gpt-4.1-mini-2025-04-14` đã được ghi nhận đánh dấu deprecated trong tài liệu chính thức. Tuy nhiên, theo thỏa thuận kỹ thuật tại `APPROVED-BRIEF.md`, tên mô hình được cấu hình tập trung qua biến môi trường của Python AI service, không tự ý thay thế ngầm, bảo toàn ngân sách dự toán 20 USD và không gọi API có trả phí trong M00.
3. **Phân chia Quyền sở hữu Tệp tin với Worker B:**
   - Worker A sở hữu độc quyền `MASTER-PLAN.md`, `DATA-AND-API.md`, `M00-A-REPORT.md`.
   - Worker B sở hữu độc quyền `FEATURE-MATRIX.md`, `TEST-PLAN.md`, `M00-B-REPORT.md`.
   - Không có sự chồng lấn hoặc ghi đè tệp tin giữa hai tài khoản AGY.

---

## 5. KẾT LUẬN & TRẠNG THÁI NGHIỆM THU

- **Trạng thái:** **`READY_FOR_REVIEW`**
- **Điểm nghẽn thực tế còn lại (Remaining Factual Blockers):** Không còn điểm nghẽn kỹ thuật nào trong phạm vi M00 của Worker A. Hệ thống sẵn sàng cho việc nghiệm thu của Điều phối viên trước khi bắt đầu khởi tạo khung hạ tầng và monorepo tại M01.
- **Cam kết kỷ luật Ponytail:** Worker A đã hoàn thành chính xác các tài liệu được giao, thực hiện các hiệu chỉnh mục tiêu theo đúng chỉ đạo rà soát, đọc lại kiểm tra tính nhất quán và dừng lại chờ Điều phối viên nghiệm thu.
