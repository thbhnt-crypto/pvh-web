# Báo cáo kỹ thuật — Hệ thống quản lý nhà trường THPT Phan Văn Hớn

Cập nhật 28/11/2026 (giai đoạn "trường thật"). Báo cáo mô tả bài toán, kiến trúc, cơ sở dữ liệu, phân quyền, công thức Thông tư 22, thuật toán xếp thời khóa biểu, thư viện số, ngân hàng đề, kết quả kiểm thử và hạn chế. Số liệu trong báo cáo lấy từ lần chạy thật trên bản chính (`thptphanvanhon_demo`, Flyway V35) và log kiểm thử; không dựng số.
Kế hoạch đối chiếu: [KH1 — Thiết kế hệ thống](../implementation/KE-HOACH-1-THIET-KE-HE-THONG.md) · [KH2 — Thiết kế CSDL](../implementation/KE-HOACH-2-THIET-KE-CSDL.md) · [KH3 — Nghiệm thu](../implementation/KE-HOACH-3-NGHIEM-THU.md) · [KH4 — Kiểm thử tổng thể](../implementation/KE-HOACH-4-KIEM-THU-TONG-THE.md) · [Tiến độ từng tiêu chí](../coordination/2026-11-27/TIEN-DO-NGHIEM-THU.md).

## Chương 1. Bài toán và phạm vi

Trường cần một hệ thống thống nhất cho: cổng thông tin công khai (trang chính có tin tự động từ 14 nguồn), thư viện số và thư viện sách giấy, hồ sơ học sinh/cán bộ, sổ điểm và học bạ theo **Thông tư 22/2021/TT-BGDĐT**, thời khóa biểu tự xếp, tổ chuyên môn, khen thưởng/kỷ luật và ngân hàng đề ôn tập — với dữ liệu mô phỏng đủ quy mô một trường thật (~500 học sinh, 12 lớp, 3 năm học).

**Tác nhân:** khách (không đăng nhập) và các vai trò đăng nhập: admin kỹ thuật, hiệu trưởng, phó hiệu trưởng, giáo vụ, tổ trưởng, tổ phó, GV chủ nhiệm, GV bộ môn, văn phòng, kế toán, y tế, giám thị, thủ thư, bí thư Đoàn trường, học sinh và phụ huynh đã xác minh (kiểm thử phân quyền dùng 14 vai trò đại diện theo KH4). Admin kỹ thuật **không** mặc định đọc điểm/hồ sơ học tập.

**Quyết định thiết kế đã chốt** (KH1 mục 1): (1) điểm và học bạ theo TT22; (2) mọi chức năng có dữ liệu như thật, toàn bộ là dữ liệu giả lập; (3) nguồn có sẵn dùng được ngay thì ưu tiên, không có thì hệ thống tự tạo (ví dụ TKB tự xếp); (4) trang chính giữ HTML của người dùng, thư viện dựng lại bằng React, backend cả hai chuyển về Java + PostgreSQL có thước đo không sai lệch; (5) ngân hàng đề dùng nguồn có sẵn VNHSGE; (7) tin tức tự động chạy liên tục suốt quá trình chuyển; (8) **sách số chỉ lưu thông tin, nội dung gọi thẳng bên thứ 3, không lưu; tắt hẳn Python và Node**.

**Ngoài phạm vi (ghi rõ là chưa làm):** kỳ thi tập trung, y tế học đường chi tiết, khoản thu, cơ sở vật chất; chất lượng trợ lý AI (xem Chương 9).

## Chương 2. Kiến trúc

```mermaid
flowchart LR
  B["Trình duyệt<br/>(một địa chỉ 127.0.0.1:5173)"] --> F
  subgraph F["Frontend — Vite preview / nginx"]
    S["Trang chính HTML<br/>(phan-van-hon-local/web-chinh/public)"]
    R["React 19 + TS + AntD<br/>cổng nội bộ · thư viện số /thu-vien-so/*"]
  end
  F -- "/api/v1/*, /api/home… → /api/v1/portal/*" --> J["Java 21 · Spring Boot 4.1<br/>Spring Security (phiên JDBC, CSRF)"]
  J --> P[("PostgreSQL 17 + pgvector<br/>Flyway V1–V35")]
  J --> M["Mailpit (SMTP thử)"]
  J -- "HTTPS, chỉ host trong danh sách" --> X["Bên thứ 3: GDL, taphuan.nxbgd.vn,<br/>OpenStax, 14 nguồn tin"]
  J -. "đọc thông tin sách (JSON) khi khởi động" .-> D["thu-vien-so/data/*.json<br/>(chỉ thông tin, không nội dung)"]
```

