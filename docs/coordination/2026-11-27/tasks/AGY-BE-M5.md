# AGY-BE-M5 — MỐC LỚN (đợt 5): ngân hàng đề (V35) + nhập VNHSGE + làm bài/chấm/thống kê + sửa nhỏ sau QC đợt 4

Bên làm: **Antigravity backend (AGY-BE)** · `D:\Đồ án chuyên ngành\agents\agy-be` · nhánh `agy-be/work` · **`git merge master` trước** (master đã có AGY-BE-M4).
Kế hoạch: KH1 4.6 · KH2 V35 + mục nguồn dữ liệu (VNHSGE) + số lượng · KH3 NHD-01..06 · KH4 NV-07.
**Làm trọn A → F, commit từng phần; hợp đồng (A) gửi trước; chỉ nhắn hộp thư khi bị chặn; báo cáo một lần.**

## Ủy quyền
Viết **V35** (không sửa V1–V34). Module mới `exambank` (hoặc `qbank`), `infra/scripts/import-vnhsge/` (mới), mở rộng `seed-demo-school`, mở rộng `department` (báo cáo tổ: số đề đã chia sẻ). `SecurityConfig`/`application*.yml`: chỉ **thêm** khóa `app.exambank.*` nếu cần (không mở API công khai nào). Không sửa frontend, `vite.config.ts`, `pom.xml` (cần thư viện đọc Excel/XML → hỏi Claude).

## Phần A — Hợp đồng `contracts/EXAMBANK-API.md` (~15 phút, gửi AGY + Claude)
Câu hỏi (CRUD, lọc môn/khối/chủ đề/mức độ/nguồn/trạng thái, nhập file), đề (tạo từ ngân hàng theo ma trận NB/TH/VD/VDC hoặc tải file đề, chia sẻ tổ → tổ trưởng duyệt), giao đề cho lớp (mở/đóng, số lần làm), làm bài (bắt đầu, lưu tạm, nộp, hết giờ tự nộp), chấm (tự động + GV chấm tự luận), thống kê (phổ điểm, tỉ lệ đúng từng câu, tiến độ ôn tập từng HS).

## Phần B — V35 + nhập VNHSGE (nguồn có sẵn, không soạn câu hỏi lại)
- V35 đúng KH2 (`qb_questions, qb_options, qb_exams, qb_exam_questions, qb_exam_assignments, qb_attempts, qb_attempt_answers`).
- **Nguồn:** VNHSGE (KH2 ghi `github.com/Xdao85/VNHSGE`, ~19.000 câu, 9 môn, có đáp án + lời giải). Kiểm tra lại địa chỉ, cấu trúc, **giấy phép**; nếu không còn tải được hoặc giấy phép cấm dùng → nhắn Claude trước khi đổi nguồn. Tải về thư mục ngoài repo (ví dụ `C:\pvh-native\datasets\vnhsge`), **không commit dữ liệu gốc vào git**.
- Script nhập idempotent: **số câu từng môn khớp file nguồn** (NHD-01), giữ `source='VNHSGE'`, `source_ref` (năm/đề/câu), lời giải; ghi nguồn hiển thị. Ảnh trong câu hỏi: lưu theo cách nhẹ nhất (liên kết hoặc file nhỏ qua `FileStorage` có sẵn) và **ghi tổng dung lượng** trong báo cáo (tinh thần KH1 quyết định số 8: không phình máy chủ).
- Gắn `subject_id` đúng mã môn của hệ thống, `grade=12`, `difficulty` theo dữ liệu nguồn nếu có (không có thì để trống, không bịa).
- GV nhập thêm từ **Excel** (mẫu cột rõ ràng) và **GIFT/Moodle XML** (MCQ, đúng/sai, trả lời ngắn) — có file mẫu trong `infra/scripts/import-vnhsge/samples/`.

