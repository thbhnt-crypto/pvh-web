# AGY-BE-M4 — MỐC LỚN (đợt 4): tổ chuyên môn, khen thưởng/kỷ luật, thư viện số sang Java, sách giấy/thẻ/mượn trả

Bên làm: **Antigravity backend (AGY-BE)** · `D:\Đồ án chuyên ngành\agents\agy-be` · nhánh `agy-be/work` · **`git merge master` trước** (master đã có AGY-BE-M3 + AGY-M3 + sửa cầu thư viện `d3b2e89`).
Kế hoạch: KH1 4.0 bước 2, 4.4, 4.5 · KH2 V31–V34 + mục số lượng · KH3 TCM-01..04, TV-01..06, TH-03, TH-06, TH-07, DL-10, DL-11 · KH4 NV-05, NV-06.
**Làm trọn A → G, commit từng phần; hợp đồng (phần A) gửi trước; chỉ nhắn hộp thư khi bị chặn; báo cáo một lần.**

## Ủy quyền trong mốc này
- **Viết migration V31, V32, V33, V34** theo KH2 (Claude ủy quyền như CODEX-M2/M3). Không sửa V1–V30.
- **`SecurityConfig`:** chỉ được **thêm** matcher `permitAll` cho các API thư viện công khai chỉ đọc (danh mục, tìm kiếm, chi tiết, ảnh bìa, tin thư viện, trạng thái) và bỏ CSRF đúng phạm vi đó nếu cần. Không đổi luật khác.
- **`application.yml` / `application-test.yml`:** chỉ được **thêm** khóa mới `app.library.*` (ví dụ địa chỉ dịch vụ nội dung nội bộ `http://127.0.0.1:5180`, bật/tắt tác vụ hằng ngày; test để tắt).
- Module mới `department`, `discipline` (hoặc gộp `student-affairs`), `library`; mở rộng `profile` (thêm khen thưởng/kỷ luật vào hồ sơ HS), `infra/scripts/seed-demo-school/`, script nhập thư viện `infra/scripts/import-library/` (mới).
- **Không** sửa frontend, `vite.config.ts`, `nginx.conf`, `native-demo.ps1`, `phan-van-hon-local/**` (cần → nhắn Claude), `pom.xml` (cần thư viện → hỏi).

## Phần A — Hợp đồng (làm đầu tiên, ~15 phút, gửi AGY + Claude)
- `contracts/DEPT-API.md`: tổ CM, thành viên/tổ trưởng/tổ phó, kế hoạch (luồng `DRAFT → SUBMITTED → APPROVED_BY_HEAD → APPROVED_BY_VP`, `REJECTED` kèm lý do, gửi lại), lịch họp/biên bản/điểm danh, phân công của tổ, báo cáo tổ; khen thưởng/kỷ luật HS (trong hồ sơ HS).
- `contracts/LIBRARY-API.md`:
  1. **Thư viện số** dưới `/api/v1/library/**`: **giữ nguyên hình dạng JSON** của từng API Python `/thu-vien-so/api/*` mà `frontend/src/features/thu-vien/api.ts` đang gọi (danh mục, tìm kiếm, chi tiết, SGK, OpenStax, tin, trạng thái, chat), để AGY chỉ cần đổi tiền tố. Ghi bảng ánh xạ Python → Java từng đường dẫn.
  2. Mượn sách số, tiến độ đọc **dùng tài khoản trường** (phiên Spring), bỏ đăng ký/đăng nhập riêng của thư viện cũ.
  3. Sách giấy/bản sách/thẻ/yêu cầu mượn/mượn-trả/quá hạn/gia hạn/mất sách cho thủ thư và HS/GV.
- Nhắn `--agy-be--agy--hop-dong-m4` + `--agy-be--claude--hop-dong-m4`. Claude duyệt trong hộp thư; làm tiếp B–G không cần chờ, trừ khi Claude yêu cầu sửa.

## Phần B — V31 khen thưởng/kỷ luật + V32 tổ chuyên môn
- V31, V32 đúng KH2. V32 tách lại 8 tổ (Toán; Ngữ văn; Ngoại ngữ; Tin học; Vật lí – Công nghệ; Hóa – Sinh; Sử – Địa – GDKT&PL; GDTC – GDQP-AN) + Văn phòng, Giám thị, BGH; **chuyển thành viên an toàn trên DB đang có dữ liệu** (giống cách làm V28), mỗi GV thuộc đúng 1 tổ.
- API theo DEPT-API: phân quyền tổ trưởng/tổ phó chỉ trong tổ mình (PQ-03), PHT duyệt cấp trường, GV xem tổ mình. Báo cáo tổ: số kế hoạch theo trạng thái, số buổi họp, tỉ lệ dự họp, điểm TB các môn của tổ (lấy từ `subject_year_results`). (Số đề đã chia sẻ để 0 tới đợt 5.)
- Khen thưởng/kỷ luật: CRUD cho GVCN đề xuất/giáo vụ hoặc BGH ghi quyết định; hiện trong hồ sơ HS (thêm vào API hồ sơ, giữ tương thích `PROFILE-API.md`).