- **Một địa chỉ duy nhất.** Frontend phục vụ cả trang chính HTML (file tĩnh, đúng quy tắc đường dẫn của trang cũ) và React; mọi API đi Java. Không còn tiến trình Node 8800 hay Python 5180 (CLAUDE-M5); `native-demo.ps1 -WithLegacySchoolSite` chỉ để đối chiếu.
- **Java là cổng nghiệp vụ và thẩm quyền.** Backend chia module trong một ứng dụng (portal, profile, grading, timetable, department, library, exambank…), giữ giao dịch nghiệp vụ trong một CSDL. Audit + outbox ghi cùng giao dịch.
- **Bảo mật chung:** phiên cookie + CSRF; khóa lạc quan `version` (409 khi xung đột); ProblemDetail tiếng Việt; tệp lưu UUID ngoài thư mục tĩnh, đọc qua Java có kiểm quyền; proxy nội dung sách chặn SSRF (chỉ `https`, cổng 443, host cố định).
- **Chuyển backend không sai lệch:** trước khi chuyển đã lưu bản chuẩn (`docs/baseline/2026-11-27`, 53 API + 44 ảnh). API trang chính khớp **35/35**, API thư viện khớp **38/38** giữa bản cũ và Java.

## Chương 3. Cơ sở dữ liệu

V1–V23 kế thừa (không sửa, Flyway kiểm checksum). Giai đoạn này thêm **V24 → V35**, đánh số theo thứ tự làm:

| Migration | Nội dung |
|---|---|
| V24 | Tin tức tự động (nguồn, chuyên mục, bản tin, lần đồng bộ), hỏi đáp Liên hệ + mã chống spam |
| V25 | Vai trò/quyền mới (15 vai trò, phạm vi lớp/môn/tổ) |
| V26–V27 | Hồ sơ học sinh (lý lịch, gia đình, quá trình học, chính sách) và cán bộ (trình độ, hạng, quá trình công tác) |
| V28 | Điểm TT22: cột đánh giá TX/GK/CK, lần thi (`attempt` 1/2), vắng có/không phép, sổ điểm (`gradebooks` OPEN/LOCKED/PUBLISHED), kết quả môn/HS theo HK và năm, rèn luyện, ký học bạ có `revision`, quy tắc xếp loại có hiệu lực theo thời gian (`grading_rules`) — nâng cấp an toàn từ điểm cũ (ORAL/QUIZ15/TEST1 → TX) |
| V29 | Môn CT 2018, tổ hợp môn, lựa chọn môn của HS, phòng học |
| V30 | Thời khóa biểu: khung tiết, yêu cầu xếp, giờ GV bận, ràng buộc mềm, phiên bản + tiết + vi phạm, luồng duyệt |
| V31 | Khen thưởng / kỷ luật HS (đề xuất → hiệu lực → thu hồi) |
| V32 | Tổ chuyên môn: 8 tổ + 3 bộ phận, kế hoạch 2 cấp duyệt, họp + biên bản + điểm danh |
| V33 | Thư viện số: thông tin sách GDL/SGK/OpenStax, mượn sách số, tiến độ đọc, cấu hình (không lưu nội dung) |
| V34 | Sách giấy: đầu sách, bản sách (mã vạch), quy định mượn, thẻ, yêu cầu mượn, lượt mượn/trả, quá hạn |
| V35 | Ngân hàng đề: câu hỏi, phương án, đề, giao đề, lượt làm, câu trả lời; cấu hình 3 môn chuyên đề của tổ hợp |

```mermaid
erDiagram
  STUDENTS ||--o{ ENROLLMENTS : "học lớp"
  CLASSES ||--o{ ENROLLMENTS : ""
  CLASSES ||--o{ GRADEBOOKS : "sổ điểm lớp-môn-kỳ"
  ASSESSMENTS ||--o{ SCORES : "TX/GK/CK, attempt 1-2"
  STUDENTS ||--o{ SCORES : ""
  STUDENTS ||--o{ SUBJECT_TERM_RESULTS : "ĐTBmhk"
  STUDENTS ||--o{ SUBJECT_YEAR_RESULTS : "ĐTBmcn"
  STUDENTS ||--o{ TRANSCRIPT_SIGNOFFS : "ký học bạ (revision)"
  TIMETABLE_VERSIONS ||--o{ TIMETABLE_ENTRIES : "tiết"
  DEPARTMENTS ||--o{ DEPT_PLANS : "kế hoạch"
  DEPARTMENTS ||--o{ DEPT_MEETINGS : "họp"
  BOOK_TITLES ||--o{ BOOK_COPIES : "bản sách"
  LIBRARY_CARDS ||--o{ LOANS : "lượt mượn"
  BOOK_COPIES ||--o{ LOANS : "≤1 lượt chưa trả"
  LIB_BOOKS ||--o{ LIB_DIGITAL_LOANS : "mượn sách số"
  QB_EXAMS ||--o{ QB_EXAM_QUESTIONS : ""
  QB_QUESTIONS ||--o{ QB_EXAM_QUESTIONS : ""
  QB_EXAMS ||--o{ QB_ATTEMPTS : "lượt làm"
  QB_ATTEMPTS ||--o{ QB_ATTEMPT_ANSWERS : ""
```

