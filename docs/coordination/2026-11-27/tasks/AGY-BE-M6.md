# AGY-BE-M6 — MỐC LỚN (đợt 6, phía backend): bộ kiểm thử API & phân quyền tự động, phi chức năng, cài đặt máy mới, sao lưu/khôi phục

Bên làm: **Antigravity backend (AGY-BE)** · `D:\Đồ án chuyên ngành\agents\agy-be` · nhánh `agy-be/work` · **`git merge master` trước** (master đã có AGY-BE-M5).
Kế hoạch: **KH4** mục 3 (dòng "Tự động — API & phân quyền", "Dữ liệu"), mục 4 (bộ ca CRUD, phần P2/C2/C3/U2/D2 qua API), mục 7, mục 8 (NF-01..06), mục 9 (minh chứng), mục 10.1 · KH3 PQ-01..06, TH-10, DL-01..18.
**Làm trọn A → F, commit từng phần; chỉ nhắn hộp thư khi bị chặn; báo cáo một lần.** Mốc này **kiểm thử và làm công cụ**, chỉ sửa code backend khi phát hiện lỗi (ghi từng lỗi vào `LOI.md` theo mẫu KH4 mục 10, kèm commit sửa).

## Ủy quyền
Thư mục mới `infra/scripts/acceptance/` (script kiểm thử API/phi chức năng), `infra/scripts/backup.ps1` + `restore.ps1` (mới), `infra/scripts/setup-new-machine.ps1` (mới), sửa lỗi backend tìm thấy. Không sửa frontend, `vite.config.ts`, `native-demo.ps1` (cần → đề xuất qua hộp thư, Claude sửa). **Chạy trên 8180 + DB `thptphanvanhon_codex`** (không chạy ca ghi dữ liệu vào bản chính 8080).

## Phần A — Bộ kiểm thử API & phân quyền tự động (KH4 mục 3–4)
- Script (Python `-I` hoặc Java test, tùy bạn) đăng nhập **14 vai trò** của KH4 mục 2 bằng tài khoản `demo_school_*` / `Demo@2026`, chạy cho **mọi đối tượng ở KH4 mục 4.2 có API**: `P2` (gọi thẳng API sai quyền → 403, không lộ dữ liệu), `C2` (thiếu trường/sai định dạng → 400 đúng trường), `C3` (trùng khóa → 409/400 rõ), `U2` (sai `version` → 409), `D2` (xóa đang tham chiếu → chặn/xóa mềm), `R1` (lọc/phân trang/đếm đúng). Bản ghi tạo mới có tiền tố `kt_`/`KT-` (KH4 cô lập dữ liệu) và dọn sau khi chạy.
- **Dò ID (PQ-02):** HS/PH thử 500 mã HS/hồ sơ/điểm/học bạ/thẻ/lượt làm bài → chỉ đọc được của mình/con; GV chỉ lớp/môn được phân công; tổ trưởng chỉ tổ mình; admin kỹ thuật không đọc điểm/hồ sơ học tập (PQ-04).
- **Audit (PQ-06):** xem CCCD/chính sách, sửa điểm, ký học bạ, khóa thẻ… có dòng `audit_logs`.
- Kết quả: `evidence/AGY-BE-M6/api/<ĐT>.json` + bảng tổng `api-matrix.md` (đối tượng × ca × vai trò → đạt/lỗi/KAD có lý do), đúng thư mục phân hệ KH4 mục 9.1.

## Phần B — Kiểm tra dữ liệu (KH4 mục 7)
Chạy `verify-demo-school.sql` (DL-01..18) và bổ sung truy vấn độc lập đã dùng khi Claude QC (tính lại ĐTBmhk/ĐTBmcn từ `scores`, TKB trùng GV/lớp/phòng, `late_days`, chấm MCQ khớp đáp án, tổng điểm lượt làm bài, cột CĐ đúng tổ hợp) thành `infra/scripts/acceptance/data-checks.sql` → `evidence/AGY-BE-M6/data-checks.json`.

## Phần C — Phi chức năng (KH4 mục 8)
- **NF-01 Hiệu năng** trên bản build (jar), dữ liệu đầy đủ: học bạ, sổ điểm lớp, báo cáo BGH, tra cứu sách, thống kê đề — đo trung vị/p95, thêm **tải đồng thời ~50 người dùng** (đăng nhập + xem điểm/TKB/thư viện) trong 2 phút: không lỗi 5xx, p95 < 2 giây.
- **NF-02 Bảo mật:** CSRF (POST không token → 403), chèn script vào ô nhập (lưu và trả về được thoát ký tự), tải tệp sai loại/quá lớn bị chặn, header bảo mật, giới hạn tần suất API công khai (chat thư viện, hỏi đáp), SSRF proxy thư viện (host ngoài danh sách → 400), mã hồ sơ đoán được.
- **NF-03 Phiên:** đổi mật khẩu / thu hồi vai trò → phiên cũ hết hiệu lực.
- **NF-06 Nguồn ngoài:** mô phỏng mất mạng / nguồn trả lỗi (tin tức 14 nguồn, thư viện bên thứ 3): hệ thống vẫn chạy, tin hiện bản đã lưu, đọc sách báo lỗi tiếng Việt rõ (502), không treo luồng.

## Phần D — Sao lưu / khôi phục + cài máy mới (NF-04, NF-05, TH-10)
- `infra/scripts/backup.ps1`: dump DB (`pg_dump -Fc`) + thư mục tệp tải lên + checksum; `restore.ps1` khôi phục vào DB khác → đăng nhập, xem học bạ, tải tệp khớp (số dòng, SHA). Ghi kết quả.
- `infra/scripts/setup-new-machine.ps1` + mục hướng dẫn trong `README.md` gốc (Claude sẽ duyệt nội dung README): máy sạch có bộ công cụ PostgreSQL/Mailpit → tạo DB → Flyway → seed demo → **tải VNHSGE** (`EXAMBANK_VNHSGE_DIR`) → đăng nhập được, **không sửa tay**. Có lựa chọn **khôi phục từ bản sao lưu** để người khác mở máy họ có đủ dữ liệu như máy này (câu hỏi người dùng đã hỏi từ đầu dự án).
- **TH-10:** script kiểm gói source (`git archive` hoặc thư mục phát hành) **không chứa** `library.sqlite`, `library-admin-access.txt`, `qa-*-access.txt`, cache, `.env`, `data/uploads`, dataset VNHSGE, `dist/` cũ; in danh sách file nghi vấn.

## Phần E — Sửa lỗi
Mọi lỗi tìm thấy ở A–D: ghi `evidence/AGY-BE-M6/LOI.md` (mẫu KH4), sửa trong backend, thêm test chặn tái diễn. Lỗi thuộc frontend → nhắn AGY (cc Claude) kèm bước tái hiện.

## Phần F — Kiểm tra + báo cáo
`mvnw test -DliveIntegration=true` qua toàn bộ sau khi sửa; chạy lại A–C ra kết quả cuối; `reports/AGY-BE-M6-REPORT.md` (số ca đạt/lỗi/KAD từng phần, danh sách lỗi đã sửa), `evidence/AGY-BE-M6/`, nhắn `--agy-be--claude--xong-agy-be-m6`.