## Phần C — V33 thư viện số sang Java (thay backend Python, không sai lệch)
- Bảng V33 + **script nhập** từ JSON có sẵn trong `phan-van-hon-local/thu-vien-so/data/` (chỉ đọc). **Số lượng phải khớp** (xem `TIEN-DO-NGHIEM-THU.md`): `lib_books` **190**, `lib_textbooks` **219** (139 bộ thống nhất + 80 bộ khác, lớp 10–12), `lib_resources` **8**. Giữ đúng ID gốc, tác giả, nguồn, giấy phép.
- API Java đúng LIBRARY-API: các API đọc trả **JSON khớp** bản Python (trừ trường thời gian/cache). **Viết test đối chiếu tự động** gọi cả Python `http://127.0.0.1:5180/api/...` và Java cho mọi API đọc (như cách CODEX-M1 làm 35/35) → bảng kết quả trong `evidence/AGY-BE-M4/`.
- **Nội dung đọc** (EPUB, âm thanh, trang SGK, ảnh bìa, PDF, media trong sách): Java **kiểm quyền rồi chuyển tiếp** tới Python nội bộ (`app.library.content-service-url`), giữ `Content-Type`, hỗ trợ `Range` (PDF/EPUB). Python chỉ còn là dịch vụ nội bộ.
- Mượn sách số, trả, hết hạn, **tiến độ đọc** lưu PostgreSQL theo `users`; trợ lý chat: chuyển logic trả lời sang Java (giữ câu trả lời như bản cũ).
- `lib_settings` từ cấu hình liên hệ/giờ mở cửa cũ. Vai trò `thu_thu`/`principal` quản trị thư viện (TH-07).

## Phần D — V34 sách giấy, thẻ, mượn trả
- Bảng V34 đúng KH2 (chỉ 1 thẻ chưa thay thế mỗi người; chỉ 1 lượt chưa trả mỗi bản sách — ràng buộc DB).
- Nghiệp vụ: tra cứu đầu sách + **số bản còn** (đếm `book_copies`, không lưu cột số lượng); đăng ký mượn → thủ thư duyệt → giao sách tại quầy (quét mã thẻ + mã vạch bản sách) → trả (ghi tình trạng, `late_days`); gia hạn theo `library_rules`; mất sách; chặn khi vượt số sách tối đa / thẻ khóa / thẻ hết hạn (TV-03); cấp, gia hạn, khóa, cấp lại thẻ (thẻ cũ vô hiệu, TV-04); tra cứu thẻ theo mã/họ tên/lớp + lịch sử mượn 1 HS (TV-05).
- **Tác vụ hằng ngày** (tắt trong test, có endpoint/hàm chạy tay cho test): `BORROWED → OVERDUE`, thẻ quá hạn → `EXPIRED`, gửi thư nhắc trước hạn trả 2 ngày qua Mailpit (dùng cơ chế mail có sẵn).

## Phần E — Dữ liệu (mở rộng `seed-demo-school`, giữ guard + tái lập checksum)
- Tổ CM: kế hoạch năm + tháng cho 8 tổ đủ các trạng thái (có bị từ chối rồi gửi lại), 2–3 buổi họp/tổ có biên bản + điểm danh.
- Khen thưởng/kỷ luật: hợp lý theo kết quả học tập/rèn luyện đã có (HS Xuất sắc/Giỏi được khen; số ít kỷ luật khiển trách/cảnh cáo, có quyết định bị thu hồi).
- Sách giấy: **~300 đầu sách, ~1.000 bản, ~557 thẻ, ~400 lượt mượn** (có quá hạn, có mất sách, có gia hạn). Đầu sách ưu tiên **nguồn có sẵn**: 219 SGK từ metadata thư viện (tên, NXB thật) + sách tham khảo/văn học dựng như thật; mã vạch, kệ, tình trạng đa dạng. Thẻ cho mọi HS đang học + cán bộ (vài thẻ khóa/hết hạn/đã cấp lại).
- Sách số: **~600 lượt mượn sách số + tiến độ đọc** của HS trên 190 sách GDL.
- `verify-demo-school.sql` thêm **DL-10** (0 bản sách >1 lượt chưa trả; 0 người >1 thẻ hoạt động) và **DL-11** (`late_days` đúng 100%), số đầu sách/bản/thẻ/lượt, số dòng V33 = 190/219/8.

## Phần F — Kiểm tra
- `mvnw test -DliveIntegration=true` (`SERVER_PORT=-1`, DB `_test`) qua **toàn bộ** (cũ + mới); test tích hợp cho: luồng duyệt kế hoạch + từ chối/gửi lại, phân quyền tổ trưởng chỉ tổ mình, mượn/trả/quá hạn/late_days/vượt hạn mức/thẻ khóa, cấp lại thẻ vô hiệu thẻ cũ, ràng buộc "1 lượt chưa trả/bản", nhập V33 đúng 190/219/8, chuyển tiếp nội dung có `Range`.
- Đối chiếu Python ↔ Java mọi API đọc thư viện: khớp 100% (ghi số).
- Seed 2 lần → checksum giống; DL-01..13 đều đạt.
- Đo: tra cứu sách, quầy mượn/trả, báo cáo tổ < 2 giây.

## Phần G — Báo cáo
`reports/AGY-BE-M4-REPORT.md` (mẫu QUY-TRINH), bằng chứng `evidence/AGY-BE-M4/`, nhắn `--agy-be--claude--xong-agy-be-m4`. Ghi rõ dòng cấu hình cần Claude thêm (`.env.example`, `native-demo.ps1`, `vite.config.ts` nếu cần định tuyến `/api/v1/library`).

## Môi trường
Như AGY-BE-M3: backend **8180**, DB **`thptphanvanhon_codex`** (test `thptphanvanhon_codex_test`), `MAVEN_ARGS=-Dmaven.compiler.proc=full`. Python thư viện của bản chính chạy ở **5180** (chỉ đọc, dùng cho đối chiếu và chuyển tiếp nội dung) — **không dừng** 5173/8080/8800/5180.