**Ràng buộc nghiệp vụ ở mức CSDL:** mỗi người tối đa 1 thẻ thư viện chưa thay thế; mỗi bản sách tối đa 1 lượt chưa trả (unique partial index); số bản còn = đếm `book_copies` theo trạng thái (không lưu cột số lượng).

**Dữ liệu "trường thật" (bản chính, sinh lại bằng một lệnh, 2 lần cho cùng SHA-256 trên 51 bảng):** 504 HS đang học + 336 đã tốt nghiệp, 12 lớp, 52 cán bộ (HT, 2 PHT, 8 tổ trưởng, 8 tổ phó), 252 phụ huynh; 3 năm học (2024–2025, 2025–2026 đầy đủ và đã ký học bạ; **2026–2027 đang giữa HK1** đúng ngày 28/11/2026); 142.477 dòng điểm; 696 tiết TKB; 300 đầu sách giấy / 1.000 bản / 562 thẻ / 420 lượt mượn; 190 sách GDL + 219 SGK + 8 OpenStax; 600 lượt mượn sách số; 17.054 câu VNHSGE, 32 đề GV, 1.512 lượt làm bài. Kiểm tra **DL-01..18 đạt**.

## Chương 4. Phân quyền

- Quyền theo **vai trò + phạm vi** (toàn trường / lớp / môn / tổ / con đã xác minh). GVBM chỉ lớp-môn được phân công; GVCN chỉ lớp chủ nhiệm; tổ trưởng/tổ phó chỉ tổ mình; PH chỉ con `VERIFIED`; HS chỉ của mình; admin kỹ thuật bị chặn dữ liệu học tập.
- Giao diện ẩn menu/nút theo ma trận quyền; **backend luôn kiểm lại** (gọi thẳng API sai quyền → 403, không lộ dữ liệu). Xem dữ liệu nhạy cảm (CCCD, chính sách), sửa điểm, ký học bạ, khóa thẻ… ghi `audit_logs`.
- Kiểm chứng (Claude, API thật): HS xem học bạ HS khác 403; tổ trưởng Toán mở tổ Văn 403; HS tự xuất sách tại quầy 403; HS xem ngân hàng câu hỏi 403; khách xem thẻ/lượt mượn 401.

## Chương 5. Điểm và học bạ theo Thông tư 22

Đối chiếu nguyên văn bản PDF ký số TT22 trên Cổng TTĐT Chính phủ (Điều 6, 7, 9). Bộ tính nằm ở `modules/grading/service/Tt22Calculator.java`.

**Số lần đánh giá thường xuyên (Điều 6 khoản 2):**
- Môn đánh giá bằng **nhận xét**: mỗi học kỳ **02 lần** (điểm a).
- Môn đánh giá bằng nhận xét kết hợp **điểm số**: theo số tiết/năm — ≤35 tiết: **2**, trên 35–70: **3**, trên 70: **4** ĐĐGtx (điểm b).
- **Cụm chuyên đề học tập** (Điều 6 khoản 3, Điều 7 khoản 1): không đánh giá định kỳ riêng, không có dòng riêng trong học bạ; kết quả cụm được tính là **01 ĐĐGtx của môn tương ứng** (cột "CĐ"). Ba môn có cụm chuyên đề lưu theo từng tổ hợp (`subject_combination_study_topics`); học kỳ có cột CĐ cấu hình được (`grading_rules.chuyen_de_tx_terms`, mặc định cả 2 HK).

**Công thức:**
- Điểm trung bình môn học kỳ: **ĐTBmhk = (ΣĐĐGtx + 2·ĐĐGgk + 3·ĐĐGck) / (số ĐĐGtx + 5)**, làm tròn 1 chữ số thập phân.
- Điểm trung bình môn cả năm: **ĐTBmcn = (ĐTBmhkI + 2·ĐTBmhkII) / 3**.
- **Thi bù:** vắng GK/CK có phép → được kiểm tra bù (lần 2 thay lần 1); vắng không phép không kiểm tra bù → 0 điểm. Ô thi bù chỉ mở khi lần 1 vắng.
- **Điều chỉnh mức (Điều 9 khoản 3):** nếu mức học tập học kỳ/cả năm bị thấp xuống từ 02 mức trở lên so với mức Tốt/Khá chỉ do kết quả của duy nhất 01 môn thì được điều chỉnh lên mức liền kề (`oneSubjectAdjustmentGap = 2`).
- **Lên lớp (Điều 12–13):** rèn luyện Chưa đạt → rèn luyện trong hè; học tập Chưa đạt → kiểm tra lại; cả hai Chưa đạt → rèn luyện trong hè và kiểm tra lại; nghỉ quá 45 buổi → ở lại lớp.
- Môn nhận xét chỉ có **Đạt / Chưa đạt** (Điều 9 khoản 1 điểm a): học kỳ Đạt khi đủ số lần kiểm tra và tất cả các lần đều Đạt; cả năm lấy kết quả HK2.
- Trường hợp vừa rèn luyện hè vừa kiểm tra lại được suy ra từ hai cột kết quả học tập + rèn luyện (không sửa V28 để giữ checksum Flyway), API trả kèm hai cờ `requiresSummerConduct`, `requiresRetest`. Mức học tập, rèn luyện (Tốt/Khá/Đạt/Chưa đạt), danh hiệu (HS Xuất sắc/Giỏi), lên lớp/rèn luyện hè/kiểm tra lại/ở lại lấy ngưỡng từ `grading_rules` (có ngày hiệu lực, đổi được khi có văn bản mới).

