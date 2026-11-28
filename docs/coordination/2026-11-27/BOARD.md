# BOARD — bảng việc 3 bên

Chỉ **Claude** sửa file này. Quy trình: [QUY-TRINH.md](QUY-TRINH.md).
Trạng thái: CHỜ (chưa giao) · **ĐÃ GIAO** · ĐANG LÀM · CHỜ REVIEW · ĐÃ GỘP · TRẢ LẠI · BLOCKED

`master` hiện tại: giai đoạn 0a đã gắn trang chính + thư viện vào cổng 5173 (commit `4a577b1`).

## Cách giao việc: theo MỐC LỚN
Mỗi bên nhận một mốc gồm nhiều phần, tự làm trọn, commit từng phần, **chỉ báo cáo khi xong cả mốc**. Hộp thư chỉ dùng khi bị chặn.

## Mốc đang làm

| Mã | Bên | Mốc | Phụ thuộc | Trạng thái |
|---|---|---|---|---|
| [CODEX-M1](tasks/CODEX-M1.md) ✅ | Codex | Chuyển **toàn bộ backend trang chính** sang Java: bộ đọc 14 nguồn, lưu DB + tác vụ định kỳ, 9 endpoint `/api/v1/portal/*` + tin thư viện, đối chiếu tự động 34/34 với bản Node, test. Gồm luôn CODEX-T01 | V24 + SecurityConfig (Claude) | ĐÃ GỘP (35/35 khớp) |
| [AGY-M1](tasks/AGY-M1.md) ✅ | AGY | **Toàn bộ giao diện thư viện số bằng React** ở `/thu-vien-moi/*`: mọi trang của bản cũ (trừ quản trị), đọc sách/SGK bọc JS cũ, tài khoản trường, so ảnh từng trang, 0 yêu cầu dlib. Gồm luôn AGY-T01 | — | ĐÃ GỘP (24 trang, 0 dlib) |
| [CODEX-M2](tasks/CODEX-M2.md) ✅ | Codex | Giai đoạn 1 backend (V25, 403/404) + hồ sơ HS/cán bộ (V26, V27, API theo `contracts/PROFILE-API.md`) + script dữ liệu người 500 HS | CODEX-M1 | ĐÃ GỘP (291/291 test) |
| [CODEX-M3](tasks/CODEX-M3.md) | Codex | Hợp đồng điểm/TKB (gửi AGY trước) + V28–V30 + bộ tính TT22, thi bù, học bạ, ký duyệt + thuật toán xếp TKB + dữ liệu điểm/chuyên cần/TKB 3 năm + mật khẩu demo | CODEX-M2 | PARTIAL — Codex hết quota, dừng ở `b6c1439` (hợp đồng + V28–V30 nháp + bộ tính + solver) |
| [AGY-BE-M3](tasks/AGY-BE-M3.md) ✅ | AGY-BE (phiên Antigravity backend mới) | **Tiếp quản CODEX-M3** phần B–F: migration an toàn với điểm cũ, nối bộ tính + API điểm/học bạ, nối TKB + API, seed 3 năm + mật khẩu demo, test/verify | CODEX-M3 (partial) | ĐÃ GỘP (304/304 live, seed 3 năm, TKB 0 trùng) |
| [AGY-M3](tasks/AGY-M3.md) ✅ | AGY | Giao diện sổ điểm TT22 + thi bù, tổng kết/rèn luyện, học bạ (in PDF), TKB (xếp tự động, kéo thả, duyệt) + hàm `evidence()` theo KH4 | AGY-M2 | ĐÃ GỘP (86/86, e2e 9/9 — mới thử dữ liệu mẫu, nối API thật ở AGY-M4 A) |
| [AGY-M2](tasks/AGY-M2.md) ✅ | AGY | Giao diện hồ sơ (dữ liệu mẫu → API thật), menu/tab theo vai trò, `?redirect=`, trang chính hiện "Xin chào", ổn định test, Playwright xuyên suốt | AGY-M1 | ĐÃ GỘP (80/80, e2e 5/5) |
| [AGY-BE-M4](tasks/AGY-BE-M4.md) ✅ | AGY-BE | **Đợt 4 backend**: hợp đồng DEPT/LIBRARY trước; V31 khen thưởng/kỷ luật, V32 tổ CM; V33 thư viện số sang Java (190/219/8, đối chiếu Python 100%, chuyển tiếp nội dung); V34 sách giấy/thẻ/mượn trả/quá hạn + tác vụ hằng ngày; seed; DL-10/11 | AGY-BE-M3 | ĐÃ GỘP (310/310 live; Claude kiểm: 0 file nội dung, DL-01..16) |
| [AGY-BE-M5](tasks/AGY-BE-M5.md) ✅ | AGY-BE | **Đợt 5 backend**: ngân hàng đề V35, nhập VNHSGE (17.054 câu, 9 môn), đề/chia sẻ tổ/giao lớp, làm bài có giờ, chấm tự động + tự luận, thống kê; sửa chọn môn chuyên đề | AGY-BE-M4 | ĐÃ GỘP (312/312 live; Claude kiểm: 17.054 câu khớp nguồn, chấm MCQ 24.864/24.864, tổng điểm 1.512/1.512, chuyên đề theo tổ hợp) |
| [AGY-M4](tasks/AGY-M4.md) ✅ | AGY | **Đợt 4 giao diện**: nối API thật điểm/TKB/hồ sơ + bỏ fallback dữ liệu mẫu; tổ CM; khen thưởng/kỷ luật; thư viện nối Java, sách giấy, thẻ & sách của tôi, quầy thủ thư; e2e NV-05/06 | AGY-M3, hợp đồng AGY-BE-M4 A | ĐÃ GỘP (93/93, e2e 13/13 trên 8080 V34, 0 dữ liệu giả) |
| [AGY-BE-M6](tasks/AGY-BE-M6.md) ✅ | AGY-BE | **Đợt 6 backend**: kiểm thử API & phân quyền tự động (14 vai trò × đối tượng KH4), kiểm tra dữ liệu, NF-01..06, sao lưu/khôi phục, cài máy mới, TH-10; sửa lỗi | AGY-BE-M5 | ĐÃ GỘP (314/314, API 260/0, NF đạt, cài máy mới đạt, 15 lỗi sửa) |
| [AGY-M5](tasks/AGY-M5.md) ✅ | AGY | **Đợt 5 giao diện**: chuẩn bị chuyển hẳn thư viện (một hằng gốc, bảng ánh xạ route, bỏ file tĩnh Python); UI ngân hàng đề; e2e xuyên suốt NV-01..08 + 14 vai trò | AGY-M4, EXAMBANK-API | ĐÃ GỘP (99/99, e2e 21/21 trên 8080, 132 ảnh) |
| [AGY-M6](tasks/AGY-M6.md) ✅ | AGY | **Đợt 6 giao diện**: nghiệm thu KH4 — CRUD giao diện 32 đối tượng, mọi trang 1440/390, Edge+Chrome, TH-04, TH-11, NV-01..08, thư viện ảnh + gallery, kiểm tra chéo | AGY-M5, CLAUDE-M5 | ĐÃ GỘP (Edge 34/34, Chrome 13/13, 478 ảnh, 12 video trường thật) |
| [AGY-BE-M7](tasks/AGY-BE-M7.md) | AGY-BE | **Nhập/xuất Excel**: sổ điểm (xuất + nhập có xem trước), tổng kết lớp, TKB, sách giấy, quá hạn/thống kê; DT-03 tính tay 5 HS | khóa sổ vòng 2 | **XONG — Claude QC đạt 28/11 14:08** |
| [AGY-M7](tasks/AGY-M7.md) | AGY | Giao diện nhập/xuất Excel + e2e kiểm nội dung file | IMPORT-EXPORT-API | **XONG — Claude QC đạt 28/11 14:08** |
| CLAUDE-M5 ✅ | Claude | Thư viện React tại /thu-vien-so/*, trang chính HTML do frontend phục vụ, tắt Node 8800 + Python 5180 | AGY-M5 A | XONG (15/15 đường dẫn; đọc sách qua Java khi đã tắt Python) |
| CLAUDE-M1 | Claude | ~~V24 + mở `/api/v1/portal/**` + `app.portal.news-sync.enabled`~~ (đã gộp); tiếp: giai đoạn 1 (V25 vai trò/quyền, lọc menu, sửa 403/404) | — | ĐANG LÀM |


## Hàng đợi mốc (đã duyệt, giao lần lượt sau khi mốc trước gộp)
| Thứ tự | Mốc (AGY-BE / AGY) | Nội dung | Kế hoạch | Hạn dự kiến |
|---|---|---|---|---|
| 1 | M7 | Nhập/xuất Excel + DT-03 | KH5 #0 | **XONG 14:08** |
| 2 | MAI | **Trợ lý AI chạy được** (dữ liệu theo quyền + quy chế + Gemini `gemini-4-hydrogen` tùy chọn) | KH5 ★ | **XONG — nghiệm thu 17:25** |
| 3 | M8 | Sổ đầu bài + báo giảng; kỳ thi tập trung | KH5 #1–2 | **Backend gộp + QC đạt 18:05**; chờ E2E AGY |
| 4 | M9 | Y tế; khoản thu; CSVC; thông báo đa kênh | KH5 #3–6 | dự kiến 21:15–21:30 |
| 5 | M10 | Tuyển sinh lớp 10 + xếp lớp (K1, K2); kết chuyển năm học — **backend: [CODEX-M10](tasks/CODEX-M10.md) song song từ 16:35**; UI: AGY sau M9 | KH6 mức 1 | song song |
| 6 | M11 | Kiểm tra lại/rèn luyện hè; tốt nghiệp + đăng ký thi — **backend: [CODEX-M11](tasks/CODEX-M11.md) từ 17:45** | KH6 mức 1 | song song |
| 7 | [M12 gọn](tasks/AGY-BE-M12.md) | **Gộp M13, bản gọn** — 8 phân hệ: thi đua; văn thư + lịch công tác; nghỉ phép → dạy thay; họp PH; đánh giá GV + BDTX; tư vấn tâm lý; CLB; báo cáo Sở | KH6 mức 2 + 3 | **XONG — gộp BE+UI (`991fb67`, `1b8595a`)** |
| 8 | ~~M13~~ | Đã gộp vào M12 gọn (28/11 16:30) | — | — |
| 9 | [NT-6](tasks/NT-6.md) | Nghiệm thu cuối KH5 + KH6: **chụp lại minh chứng** + **kiểm thử CSDL** + **thử tải 50 người** + **QC độc lập** + **biên bản/báo cáo cuối** | — | **ĐANG LÀM (Mục 1–2 xong; AGY Phần A, Codex Phần B)** |
Quy tắc: xong mốc → báo cáo → Claude kiểm + gộp → Claude nhắn "giao mốc tiếp" (không tự nhảy mốc khi chưa gộp).

## Đã xong
| Mã | Bên | Kết quả |
|---|---|---|
| CLAUDE-T01 | Claude | Bản chuẩn `docs/baseline/2026-11-27/` (53 API, 44 ảnh) |

## Lộ trình mốc tới khi xong toàn bộ kế hoạch
Theo thứ tự giai đoạn của Kế hoạch 1 mục 6. Claude tạo migration và file dùng chung **trước** mỗi mốc của Codex/AGY; mốc sau chỉ giao khi mốc trước đã gộp.

| Đợt | Giai đoạn KH1 | Claude (điều phối, schema, gộp) | Codex (backend) | AGY (giao diện) |
|---|---|---|---|---|
| 1 | 0a, 0b, 6 (UI) | **CLAUDE-M1**: V24, mở `/api/v1/portal/**`, rồi giai đoạn 1 (V25 vai trò/quyền mới, lọc menu theo quyền, sửa 403/404) | **CODEX-M1**: backend trang chính sang Java, khớp 34/34 | **AGY-M1**: toàn bộ giao diện thư viện React |
| 2 | 0b xong, 2, 4 | **CLAUDE-M2**: chuyển trang chính sang Java + tắt Node; V26–V27 (hồ sơ HS, cán bộ) | **CODEX-M2**: API hồ sơ HS/cán bộ/gia đình/lịch sử, phân quyền dữ liệu nhạy cảm + audit; **script sinh dữ liệu 500 HS** phần người (HS, PH, cán bộ, lớp 3 năm, phân công) | **AGY-M2**: trang hồ sơ HS & cán bộ (tab), menu/tab theo vai trò, trang chính hiện "Xin chào…" (TH-12) |
| 3 | 3, 4 | **CLAUDE-M3**: V28–V30 (điểm TT22, môn CT 2018 + tổ hợp, TKB) | **CODEX-M3**: bộ tính TT22 + thi bù + kết quả HK/năm + học bạ/ký duyệt; thuật toán xếp TKB; sinh điểm 3 năm, chuyên cần, TKB | **AGY-M3**: sổ điểm TX/GK/CK có thi bù, học bạ (PDF), GVCN chốt rèn luyện, giao diện TKB kéo thả + bảng vi phạm |
| 4 | 5, 6 | **CLAUDE-M4**: V31–V34 (khen thưởng/kỷ luật, tổ chuyên môn, thư viện số, sách giấy/thẻ/mượn) | **CODEX-M4**: backend tổ chuyên môn, khen thưởng/kỷ luật; backend thư viện số (thay Python, dịch vụ nội dung sách nội bộ) + sách giấy/thẻ/mượn trả/quá hạn; sinh dữ liệu tương ứng | **AGY-M4**: UI tổ chuyên môn, khen thưởng/kỷ luật; nối thư viện React vào Java, "Sách của tôi", thẻ, quầy mượn/trả và quản trị thư viện trong cổng nội bộ |
| 5 | 6 xong, 7 | **CLAUDE-M5**: thay `/thu-vien-so/` bằng thư viện React, tắt giao diện Python; V35 (ngân hàng đề) | **CODEX-M5**: backend ngân hàng đề, nhập VNHSGE, chấm tự động, thống kê; sinh đề/lượt làm bài | **AGY-M5**: UI ngân hàng đề (GV tạo/chia sẻ, tổ trưởng duyệt, HS làm bài, thống kê); test Playwright xuyên suốt toàn hệ thống |
| 6 | Nghiệm thu (theo [Kế hoạch 4](../../implementation/KE-HOACH-4-KIEM-THU-TONG-THE.md)) | **CLAUDE-M6**: chạy toàn bộ Kế hoạch 3 (TH, PQ, HS, DT, TKB, TCM, TV, NHD, DL), `verify-demo-school.sql`, biên bản nghiệm thu, báo cáo kỹ thuật, kịch bản demo | Sửa lỗi theo biên bản | Sửa lỗi theo biên bản, chụp ảnh/video demo |

## Nhật ký
- 27/11 — Tạo worktree `agents/codex` (nhánh `codex/work`) và `agents/agy` (nhánh `agy/work`); DB `thptphanvanhon_codex`, `thptphanvanhon_codex_test`; giao CODEX-T01, AGY-T01.
- 27/11 — Người dùng đã khởi động Codex và AGY; Claude bắt đầu CLAUDE-T01, CLAUDE-T02.
- 27/11 — Mở hộp thư chung `mailbox/`. CLAUDE-T01 xong: bản chuẩn ở `docs/baseline/2026-11-27/`.
- 27/11 — Chuyển sang giao theo mốc lớn: CODEX-M1 (gồm CODEX-T01), AGY-M1 (gồm AGY-T01).
- 27/11 — Người dùng giao Claude điều phối liên tục tới khi xong toàn bộ kế hoạch; ghi lộ trình 6 đợt.
- 27/11 — V24 + SecurityConfig gộp vào master; đã báo Codex. Claude chuyển chế độ điều phối tiết kiệm (chờ hồi quota).
- 28/11 — Gộp AGY-M1 và CODEX-M1. Giao CODEX-M2 (được ủy quyền viết V25–V27) và AGY-M2 (mốc lớn, quyền sửa giới hạn một số file dùng chung). Chưa chuyển trang chính sang Java (CLAUDE-M2) — chờ review.
- 28/11 — CLAUDE-M2 (phần API): trang chính gọi Java qua 5173, đối chiếu 35/35; sửa lỗi chia đường dẫn /gioi-thieu/c/...; test master 283/283. Node còn phục vụ file tĩnh + cầu nối thư viện cũ tới CLAUDE-M5.
- 28/11 — Gộp CODEX-M2 (master 291/291 test). Giao CODEX-M3 (ủy quyền V28–V30 + hợp đồng GRADING/TIMETABLE). Viết Kế hoạch 4 (kiểm thử tổng thể, kiểm tra chéo Claude↔AGY).
- 28/11 — Bản chính chuyển sang DB `thptphanvanhon_demo` (V1–V27). Codex hết quota, CODEX-M3 PARTIAL (không gộp). Tạo worktree `agents/agy-be` (nhánh `agy-be/work` từ `b6c1439`), giao AGY-BE-M3 cho phiên Antigravity backend mới.
- 28/11 — Nạp dữ liệu demo-school lên bản chính (504 HS, 336 tốt nghiệp, 52 cán bộ, 252 PH; verify đạt); mật khẩu demo chung `Demo@2026` cho tài khoản `demo_school_*`.
- 28/11 — Gộp AGY-M2 (master 80/80 test frontend). Sửa Kế hoạch 4 theo góp ý chéo của AGY + 8 chuỗi nghiệp vụ thật. Giao AGY-M3.
- 28/11 03:50 — Gộp AGY-BE-M3 (backend 304/304 live) và AGY-M3 (86/86). Sửa cầu thư viện chặn POST qua 5173 (`d3b2e89`). Lập `TIEN-DO-NGHIEM-THU.md`. Giao đợt 4: AGY-BE-M4 (ủy quyền V31–V34, thêm matcher SecurityConfig cho API thư viện công khai, khóa `app.library.*`) và AGY-M4.
- 28/11 06:30 — Gộp AGY-BE-M4 (310/310). Claude sửa tin thư viện (homeItems) và reset seed (notifications). Bản chính lên V34, DL-01..16 đạt. Giao AGY-BE-M5. Quyết định số 8: sách số chỉ lưu thông tin, Java gọi thẳng bên thứ 3, tắt hẳn Python/Node ở đợt 5.
- 28/11 06:50 — Gộp AGY-M4 (93/93; e2e 13/13 trên 8080). Giao AGY-M5. Sau AGY-M5 phần A: Claude làm CLAUDE-M5 (React tại /thu-vien-so/*, tắt Python + Node).
- 28/11 07:20 — Gộp AGY-BE-M5 (312/312). Bản chính lên V35. Giao AGY-BE-M6 (kiểm thử API/phi chức năng/cài đặt).
- 28/11 08:30 — Gộp AGY-M5 (99/99). CLAUDE-M5: chuyển hẳn thư viện React /thu-vien-so, tắt Node + Python trên bản chính. Giao AGY-M6. Đợt 6 đang chạy: AGY-BE-M6 (API/phi chức năng/cài đặt) + AGY-M6 (giao diện/ảnh); sau đó CLAUDE-M6 lập biên bản + báo cáo.
- 28/11 11:00 — Gộp AGY-M6 + AGY-BE-M6 + bản sửa sau kiểm tra chéo; dọn dữ liệu thử; nạp lại sạch (DL-01..18). **Khóa sổ nghiệm thu: 60/61 ĐẠT, 1 cần thầy cô (DT-03).** Toàn bộ kế hoạch KH1–KH4 hoàn thành (slide bỏ theo người dùng).
- 28/11 13:05 — Người dùng yêu cầu bổ sung nhập/xuất Excel. Giao AGY-BE-M7 + AGY-M7 (hạn 14:30).
- 28/11 13:35 — Người dùng duyệt KH6 (kèm K1/K2 kết nối tuyển sinh) và giao Claude chia việc cho Antigravity. Lập hàng đợi M7 → MAI → M8 → M9 → M10–M13 → NT-6.
- 28/11 14:08 — Gộp M7 (BE 322/322, FE 111/111). Claude kiểm độc lập trên bản chính: xuất sổ điểm 11A1 Toán → nhập lại không đổi điểm (md5 trùng); sửa 1 ô → đúng 1 ô cập nhật; điểm 11 bị chặn; token sai 400 PREVIEW_MISMATCH; HS xuất 403; TKB toàn trường + quá hạn xuất được; nhập sách 2 bản → mã vạch TVB-xxxx-001/002, gửi lại 409 ALREADY_IMPORTED. Xóa sách KT-, nạp lại sạch DL-01..18 đạt. Chuyển MAI.
- 28/11 15:45 — Gộp MAI (BE 324/324, FE 115/115, lint 0 lỗi). Claude kiểm 34 câu/7 vai trò trên bản chính: đúng phạm vi + quy chế nguyên văn; 10 lỗi (mã HS sang Gemini, đếm 429 gấp đôi, IP sau proxy, chuyên cần sai, gợi ý BGH không trả lời, 'hôm nay dạy tiết nào', thứ tự lịch, tầng 2 lạc đề, LaTeX/mã thô) → AGY-BE MAI-R2 hạn 16:40. Giao AGY-M8; M8 lùi 18:15.
- 28/11 16:30 — Người dùng duyệt **gộp M12 + M13 thành bản gọn** (8 phân hệ, mỗi phân hệ 1 trang chính, đủ chức năng chính + dữ liệu, ~2,5 giờ). Phiếu AGY-BE-M12/AGY-M12 viết lại; AGY-BE-M13/AGY-M13 đánh dấu đã gộp. Hàng đợi: MAI-R2 → M8 → M9 → M10 → M11 → M12 gọn → NT-6.
- 28/11 16:35 — Người dùng yêu cầu chia thêm cho Codex. Giao **CODEX-M10** (backend + seed tuyển sinh/kết chuyển) chạy song song; migration tên tạm V900/V901 (Claude đánh số lại khi gộp), seed tách `seed_m10.sql`, module mới. AGY-BE: MAI-R2 → M8 → M9 → M11 → M12 gọn.
- 28/11 17:25 — **Nghiệm thu MAI.** Gộp MAI-R2 (279853c). Claude kiểm lại 36 câu/7 vai trò trên bản chính: 10/10 lỗi đã hết (GV không dạy hỏi mã HS → FORBIDDEN_SCOPE, GV dạy 12A1 chỉ thấy môn mình; gợi ý BGH ra phổ học lực; 'hôm nay dạy tiết nào' → Thứ Bảy không có tiết; lịch tuần đúng thứ tự; nối tiếp → CLARIFY; ở lại lớp → Điều 12–13 có nguồn; không LaTeX/mã thô). Claude tự sửa 1 lỗi nhỏ: Gemini trả 503/429 (quá tải/giới hạn khóa) thì câu báo nói sai 'khóa để trống' → nay báo đúng lý do. Còn lại không chặn: (a) 'Năm học trước em vắng mấy buổi?' trả học bạ thay vì chuyên cần năm trước; (b) PortalNewsStoreIntegrationTest chập chờn khi chạy cả bộ (chạy riêng 3/3 đạt) → NT-6; (c) điểm danh demo năm nay chỉ 6 buổi/HS (thưa) → bổ sung qua sổ đầu bài M8/NT-6. Ghi nhận: 2 điểm Claude kiểm nhầm ở vòng 1 (vắng có phép là năm trước; hits gấp đôi do Claude chạy 2 lượt).
- 28/11 17:45 — **CODEX-M10 xong backend** (`codex/work@336e557`, 340/340, TS-01..10 + KC-01..05, seed 2 lượt trùng, DL cũ 18/18 + DL-M10 7/7). Chưa gộp: chờ M8 (V36–V37) gộp rồi đổi V900/V901 → số nối tiếp. Claude QC sơ bộ: mã tra cứu SecureRandom + băm, giới hạn qua ClientIpResolver, tài khoản dùng liên kết đặt mật khẩu một lần — đạt; lỗi: `reset_m10.sql` chặn reset khi đợt mô phỏng đã hoàn tất → sửa trong M11. Giao **CODEX-M11** (backend kiểm tra lại/rèn luyện hè + tốt nghiệp/đăng ký thi). AGY làm trước UI M10. **Cần kiểm tra ở NT-6:** Codex dẫn Điều lệ trường mới **TT15/2026/TT-BGDĐT** (hiệu lực 10/05/2026) thay TT32/2020 — đối chiếu lại mọi trích dẫn TT32/2020 (tổ chuyên môn 2 tuần/lần, sĩ số 45…).
- 28/11 17:55 — Gộp **AGY-BE-M8** (`3b1b1c4`, V36–V37, 327/327, DL-01..20) và **CODEX-M10** (`336e557`, đổi V900/V901 → **V38/V39**). Phát hiện các bên dùng chung DB test `thptphanvanhon_test` (biến đúng là `POSTGRES_TEST_DB`) → yêu cầu DB test riêng mỗi bên. Giao AGY-BE-M9 (migration từ V40). Claude đang chạy test toàn bộ + kiểm API M8/M10 trên bản chính.
- 28/11 18:05 — Bản chính chạy master `90eb7e6` (M8 + M10, V36–V39 áp dụng 0,5 s trên DB demo đầy đủ), test toàn bộ 342/342 (DB riêng), nạp lại DL-01..20 đạt. Claude kiểm nghiệp vụ độc lập M8 + M10: đạt (4.247 tiết sổ đầu bài không trùng; phòng thi ≤ 24; giám thị không coi môn mình dạy mọi khối, không 2 phòng cùng giờ, chênh ≤ 1 ca; điểm GK khớp sổ 100%; CK chưa có điểm; tuyển sinh 2026 = 168 nhập học khớp lớp 10 + 17 không nhập học; mã tra cứu băm, khách sai 10 lần → 429; kết chuyển preview bị chặn đúng, năm hiện tại không đổi; HS gọi tuyển sinh/kết chuyển → 403). Còn: điểm danh buổi năm nay vẫn thưa (8 ngày) → AGY-BE làm kèm M9. Duyệt hợp đồng M9 (6 điều kiện: học phí công lập miễn theo NQ 217/2025/QH15, tài khoản y tế/kế toán/văn phòng, GVCN chỉ thấy cảnh báo cần thiết, kênh SMS/Zalo/Email không chứa chi tiết nhạy cảm, IN_APP không tắt được, đặt phòng kiểm trùng lịch thi). AGY chạy E2E M8 + M10 trên 8080.
- 28/11 18:25 — **CODEX-M11 xong** (`codex/work@eb76268`, 352/352, KTL-01..04 + TN-01..05, seed 2 lượt trùng, DL 20/20 + M10 7/7 + M11 8/8; sửa reset M10 khi đợt mô phỏng đã hoàn tất — có minh chứng). Chờ gộp sau M9 (V902/V903 → V44/V45). **M12 gọn chia đôi:** Codex làm Phần B (3.1–3.4) ngay — `tasks/CODEX-M12B.md`; AGY-BE làm Phần A (2.1–2.4) sau M9. **NT-6 cần đối chiếu web:** Codex dẫn TT89/2026 sửa Điều 13–14 TT22 từ 01/12/2026 và TT15/2026 (Điều lệ mới) — rà lại toàn bộ trích dẫn quy chế trong hệ thống + bài hỏi đáp trợ lý AI.
- 28/11 18:50 — Gộp **AGY-BE-M9** (V40–V43) + **CODEX-M11** (V902/V903 → **V44/V45**, giải xung đột `seed_demo_school.py`) + **AGY UI M8/M10** (E2E 16/16, DB sạch). Test 353/353 (DB riêng), bản chính khởi động lại, nạp lại 54/54 DL. QC nghiệp vụ M9 + M11 đạt (học phí 0đ, khoản thu khớp, quyền y tế, IN_APP không tắt, tin kênh ngoài chung chung, 74 ngày điểm danh, kiểm tra lại 24 HS + 2 rèn luyện hè, thi TN 2026 168 quyết định khớp rollover, 2027: 24 chưa ĐK/108 ĐK/36 xác nhận). **Lỗi:** `/fees/me` 500 mọi HS/PH + backend không log stack trace lỗi 500 → AGY-BE sửa kèm M12A. Giao AGY UI M9 + M11. M12A dùng V46, M12B (Codex) V47/V48.
- 28/11 19:40 — Gộp **CODEX-M12B** (V47–V48) + **AGY-BE-M12A** (V49) + sửa `/fees/me` + log lỗi 500. **Toàn bộ backend KH5 + KH6 đã ở bản chính** (master `c0ed701`, V1–V49), 377/377 test, nạp lại 78/78 DL. QC M12 đạt (công văn không trùng số; dạy thay khớp đơn duyệt, không trùng TKB; họp PH; tư vấn bảo mật + audit không nội dung; CLB; báo cáo Sở mở/khóa). Việc nhỏ: trợ lý trả bài lạc đề khi hỏi lịch tư vấn → AGY-BE. Còn lại: UI M9/M11/M12 + E2E (AGY), sửa trích dẫn quy chế (chờ bảng Codex), NT-6.
- 28/11 19:45 — Người dùng giao **quyền gộp nhánh cho Antigravity**; Claude chỉ giám sát, điều phối, duyệt, kiểm tra. **AGY-BE là người tích hợp** theo `QUY-TRINH-GOP-NHANH.md` (gộp chỉ khi Claude gửi thư 'được gộp'; đánh số migration; test DB riêng 0 lỗi; khởi động lại bản chính; nạp lại đủ DL; báo Claude).
- 28/11 20:25 — AGY-BE (người tích hợp) gộp `1523aff` (sửa trích dẫn TT22/TT89/TT15 + chặn tư vấn trong trợ lý) và `70645f2` (UI M9 + M11, E2E 20/20): 377/377 test, nạp lại 51/51 DL, bản chính 200. Claude kiểm độc lập trợ lý: tổ chuyên môn → khoản 3 Điều 13 TT15/2026; ở lại lớp → Điều 12–14 TT22 sửa đổi TT89/2026; lịch tư vấn → câu bảo mật cố định; vắng năm trước → 1 buổi có phép (đúng DB). Đạt.
- 28/11 20:35 — **Claude bàn giao toàn bộ cho Antigravity** (gần hết hạn mức, người dùng yêu cầu): xem `BAN-GIAO-CLAUDE.md`. AGY-BE = người tích hợp + điều phối chất lượng; AGY/Codex kiểm chéo. Bộ QC của Claude: `infra/scripts/acceptance/claude-qc/`. Còn lại: NT-6 (9 mục).
- 28/11 20:46 — **AGY-BE (tích hợp + điều phối)** hoàn tất Mục 1 & Mục 2 NT-6 lên `master@1b8595a`: gộp `8fb57a7` (AI Tầng 1 M8–M12), `2dc09a3` (sửa chập chờn `PortalNewsStoreIntegrationTest`), `b0894dd` (AGY-M12 gọn UI), `764068f` (kịch bản thử tải 50 người), và `68fcb60` (AGY chuẩn hóa trích dẫn TT15/2026 & TT22/TT89/2026 trên frontend, 0 còn TT32/2020). Backend live suite **378/378 PASS** (DB trống), bản chính `:8080`/`:5173` **HTTP 200**, `thptphanvanhon_demo` nạp lại **51/51 true**, 10/10 câu smoke AI M8–M12 đạt. Đã bật đèn xanh AGY chạy **NT-6 Phần A** và nhắc Codex hoàn tất **Mục 3** (`NT-6-DB-REPORT.md`, `NT-6-QUY-CHE-REPORT.md`).
- 28/11 20:45 — **Người dùng dừng hẳn Codex.** Việc của Codex chuyển cho Antigravity: AGY-BE làm nốt NT-6 Phần B (CSDL, từ `reports/NT-6-PROGRESS.md`) + báo cáo quy chế + chỉ mục V50; AGY kiểm chéo nhánh AGY-BE.