## Phần C — Đề, chia sẻ tổ, giao đề, làm bài, chấm
- Tạo đề từ ngân hàng (chọn tay hoặc theo ma trận số câu × mức độ, có random theo `seed`), hoặc tải file đề (PDF/DOCX) kèm đáp án.
- Phân loại môn/khối/học kỳ/loại đề (`QUIZ15/MIDTERM/FINAL/MOCK/PRACTICE`); chia sẻ trong tổ → **tổ trưởng duyệt** (đúng tổ, NHD-03); báo cáo tổ (DEPT-API) cập nhật "số đề đã chia sẻ".
- Giao đề cho lớp: `open_at/close_at/max_attempts`; HS chỉ thấy đề được giao cho lớp mình, trong thời gian mở.
- Làm bài có giờ: thời gian tính phía server, hết giờ tự nộp, không sửa sau nộp; xáo câu/đáp án theo lượt.
- **Chấm tự động** MCQ, đúng/sai 4 ý (cách tính điểm theo kiểu đề thi tốt nghiệp mới: đúng 1/2/3/4 ý), trả lời ngắn (so khớp chuẩn hóa); **tự luận GV chấm** + nhận xét (NHD-04).
- **Điểm ôn tập không vào sổ điểm chính thức** (NHD-06): không ghi vào `assessments/scores`, có test chứng minh.

## Phần D — Thống kê
Phổ điểm theo đề/lớp, tỉ lệ đúng từng câu (NHD-05, khớp dữ liệu bài làm), tiến độ ôn tập từng HS (số đề đã làm, điểm TB, chủ đề yếu).

## Phần E — Dữ liệu + sửa nhỏ sau QC đợt 4
- Seed: **~30 đề GV** (ghép từ câu VNHSGE + vài câu tự luận GV), đủ trạng thái chia sẻ/duyệt, giao cho các lớp 12; **~1.500 lượt làm bài** sinh theo năng lực HS (dùng ĐTB môn đã có để mô phỏng), có bài tự luận đã/chưa chấm. Giữ tái lập checksum, verify thêm DL cho ngân hàng đề (số câu từng môn = nguồn; điểm ôn tập không có trong `scores`).
- **Sửa (QC đợt 4 của Claude):** cột "ĐĐGtx chuyên đề" đang chọn 3 môn theo **thứ tự chữ cái** (`ORDER BY subject_id LIMIT 3`, ví dụ 10A4 ra Địa, GDKT&PL, Lý) — không giống trường thật. Lưu **3 môn có cụm chuyên đề của từng tổ hợp** thành dữ liệu cấu hình (ví dụ trong bảng tổ hợp / `subject_combination_*`), seed theo kế hoạch giáo dục hợp lý (tổ hợp KHTN: Toán–Lý–Hóa hoặc Lý–Hóa–Sinh; KHXH: Văn–Sử–Địa hoặc Sử–Địa–GDKT&PL…; có thể gồm Toán/Văn theo CT 2018), hệ thống đọc từ đó thay vì xếp chữ cái.

## Phần F — Kiểm tra + báo cáo
- `mvnw test -DliveIntegration=true` (`SERVER_PORT=-1`, DB `_test`) qua toàn bộ; test cho: nhập VNHSGE đúng số câu, chấm tự động từng loại, hết giờ tự nộp, HS không làm đề lớp khác/ngoài giờ, tổ trưởng chỉ duyệt tổ mình, điểm ôn tập không vào `scores`.
- Seed 2 lần cùng checksum; DL đạt hết. Đo: tạo đề theo ma trận, nộp bài + chấm, thống kê đề 40 câu × 42 HS < 2 giây.
- `reports/AGY-BE-M5-REPORT.md`, `evidence/AGY-BE-M5/`, nhắn `--agy-be--claude--xong-agy-be-m5`. Ghi địa chỉ + giấy phép nguồn VNHSGE, số câu từng môn, dung lượng ảnh.

## Môi trường
Như AGY-BE-M4 (8180, `thptphanvanhon_codex`, test `thptphanvanhon_codex_test`, `MAVEN_ARGS=-Dmaven.compiler.proc=full`). Không dừng bản chính 5173/8080/8800/5180.