```mermaid
flowchart LR
  A["GVBM nhập TX/GK/CK<br/>(vắng → thi bù L2)"] --> B["Khóa sổ (giáo vụ)"]
  B --> C["Công bố"]
  C --> D["Tính ĐTBmhk, ĐTBmcn,<br/>mức học tập"]
  E["GVCN chốt rèn luyện + nhận xét"] --> D
  D --> F["Học bạ 3 năm"]
  F --> G["HT ký (revision)"]
  B -. "sửa sau khóa: yêu cầu + minh chứng → duyệt" .-> A
  A -. "sửa sau khi ký" .-> H["revision mới · NEEDS_RESIGN · audit"]
  H --> G
```

**Kiểm chứng độc lập (Claude, truy vấn SQL trên dữ liệu thật):** tính lại **18.144** ĐTBmhk và **9.072** ĐTBmcn môn tính điểm (2 năm đã tổng kết × 504 HS × 9 môn; cộng 6.048 kết quả HK môn nhận xét = 24.192 dòng `subject_term_results`) từ bảng điểm → **khớp 100%** với kết quả hệ thống lưu; số cột TX đúng quy định 100%; thi bù chỉ có khi lần 1 vắng; học bạ in A4 (lưu PDF bằng trình duyệt) đủ 3 năm.

## Chương 6. Thời khóa biểu tự xếp

`modules/timetable/TimetableSolver.java` (tái lập theo `seed`):

1. **Đầu vào:** yêu cầu từ phân công giảng dạy × số tiết/tuần CT 2018, khung tiết sáng/chiều, phòng (loại, sức chứa), giờ GV bận, tiết đã khóa của phiên bản trước.
2. **Tiết cố định:** chào cờ, sinh hoạt lớp (thuộc Hoạt động trải nghiệm) đặt trước.
3. **Sắp thứ tự** đơn vị cần xếp: ít phòng hợp lệ nhất → GV tải nặng nhất → môn nhiều tiết nhất (ưu tiên chỗ khó, kiểu MRV).
4. **Tìm kiếm quay lui có giới hạn** (tối đa 80.000 bước) đặt từng tiết vào ô không trùng GV/lớp/phòng/giờ bận, lưu lời giải tốt nhất; sau đó lấp phần còn thiếu bằng phương án hợp lệ đầu tiên.
5. **Cải thiện cục bộ** (đổi chỗ có giới hạn) giảm vi phạm **mềm**: tiết một môn bị tách lẻ, tiết đôi, giờ trống của GV, cân bằng các ngày, **GV quá số tiết/ngày/buổi** (`TEACHER_MAX_PER_DAY`, mặc định 7/ngày, 5/buổi, cấu hình được).
6. **Kết quả:** phiên bản + danh sách vi phạm (cứng/mềm). Chỉnh tay kéo thả có kiểm trùng tức thời (409), khóa tiết, xếp lại giữ tiết khóa; luồng nháp → gửi duyệt → PHT/HT duyệt → công bố.

**Kết quả trên dữ liệu thật:** 12 lớp, 348 tiết/tuần, xếp dưới **1 giây**, **0 vi phạm cứng**; Claude kiểm lại 2 bản đã công bố: 0 trùng GV / lớp / phòng, đủ số tiết từng lớp-môn, GV dạy **tối đa 6 tiết/ngày**; chào cờ tiết 1 thứ Hai, sinh hoạt lớp tiết cuối thứ Bảy.

```mermaid
flowchart LR
  R["Phân công + số tiết CT 2018<br/>+ GV bận + tiết khóa"] --> S["Xếp tự động (seed)"]
  S --> V["Lưới tuần + bảng vi phạm"]
  V --> K["Kéo thả chỉnh tay / khóa tiết"]
  K --> S
  K --> G["Gửi duyệt"] --> P["PHT/HT duyệt"] --> C["Công bố → HS/PH/GV 'TKB của tôi'"]
```

## Chương 7. Trang chính, thư viện số và thư viện sách giấy

- **Trang chính** giữ HTML của người dùng; 9 API (tin, chuyên mục, bài viết, tìm kiếm, dịch vụ, văn bản, ảnh nguồn, hỏi đáp) chuyển sang Java, khớp 35/35; tin tự động 14 nguồn đồng bộ định kỳ trong Java, mất mạng vẫn hiện bản đã lưu.
- **Thư viện số React** tại `/thu-vien-so/*` (24 trang, dùng lại CSS và trình đọc sách của người dùng, bỏ khung dlib.vn). API Java `/api/v1/library/*` giữ nguyên hình dạng JSON bản cũ (khớp 38/38). Một tài khoản trường dùng cho cả thư viện; tiến độ đọc lưu server.
- **Không lưu nội dung sách (quyết định số 8):** CSDL chỉ chứa thông tin sách (~4 MB cho 190 + 219 + 8 mục). Khi đọc, Java gọi thẳng nguồn (GDL, taphuan.nxbgd.vn, OpenStax) và chuyển luồng, hỗ trợ `Range`; không ghi file nội dung xuống đĩa/CSDL (Claude đo: đọc EPUB, trang SGK, PDF → 0 file nội dung mới).
- **Sách giấy:** tra cứu + số bản còn, đăng ký mượn → thủ thư duyệt → quầy quét mã thẻ + mã vạch → trả (tình trạng, số ngày trễ) → gia hạn; chặn vượt hạn mức / thẻ khóa / thẻ hết hạn; cấp/gia hạn/khóa/cấp lại thẻ (thẻ cũ vô hiệu). Tác vụ hằng ngày: chuyển quá hạn, thẻ hết hạn, gửi thư nhắc trước 2 ngày. Theo thông lệ thư viện trường, **SGK cho mượn đến cuối năm học** (hạn 31/05/2027, cấu hình `sgkDueMode`), sách tham khảo/văn học 14 ngày (HS tối đa 3 cuốn).

```mermaid
flowchart LR
  H["HS tra cứu → Đăng ký mượn"] --> T["Thủ thư duyệt"] --> Q["Quầy: quét thẻ + mã vạch"]
  Q --> L["Lượt mượn (BORROWED)"] --> N{"Đến hạn?"}
  N -- "quá hạn (tác vụ hằng ngày)" --> O["OVERDUE + thư nhắc"]
  L --> RT["Trả sách: late_days = max(0, ngày trả − hạn)"]
  O --> RT
  X["Thẻ khóa / hết hạn / vượt hạn mức"] -. "chặn" .-> Q
```

**Kiểm chứng:** 420 lượt mượn (310 đã trả, 72 đang mượn, 30 quá hạn, 8 mất sách); 0 bản sách có 2 lượt chưa trả; 0 người có 2 thẻ hiện hành; `late_days` đúng 100%; quá hạn chỉ rơi vào sách tham khảo/văn học.

## Chương 8. Tổ chuyên môn và ngân hàng đề

- **Tổ chuyên môn:** 8 tổ (Toán; Ngữ văn; Ngoại ngữ; Tin học; Vật lí – Công nghệ; Hóa – Sinh; Sử – Địa – GDKT&PL; GDTC – GDQP-AN) + Văn phòng, Giám thị, BGH; mỗi GV thuộc đúng 1 tổ. Kế hoạch: nháp → gửi → tổ trưởng duyệt → PHT duyệt; từ chối bắt buộc lý do, sửa và gửi lại; tổ trưởng không tự duyệt kế hoạch của mình. Họp tổ có biên bản và điểm danh; theo Điều lệ trường (TT32/2020 Điều 14 khoản 3: ít nhất 01 lần/02 tuần) dữ liệu có **6 buổi đã họp/tổ** từ khai giảng đến 28/11, buổi chưa diễn ra không có điểm danh. Báo cáo tổ: kế hoạch theo trạng thái, số buổi họp, tỉ lệ dự, điểm TB các môn, số đề đã chia sẻ.
- **Ngân hàng đề:** nhập một lần **VNHSGE** (Dao và cộng sự, arXiv:2305.12199; dùng cho nghiên cứu/giáo dục, ghi nguồn trên từng câu) — **17.054 câu, 9 môn, khớp 100% số câu từng môn với nguồn**; 1.061 ảnh của bộ dữ liệu không chép vào hệ thống (chỉ lưu đường dẫn, phục vụ qua Java có kiểm quyền). GV nhập thêm Excel/CSV/GIFT/Moodle XML; tạo đề tay hoặc theo **ma trận** số câu × mức độ NB/TH/VD/VDC (tái lập theo seed); chia sẻ tổ → tổ trưởng đúng tổ duyệt; giao lớp (mở/đóng, số lần làm).
- **Làm bài và chấm:** giờ tính phía server, hết giờ tự nộp, ẩn đáp án khi đang làm, không sửa sau nộp. Chấm tự động MCQ; đúng/sai 4 ý theo cách tính đề tốt nghiệp mới (đúng 1/2/3/4 ý → 10%/25%/50%/100% điểm câu); trả lời ngắn chuẩn hóa; tự luận GV chấm + nhận xét. Thống kê phổ điểm, tỉ lệ đúng từng câu, tiến độ ôn tập từng HS. **Điểm ôn tập không vào sổ điểm chính thức.**

```mermaid
flowchart LR
  Q["Câu hỏi VNHSGE + GV"] --> M["Tạo đề theo ma trận / chọn tay"] --> S["Chia sẻ tổ"] --> A["Tổ trưởng duyệt"]
  A --> G["Giao lớp (mở/đóng, số lần)"] --> W["HS làm bài có giờ"] --> C["Tự chấm + GV chấm tự luận"] --> T["Thống kê"]
  C -. "không ghi vào" .-> SB["Sổ điểm chính thức (không đổi)"]
```

**Kiểm chứng:** 24.864 câu MCQ đã làm chấm đúng theo đáp án (0 lệch); tổng điểm từng câu = điểm tự động của lượt ở 1.512/1.512 lượt; 0 HS làm đề không giao cho lớp mình; 0 bài ôn tập trong bảng điểm chính thức.

## Chương 9. Trợ lý AI (kế thừa giai đoạn trước, không thay đổi trong giai đoạn này)

Hai mục dưới đây giữ nguyên từ báo cáo 12/11/2026 (trợ lý RAG, nghiên cứu học đa nhịp). Trạng thái: **chưa có kết quả đánh giá chất lượng AI để báo cáo** — không trình bày như đã xong.

### 9.1 Trợ lý RAG và bảo vệ nguồn

Chỉ tài liệu nhà trường đã được duyệt và xác nhận không chứa hồ sơ cá nhân mới vào corpus. Input PDF/DOCX/HTML có giới hạn; PDF scan không có text báo lỗi, không giả OCR. Encoder frozen multilingual MiniLM 384 chiều, vector chuẩn hóa L2. Chunk theo tokenizer trong giới hạn encoder; retrieval kết hợp vector L2 và lexical candidate BM25, RRF. BM25 chỉ rerank tối đa 200 lexical candidates, chưa phải corpus-wide BM25.

Luồng: Python retrieve ID → Java authorize bằng nguồn chuẩn và user hiện tại → Python generate trên context đã ký → Java revalidate tất cả context (kể cả nguồn không được trích) → trả câu trả lời có nguồn/phiên bản. Nguồn bị thu hồi/đổi phiên bản hoặc quyền thay đổi khi đang sinh thì giữ lại câu trả lời. Mở trích dẫn kiểm tra lại quyền và revision.

JWT nội bộ pin HS256, iss/aud/sub/iat/exp/jti, hạn tối đa 60 giây, method/path/body SHA-256/scope/source revisions. Nonce PostgreSQL chống phát lại và fail closed. Java dùng HTTP/1.1 khi gọi Uvicorn để giữ body binding đúng. Không tự lưu hội thoại thành dữ liệu học; receipt chỉ chứa metadata. Soạn thông báo là bản nháp cần người duyệt, không tự xuất bản.

Encoder MiniLM 384 được tải trước từ model local đã pin revision/SHA256; readiness 503 khi không tải được, không tải mạng trong request. HTML/PDF/DOCX DEMO được duyệt đã qua ingestion thật và search có quyền/thu hồi. Search độc lập generation; Java personal tools tra điểm/chuyên cần/lịch không gửi dữ liệu cá nhân sang Python/LLM. LLM vẫn tắt, generation chưa có provider được cho phép. Mục tiêu accuracy ≥ 85% và nguồn hỗ trợ ≥ 90% cần 240 câu/corpus/người chấm được duyệt; chưa có kết quả để báo cáo. Công cụ `app.evaluate_rag` chỉ tính từ bằng chứng/đánh giá đã nhập.

### 9.2 Nghiên cứu học đa nhịp

Tám ý định: TUYEN_SINH, GIAO_VU, CHUYEN_CAN, CHUYEN_MON, THU_VIEN, VAN_PHONG, BAN_GIAM_HIEU, TAI_KHOAN. Dataset yêu cầu 1.200 mẫu được duyệt (150/nhãn, 30 nhóm × 5 paraphrase) và 120 OOD. Group split 60/20/20, OOD 60/60, không trùng nhóm/text giữa split. Manifest/hash đóng băng đầu vào.

Encoder frozen tạo vector 384. Mỗi MLP: 384→128→ReLU→8; ba khối độc lập cập nhật mỗi 1/4/8 minibatch, trung bình xác suất. Bảy cấu hình: fixed, single-step, replay 64, một MLP hidden 384 tương đương tham số, ba nhịp 1/1/1, đa nhịp 1/4/8, bỏ nhịp chậm 1/4. Seeds 42/43/44, AdamW, batch 8, clip 1, huấn luyện ban đầu 20 epochs. Cùng initialization/optimizer của base nhỏ; buffer giữ qua pha, xóa đúng nhịp; replay loss cân bằng mẫu mới/cũ. Chi tiết tham số trong M12 runbook.

Checkpoint lưu weights/optimizer/counters/pending buffers/reservoir và RNG, load `weights_only=True`. Validation chọn ngưỡng và checkpoint; test không chọn release. Báo cáo confusion matrix, macro-F1, forgetting, OOD/ID rejection, optimizer steps, thời gian và dung lượng. Softmax không được coi là xác suất hiệu chỉnh. MLP latency loại encoder/network, không thay thế mục tiêu <50 ms toàn tuyến.

Phản hồi học cần consent, người duyệt độc lập, nhãn và nhóm; export chỉ dữ liệu đã duyệt. Phát hành/rollback có audit và một bản active. Có 1.200 + 120 candidate và review-sheet, manifest ghi 0 reviewed; importer không nhận dữ liệu chưa duyệt. Người dùng chọn chờ duyệt trước nghiên cứu. Chưa 21 thực nghiệm/F1/checkpoint hoặc tuyên bố đa nhịp vượt baseline; fixture test tổng hợp chỉ kiểm tra thuật toán.


## Chương 10. Kiểm thử và bằng chứng

Báo cáo số test theo từng loại, không cộng gộp (KH3 mục 5). Các số dưới đây là lần chạy cuối trên `master` sau khi gộp đợt 5.

| Loại | Lệnh / cách chạy | Kết quả |
|---|---|---|
| Unit + integration backend | `mvnw test -DliveIntegration=true` trên DB `_test` mới | **314/314** đạt (69 bộ), gồm nâng cấp V28 trên dữ liệu điểm cũ, bộ tính TT22 (có điều chỉnh Điều 9.3, lên lớp Điều 12–13), TKB, thư viện (có test gọi nguồn thật kiểm 0 file ghi), ngân hàng đề |
| Unit + component frontend | `npx vitest run` (2 lần liên tiếp) | **99/99** đạt (19 tệp) |
| Build / lint frontend | `npm run build`, `npm run lint` | build đạt, **0 lỗi** lint |
| E2E trình duyệt (bản chính) | Playwright trên 5173 → 8080, dữ liệu V35 | **Edge 34/34, Chrome 13/13**: video demo 12 bước, CRUD giao diện 32 đối tượng, 63 trang × 1440/390, 8 chuỗi nghiệp vụ NV-01..08 có đối chiếu số liệu, 14 vai trò; 0 lỗi trang, 0 tràn ngang, 0 yêu cầu tới dlib.vn |
| Đối chiếu khi chuyển backend | So JSON bản cũ ↔ Java | Trang chính **35/35**, thư viện **38/38** |
| Kiểm tra dữ liệu | `seed_demo_school.py --verify` | **DL-01..18** đạt; seed 2 lần cùng SHA-256 (51 bảng) |
| Kiểm nghiệp vụ độc lập (Claude) | Truy vấn SQL + gọi API thật | ĐTB khớp 100% (18.144 + 9.072); TKB 0 trùng; `late_days` 311/311; MCQ 24.864/24.864; tổng điểm 1.512/1.512; 0 file nội dung sách khi đọc; phân quyền 403/401 đúng |
| Hiệu năng (dữ liệu đầy đủ) | Đo HTTP trên bản build | Sổ điểm lớp trung vị 86 ms; học bạ 3 năm 86 ms; bản in học bạ 102 ms; xếp TKB 531 ms; tra cứu sách 17 ms; quầy mượn 26 ms; báo cáo tổ 27 ms; thống kê đề 40 câu × 42 HS 25 ms — đều < 2 giây |
| API & phân quyền tự động | 14 vai trò × 33 đối tượng | **260 đạt, 0 lỗi** (70 không áp dụng có lý do); dò 4.000 ID: 0 lộ dữ liệu; 10/10 hành động nhạy cảm có audit |
| Phi chức năng | NF-01..06 | Tải 50 người × 2 phút: 18.457 yêu cầu, 0 lỗi 5xx, p95 ≈ 51 ms; CSRF/XSS/tệp sai loại/giới hạn tần suất đạt; đổi mật khẩu → phiên cũ 401; nguồn ngoài hỏng → bản lưu/502 rõ ràng; sao lưu–khôi phục khớp SHA-256; cài máy mới (tự initdb) đạt |
| Gói mã nguồn | `check_source_package.py` | 2.254 tệp, 0 tệp nhạy cảm/cache |
| Ảnh minh chứng | `docs/acceptance/2026-11-28/gallery.html` | 471 ảnh theo phân hệ/ca/vai trò + 12 video demo; biên bản `BIEN-BAN-NGHIEM-THU.md`: 60/61 đạt, 1 cần thầy cô |

**Lỗi tìm thấy trong quá trình kiểm và đã sửa (có commit):** cầu thư viện cũ chặn mọi POST qua địa chỉ chung (chat, đăng nhập, mượn sách); giao diện tự hiện dữ liệu giả khi API trả 404/mất mạng (đã bỏ khỏi bản chạy thật); "chuyên đề học tập" bị làm thành môn riêng (sai TT22); dữ liệu năm hiện tại có điểm HK2 khi mới tháng 11; 3 môn chuyên đề chọn theo chữ cái; tin thư viện thiếu `homeItems` và sắp sai thứ tự khi dùng tệp dự phòng; script nạp lại dữ liệu lỗi khóa ngoại với thông báo do người dùng tạo. Mỗi lỗi có test hoặc kiểm tra chặn tái diễn.

**Kiểm tra chéo nghiệm thu:** ba bên rà lẫn nhau — AGY rà kết quả backend của AGY-BE, AGY-BE rà ảnh/e2e của AGY, Claude rà cả hai; AGY và AGY-BE rà ngược bản nháp biên bản và báo cáo này (`docs/acceptance/2026-11-28/KIEM-TRA-CHEO-*.md`).

## Chương 11. Vận hành

- Khởi động một lệnh: `powershell -File infra/scripts/native-demo.ps1 -Action Start` (PostgreSQL, Mailpit, backend, frontend). Mở http://127.0.0.1:5173.
- Nạp lại dữ liệu demo: `py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --reset` rồi `--verify` (cần `SPRING_PROFILES_ACTIVE=demo`; chỉ chạy trên DB tên `*_demo`).
- Tài khoản demo: `demo_school_*` / `Demo@2026` (danh sách theo vai trò: `docs/acceptance/2026-11-28/HUONG-DAN-RA-SOAT.md`).
- Bộ dữ liệu VNHSGE để ngoài repo (`EXAMBANK_VNHSGE_DIR`); máy mới tải theo `infra/scripts/import-vnhsge/README.md`. Hướng dẫn cài máy mới + sao lưu/khôi phục: xem hướng dẫn cài đặt bàn giao (đợt 6).

## Chương 12. Hạn chế và điều cần nói rõ khi báo cáo

- Dữ liệu là **mô phỏng**, không phải dữ liệu thật của trường; email/điện thoại/CCCD đều giả lập (DL-12).
- Công thức và quy tắc TT22 đã đối chiếu văn bản gốc; **ngưỡng xếp loại, danh hiệu và học kỳ đặt cột chuyên đề chưa được thầy cô xác nhận**; cần kiểm Thông tư 89/2026/TT-BGDĐT (nếu có thay đổi về học bạ số/ký số). Bảng tính tay 5 HS mẫu (DT-03) cần thầy cô duyệt.
- Ký học bạ là **phê duyệt nội bộ có phiên bản và audit**, chưa phải chữ ký số pháp lý.
- Nội dung sách số phụ thuộc bên thứ 3: nguồn chậm/hỏng thì đọc sách báo lỗi rõ (502); danh mục và tra cứu vẫn chạy vì thông tin sách lưu trong CSDL.
- Ngân hàng đề VNHSGE ở mức lớp 12 và dạng đề cũ (4 lựa chọn); `difficulty` để trống vì nguồn không có (không bịa); chỉ dùng cho học tập/nghiên cứu, ghi nguồn bài báo.
- Chưa chặn tự động việc chuyển trường/rút hồ sơ khi học sinh còn nợ sách thư viện (dữ liệu demo: 336 HS tốt nghiệp nợ 0 sách); thủ thư kiểm bằng lịch sử mượn.
- Phạm vi P3 chưa làm: kỳ thi tập trung, y tế, khoản thu, cơ sở vật chất; chất lượng trợ lý AI chưa có kết quả đánh giá (Chương 9).

## Tài liệu đối chiếu trong repository

KH1–KH4 (`docs/implementation/`); hợp đồng API giai đoạn này (`docs/coordination/2026-11-27/contracts/`: PORTAL, PROFILE, GRADING, TIMETABLE, DEPT, LIBRARY, EXAMBANK); báo cáo từng mốc (`docs/coordination/2026-11-27/reports/`); bảng tiến độ `TIEN-DO-NGHIEM-THU.md`; bản chuẩn `docs/baseline/2026-11-27/`; tài liệu giai đoạn trước (MASTER-PLAN, DATA-AND-API, M12/M13 runbook) giữ làm lịch sử. Báo cáo 12/11/2026 cũ còn trong lịch sử git.
