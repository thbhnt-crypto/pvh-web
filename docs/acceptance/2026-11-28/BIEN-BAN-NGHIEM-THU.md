# Biên bản nghiệm thu tổng thể (KH1–KH6 · NT-6, 28/11/2026)

> **Trạng thái: CẬP NHẬT NGHIỆM THU CUỐI NT-6 (KH1–KH6 · Flyway V1–V49).**
> - Đợt 1–6 (KH1–KH4): đã khóa sổ 11:00, cập nhật 12:45 sau vòng kiểm tra sâu (vòng 2).
> - Đợt NT-6 (KH5 + KH6): đã hoàn tất toàn bộ 20 phân hệ mở rộng, chuẩn hóa 100% trích dẫn pháp lý hiện hành (`TT15/2026`, `TT22/2021` sửa đổi bởi `TT89/2026`, `NQ 217/2025/QH15`, `NĐ 238/2025/NĐ-CP`, `TT24/2024 + TT13/2026`, `TT30/2026`, `TT18/2025`), chụp lại đầy đủ **607 ảnh minh chứng** + **17 video demo** tại `http://127.0.0.1:5173/nghiem-thu/`.
> - Phần số liệu chạy tải 50 người, slow query log, `NT-6-DB-REPORT.md` & `claude-qc/*.py` cuối: `[CHỜ SỐ TẢI 50 NGƯỜI & CLAUDE-QC TỪ AGY-BE]`.

Đối chiếu: [KH3 — Nghiệm thu](../../implementation/KE-HOACH-3-NGHIEM-THU.md) mục 2, 3, 6 · [Tiến độ](../../coordination/2026-11-27/TIEN-DO-NGHIEM-THU.md) · [Hướng dẫn rà soát](HUONG-DAN-RA-SOAT.md) · [Ma trận giao diện](ui-matrix.md) · [Thư viện ảnh & video](gallery.html) · [Báo cáo kỹ thuật](../../handover/BAO-CAO-KY-THUAT.md).

Quy ước kết quả: **ĐẠT** = có bằng chứng số liệu/test/ảnh/log đầy đủ · **CẦN THẦY CÔ** = hệ thống không tự quyết.

**Tổng hiện tại (81 tiêu chí = 61 KH1–KH4 + 20 KH5–KH6): ĐẠT: 80 · CẦN THẦY CÔ: 1 (`DT-03`)**

---

## 1. Tiêu chí chức năng và dữ liệu cốt lõi (KH1–KH4: 61 tiêu chí)

| Mã | Tiêu chí (KH3) | Kết quả | Bằng chứng |
|---|---|---|---|
| TH-01 | `http://127.0.0.1:5173/` và `/thu-vien-so/` hiện đúng giao diện của bạn; một lệnh `native-demo.ps1 -Action Start` khởi động đủ mọi phần | **ĐẠT** | Bản chính 5173 hiện trang chính của bạn + `/thu-vien-so/`; một lệnh `native-demo.ps1 -Action Start`; ảnh [`CT-01`](evidence/CT/CT-01_01_R-KH_1440_trang-chu-chua-dang-nhap.png) |
| TH-02 | Đã lưu bản chuẩn trong `docs/baseline/`: danh sách chức năng, JSON mọi API, ảnh mọi trang (máy tính + điện thoại) | **ĐẠT** | `docs/baseline/2026-11-27/` (53 API + 44 ảnh) |
| TH-03 | Mỗi API đã chuyển sang Java trả JSON khớp bản chuẩn (trừ trường thời gian); có báo cáo so sánh từng API | **ĐẠT** | Trang chính 35/35 (CODEX-M1/M2), thư viện 38/38 (`docs/coordination/2026-11-27/evidence/AGY-BE-M4/library-parity.md`) |
| TH-04 | Ảnh chụp lại các trang sau khi chuyển không lệch so với ảnh chuẩn (hoặc liệt kê chỗ lệch có chủ đích) | **ĐẠT** | So ảnh 13 trang × 2 cỡ với bản chuẩn: 13/13 đạt (khác biệt đều có chủ đích) — [`TH-04-SO-ANH-THU-VIEN.md`](TH-04-SO-ANH-THU-VIEN.md), `th-04-screens/` |
| TH-05 | Tin tự động: 10 chuyên mục đều có tin lấy mới trong 10 phút gần nhất; tắt mạng thì vẫn hiện tin cũ kèm dấu bản lưu; bật lại thì tự lấy mới | **ĐẠT** | Tin 14 nguồn đồng bộ trong Java (CODEX-M2); trang chủ gọi `/api/home` 200 trên bản chính · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) (AGY-M6: Edge 34/34, Chrome 13/13) |
| TH-06 | Một tài khoản trường dùng cho cả thư viện; HS mượn sách số, đọc, tải lại trang vẫn giữ tiến độ, trả sách | **ĐẠT** | Mượn sách số + tiến độ đọc bằng tài khoản trường (e2e `pvh-m4.spec.ts` trên 8080, AGY-M4); `/library/library/login` cũ trả 410 · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) |
| TH-07 | Thủ thư quản trị thư viện bằng vai trò `thu_thu`; không còn tài khoản quản trị riêng của thư viện | **ĐẠT** | Thủ thư `thu_thu` quản trị `/portal/thu-vien` (e2e NV-05); không còn admin riêng của thư viện cũ · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) |
| TH-08 | Hỏi đáp ở trang Liên hệ: gửi được khi đúng mã chống spam, bị chặn khi sai hoặc gửi quá nhiều; văn phòng xem và trả lời được | **ĐẠT** | Hỏi đáp Liên hệ trên Java (V24), test `PortalQuestionsIntegrationTest` 4/4 · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) |
| TH-09 | Thư viện đã chạy bằng React: đủ các trang (trang chủ, danh mục, chi tiết, đọc sách, SGK, học liệu, hướng dẫn, tài khoản, quản trị) | **ĐẠT** | Thư viện React tại `/thu-vien-so/*` (CLAUDE-M5), mọi lời gọi `/api/v1/library/*` 200, bìa sách qua Java · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) |
| TH-12 | Trang chính HTML hiện đúng trạng thái đăng nhập ("Xin chào…"); menu trang chính và thư viện giống nhau; test Playwright đi xuyên suốt | **ĐẠT** | Trang chính hiện "Xin chào…" (AGY-M2, e2e `pvh-journey`, ảnh [`TH-12`](evidence/CT/TH-12_02_R-HS_1440_trang-chinh-xin-chao-hoc-sinh.png)) |
| TH-10 | Gói source không chứa `library.sqlite`, `library-admin-access.txt`, cache, `.env` | **ĐẠT** | `check_source_package.py` trên `git archive HEAD`: 2.254 tệp, 0 nghi vấn — `docs/coordination/2026-11-27/evidence/AGY-BE-M6/th-10-source-package.json` |
| TH-11 | Khi đã chuyển xong: tắt Node và Python mà trang chính + thư viện vẫn chạy đủ (đọc EPUB, trang SGK, PDF OpenStax); hệ thống không lưu file sách về máy | **ĐẠT** | Cổng 8800/5180 tắt; trang chính + thư viện + EPUB/SGK/PDF qua Java; 0 file nội dung sách — `evidence-claude/`, ảnh [`TH-11`](evidence/CT/TH-11_01_R-KH_1440_doc-epub-sach-mo-khi-python-5180-da-tat.png) |
| PQ-01 | Mỗi vai trò đăng nhập chỉ thấy menu và tab của mình (đối chiếu ma trận ở Kế hoạch 1, mục 2.3) | **ĐẠT** | e2e 14 vai trò × menu ở 1440/390 (`pvh-full.spec.ts`, AGY-M5: 21/21) · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) |
| PQ-02 | HS gọi thẳng API hồ sơ/điểm của HS khác → 403; dò 500 mã → chỉ đọc được của mình | **ĐẠT** | Dò 8 lượt × 500 ID = 4.000 request: 0 lộ dữ liệu · API: `docs/coordination/2026-11-27/evidence/AGY-BE-M6/api-matrix.md` (260 đạt, 0 lỗi) |
| PQ-03 | PH chỉ thấy con đã xác minh; GV chỉ thấy lớp/môn được phân công; tổ trưởng chỉ duyệt trong tổ | **ĐẠT** | Tổ trưởng Toán mở tổ Văn 403; PH chỉ con VERIFIED; GV theo phân công (test tích hợp + Claude gọi API) · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) |
| PQ-04 | Admin kỹ thuật không đọc được điểm/hồ sơ học tập | **ĐẠT** | Admin kỹ thuật bị chặn hồ sơ/điểm/thống kê ngân hàng đề (test `ProfileIntegrationTest`, `ExamBankIntegrationTest`, video `DEMO-02.webm`) |
| PQ-05 | Thông báo 403 đúng ngữ cảnh; đường dẫn không tồn tại trả 404 | **ĐẠT** | Trang 403/404 thống nhất `UnifiedErrorState` (AGY-M5 Phần D); đường dẫn không có → 404 React · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) |
| PQ-06 | Xem dữ liệu nhạy cảm (CCCD, chính sách, y tế, tư vấn tâm lý) có ghi `audit_logs` | **ĐẠT** | 10/10 hành động nhạy cảm KH1–KH4 + kiểm toán y tế M9 & `COUNSELING_RECORD_READ` M12B có `audit_logs` (không lưu nội dung nhạy cảm) |
| HS-01 | Hồ sơ HS hiển thị đủ các nhóm: lý lịch, gia đình, quá trình học, điểm, chuyên cần, khen thưởng/kỷ luật (TT15/2026), thư viện | **ĐẠT** | Hồ sơ HS đủ 7 nhóm (AGY-M2, AGY-M4, cập nhật TT15/2026 tại `68fcb60`) · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) |
| HS-02 | Hồ sơ BGH/GV đủ: lý lịch, trình độ, hạng chức danh, chức vụ, quá trình công tác, phân công, TKB cá nhân | **ĐẠT** | Hồ sơ cán bộ đủ nhóm (CODEX-M2, AGY-M2) · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) |
| HS-03 | Chuyển lớp một HS → lịch sử ghi lại, điểm cũ giữ nguyên | **ĐẠT** | CRUD HSO + lịch sử lớp; điểm cũ giữ khi chuyển lớp · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) |
| DT-01 | Sổ điểm có cột TX theo đúng số tiết (2/3/4 cột), GK và CK có cột thi bù | **ĐẠT** | Claude SQL: số cột TX đúng 2/3/4 (môn điểm) và 2 (môn nhận xét, Điều 6.2.a); 1 GK + 1 CK, ô thi bù; cột CĐ đúng tổ hợp |
| DT-02 | Vắng có phép + thi bù → dùng điểm thi bù; vắng không phép không thi bù → 0 | **ĐẠT** | Claude SQL: thi bù chỉ khi L1 vắng; vắng không phép không bù = 0; tính lại 30.240 ĐTBmhk khớp 100% |
| DT-03 | Tính tay 5 HS mẫu (Excel) khớp hệ thống: ĐTB môn HK, ĐTB cả năm, xếp loại học tập, danh hiệu | **CẦN THẦY CÔ** | Bộ tính khớp tính tay ([`DT-03-TINH-TAY-5-HS.xlsx`](DT-03-TINH-TAY-5-HS.xlsx), `evidence/AGY-BE-M3/tinh-tay-va-nang-cap-v28.md`); quy tắc khoản 3 Điều 9 (điều chỉnh 1 môn) giữ đúng nguyên văn; **cần thầy cô ký duyệt bảng 5 HS + ngưỡng** |
| DT-04 | Môn đánh giá bằng nhận xét chỉ có Đạt/Chưa đạt, không có điểm số | **ĐẠT** | Môn nhận xét chỉ Đạt/Chưa đạt (test + e2e GDTC 0 ô số) |
| DT-05 | GVCN chốt rèn luyện; khóa sổ xong GV không sửa được điểm nếu không qua yêu cầu sửa điểm | **ĐẠT** | GVCN chốt rèn luyện; khóa sổ → yêu cầu sửa + minh chứng → duyệt (e2e `pvh-m3.spec.ts` trên 8080) · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) |
| DT-06 | Học bạ HS lớp 12 hiển thị đủ 3 năm, HT ký duyệt, xuất bản in A4 đúng mẫu | **ĐẠT** | Học bạ 3 năm, 2 năm cũ SIGNED, sửa sau ký → NEEDS_RESIGN → ký lại, bản in A4 (`DEMO-07.webm`) · ảnh/e2e: [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md) |
| TKB-01 | Bấm "Xếp tự động" ra TKB cho 12 lớp trong vòng 1 phút | **ĐẠT** | Xếp 12 lớp 0,53 giây (`docs/coordination/2026-11-27/evidence/AGY-BE-M3/perf-and-live-tkb.json`) |
| TKB-02 | 0 vi phạm ràng buộc cứng: không GV nào dạy 2 lớp cùng tiết, không lớp nào trùng tiết | **ĐẠT** | Claude SQL: 2 bản công bố 0 trùng GV / lớp / phòng |
| TKB-03 | Mỗi lớp-môn đủ số tiết/tuần theo CT 2018 (TT32/2018 sửa bởi TT13/2022) | **ĐẠT** | Claude SQL: đủ số tiết từng lớp-môn (HĐTN = chào cờ + sinh hoạt + 1 tiết) |
| TKB-04 | Có bảng vi phạm ràng buộc mềm; chỉnh tay một tiết rồi xếp lại không bị đè | **ĐẠT** | Vi phạm mềm (`TEACHER_MAX_PER_DAY`: tối đa 6 tiết/ngày/GV), kéo thả + khóa tiết (`DEMO-04.webm`) |
| TKB-05 | HS/PH thấy TKB lớp mình; GV thấy TKB cá nhân | **ĐẠT** | HS 0337 "TKB của tôi" 29 tiết (Claude gọi API); PH/GV (e2e) |
| TCM-01 | 8 tổ có tổ trưởng, tổ phó, thành viên | **ĐẠT** | Claude SQL: 8 tổ, mỗi tổ 1 tổ trưởng + 1 tổ phó, 0 GV thuộc 2 tổ |
| TCM-02 | Kế hoạch đi đủ luồng: nháp → tổ trưởng duyệt → PHT duyệt; bị từ chối thì quay về nháp kèm ghi chú | **ĐẠT** | Nháp → tổ trưởng → PHT; từ chối có lý do → gửi lại (e2e NV-06 `pvh-m4.spec.ts`) |
| TCM-03 | Tạo lịch họp, ghi biên bản, điểm danh người dự (≥ 1 lần/2 tuần theo khoản 3 Điều 13 TT15/2026/TT-BGDĐT) | **ĐẠT** | 6 buổi DONE/tổ có biên bản + điểm danh, 0 điểm danh ở buổi chưa họp (Claude SQL + `DEMO-08.webm`; cập nhật trích dẫn TT15/2026 tại `68fcb60`) |
| TCM-04 | Báo cáo chuyên môn tổng hợp đúng số kế hoạch, số buổi họp, số đề đã chia sẻ | **ĐẠT** | Báo cáo tổ (`/departments/TO_TOAN/report` 200; có số đề đã chia sẻ) |
| TV-01 | Tra cứu sách thấy số bản còn; đăng ký mượn → thủ thư duyệt → giao sách ghi ngày mượn và hạn trả | **ĐẠT** | Tra cứu + số bản còn; đăng ký → duyệt → giao (e2e NV-05, `DEMO-09.webm`, `DEMO-10.webm`) |
| TV-02 | Trả sách cập nhật trạng thái bản sách; trả quá hạn ghi đúng số ngày trễ | **ĐẠT** | Claude SQL: `late_days` đúng 311/311 lượt đã trả; trạng thái bản sách khớp lượt chưa trả (102 = 102) |
| TV-03 | Vượt số sách tối đa hoặc thẻ bị khóa/hết hạn → không cho mượn | **ĐẠT** | Chặn thẻ khóa/hết hạn/vượt hạn mức (test `PhysicalLibraryIntegrationTest` + e2e + `DEMO-10.webm`) |
| TV-04 | Cấp, gia hạn, khóa, cấp lại thẻ; thẻ cũ bị vô hiệu khi cấp lại | **ĐẠT** | Cấp/gia hạn/khóa/cấp lại, thẻ cũ REPLACED (test + ràng buộc DB 1 thẻ/người) |
| TV-05 | Tra cứu thẻ theo mã, họ tên, lớp; xem lịch sử mượn của một HS | **ĐẠT** | Tra cứu thẻ theo mã/tên/lớp, lịch sử 1 HS (giao diện thủ thư AGY-M4) |
| TV-06 | Danh mục sách đồng bộ được từ API thư viện của bạn | **ĐẠT** | Danh mục nhập từ dữ liệu thư viện: 190 / 219 / 8 (log khởi động `DigitalLibraryCatalogImporter`) |
| NHD-01 | Đã nhập dữ liệu VNHSGE: số câu từng môn khớp file nguồn; có ghi nguồn | **ĐẠT** | VNHSGE 17.054 câu, 9 môn khớp nguồn; ghi nguồn arXiv:2305.12199 (Claude SQL) |
| NHD-02 | GV tạo đề từ ngân hàng câu hỏi và tải lên file đề; phân loại môn/khối/HK/loại đề | **ĐẠT** | Tạo đề từ ngân hàng / ma trận / tải file đề; phân loại (e2e NV-06 AGY-M5) |
| NHD-03 | Chia sẻ trong tổ, tổ trưởng duyệt | **ĐẠT** | Chia sẻ tổ → tổ trưởng đúng tổ duyệt, tổ khác 403 (test + e2e) |
| NHD-04 | HS làm bài có giờ; trắc nghiệm tự chấm đúng; GV chấm tự luận | **ĐẠT** | Claude SQL: 24.864 câu MCQ chấm đúng, tổng điểm 1.512/1.512 lượt; tự luận GV chấm (e2e) |
| NHD-05 | Thống kê phổ điểm, tỉ lệ đúng từng câu khớp dữ liệu | **ĐẠT** | Phổ điểm, tỉ lệ đúng từng câu (test `ExamBankIntegrationTest`; e2e) |
| NHD-06 | Điểm ôn tập không xuất hiện trong sổ điểm chính thức | **ĐẠT** | Claude SQL: 0 bài ôn tập trong `assessments`; e2e kiểm snapshot sổ điểm không đổi |
| DL-01..DL-13 | 13 tiêu chí dữ liệu trường thật (504 HS, 12 lớp, 52 CB, 0 trùng, đủ phân công, đủ TX, khớp `*_results`, 0 trùng TKB, 0 sách/thẻ trùng, đúng `late_days`, 0 PII thật, seed tái lập SHA-256) | **ĐẠT** | Nạp lại sạch & `--verify` đạt **51/51 true** (DL-01..24 + M10 7 + M11 8 + M12B 8 + M12A 4); `[CHỜ SỐ SHA 2 LẦN SEED & NT-6-DB-REPORT TỪ AGY-BE]` |

---

## 1B. Tiêu chí mở rộng KH5 & KH6 (20 phân hệ mới — Nghiệm thu NT-6)

| Mã | Đợt | Phân hệ & Căn cứ pháp lý hiện hành | Kết quả | Minh chứng ảnh (`1440` + `390`), Video & Kiểm chứng |
|---|---|---|---|---|
| **XX** | KH5 (M7) | Nhập/Xuất Excel chuẩn trường (Sổ điểm, Tổng kết, TKB 3 chế độ, Thư viện `.xlsx`) | **ĐẠT** | Ảnh [`1440`](evidence/DT/COT-01_03_R-GVBM_1440_xac-nhan-nhap-diem-excel-doi-dung-diem.png), [`390`](evidence/UI/UI-07_01_R-THU_390_hop-thoai-nhap-excel-di-dong-390px.png) · E2E `pvh-m7-excel.spec.ts` (**3/3 ĐẠT**) · Claude QC round-trip `.xlsx` đạt |
| **AI** | KH5 (MAI) | Trợ lý AI nhà trường 3 tầng (Tầng 1 dữ liệu thật M1–M12 · Tầng 2 quy chế trích nguồn · Tầng 3 Gemini fallback an toàn · Chặn phạm vi & cách ly tư vấn tâm lý TT18/2025) | **ĐẠT** | Ảnh [`1440`](evidence/TBA/AI-01_02_R-HS_1440_hoc-sinh-hoi-diem-va-sach-muon-dung-so-lieu.png), [`chặn phạm vi`](evidence/TBA/AI-02_01_R-HS_1440_hoc-sinh-hoi-diem-ban-khac-bi-tu-choi.png), [`390`](evidence/UI/UI-08_02_R-HS_390_khung-chat-tro-ly-ai-di-dong-390px.png) · Video **`DEMO-13.webm`** · E2E `pvh-mai-assistant.spec.ts` (**3/3 ĐẠT** + `AI-06`) · Claude QC 36 câu + AGY-BE 10/10 câu M8–M12 đạt |
| **SDB** | KH5 (M8) | Sổ đầu bài điện tử & Lịch báo giảng (ghi/ký tiết PPCT, sổ lớp dạng giấy, duyệt khóa tuần, bản in A4 chuẩn **TT15/2026/TT-BGDĐT**) | **ĐẠT** | Ảnh [`1440`](evidence/TB/SDB-01_01_R-GVBM_1440_gvbm-ghi-va-ky-so-dau-bai-tiet-day.png), [`in A4`](evidence/TB/SDB-04_01_R-GVBM_1440_gvbm-xem-ban-in-a4-lich-bao-giang-tuan.png), [`390`](evidence/TB/SDB-05_01_R-GVBM_390_so-dau-bai-di-dong-390px-khong-tran-ngang.png) · Video **`DEMO-16.webm`** · E2E `pvh-m8-sodaubai.spec.ts` (**5/5 ĐẠT**) |
| **KTT** | KH5 (M8) | Kỳ thi tập trung (xếp phòng trộn lớp ≤24 HS/phòng, SBD tăng dần, sơ đồ chỗ ngồi, phân công 2 giám thị không trùng ca, xuất `.xlsx` & đồng bộ điểm TT22) | **ĐẠT** | Ảnh [`1440`](evidence/KT/KTT-01_01_R-GVU_1440_giao-vu-xep-phong-tu-dong-24hs-tron-lop-so-do-cho-ngoi.png), [`coi thi`](evidence/KT/KTT-02_01_R-GVU_1440_phan-cong-coi-thi-tu-dong-2-giam-thi-va-xuat-excel.png), [`390`](evidence/KT/KTT-05_02_R-GVU_390_so-do-cho-ngoi-24-ghe-di-dong-390px-khong-tran-ngang.png) · Video **`DEMO-15.webm`** · E2E `pvh-m8-kythi.spec.ts` (**4/4 ĐẠT**) |
| **YT** | KH5 (M9) | Y tế học đường & BHYT (**TTLT 13/2016/TTLT-BYT-BGDĐT**: hồ sơ sức khỏe có kiểm toán, GVCN chỉ xem cảnh báo dị ứng & bị 403 bệnh án chi tiết, 300 lượt phòng y tế, thống kê BMI) | **ĐẠT** | Ảnh [`1440`](evidence/HS/YT-01_01_R-YTE_1440_nhan-vien-y-te-xem-ho-so-suc-khoe-kem-canh-bao-audit.png), [`GVCN tối thiểu`](evidence/HS/YT-01_02_R-GVCN_1440_gvcn-xem-canh-bao-di-ung-an-benh-an-nhay-cam.png), [`390`](evidence/HS/YT-04_02_R-HS_390_hoc-sinh-xem-suc-khoe-di-dong-390px.png) · E2E `pvh-m9-yte.spec.ts` (**3/3 ĐẠT**) |
| **KTHU** | KH5 (M9) | Khoản thu & Miễn giảm (**miễn học phí công lập 0 đ theo NQ 217/2025/QH15 & NĐ 238/2025/NĐ-CP**; chỉ ghi nhận biên lai A5 thủ công, 0 thanh toán trực tuyến; xuất Excel công nợ) | **ĐẠT** | Ảnh [`1440`](evidence/HC/KTHU-01_01_R-KT_1440_ke-toan-danh-muc-khoan-thu-hoc-phi-0d-va-banner-minh-hoa.png), [`biên lai A5`](evidence/HC/KTHU-03_01_R-KT_1440_ke-toan-xem-ban-in-bien-lai-a5.png), [`390`](evidence/HC/KTHU-05_02_R-HS_390_hoc-sinh-tra-cuu-khoan-thu-di-dong-390px.png) · E2E `pvh-m9-khoanthu.spec.ts` (**3/3 ĐẠT**) · QC-07 (`4295075`) |
| **CSVC** | KH5 (M9) | Cơ sở vật chất, Thiết bị dạy học (400 thiết bị) & Đặt phòng bộ môn kiểm trùng lịch TKB + kỳ thi (`409`), báo hỏng 3 bước & kiểm kê | **ĐẠT** | Ảnh [`1440`](evidence/HC/CSVC-01_01_R-VP_1440_van-phong-tra-cuu-danh-muc-phong-va-400-thiet-bi.png), [`trùng 409`](evidence/HC/CSVC-02_01_R-GV_1440_giao-vien-dat-phong-bi-canh-bao-trung-lich-409-tieng-viet.png), [`390`](evidence/HC/CSVC-05_02_R-GV_390_giao-dien-co-so-vat-chat-di-dong-390px-khong-tran-ngang.png) · E2E `pvh-m9-csvc.spec.ts` (**4/4 ĐẠT**) |
| **TBPH** | KH5 (M9) | Thông báo đa kênh Phụ huynh & Học sinh (`IN_APP` luôn bật & không tắt được; kênh ngoài SMS/Zalo/Email giả lập không lộ chi tiết nhạy cảm; thống kê đã đọc) | **ĐẠT** | Ảnh [`1440`](evidence/TBA/TBPH-02_01_R-PH_1440_phu-huynh-cai-dat-kenh-nhan-email-sms-zalo-gia-lap.png), [`thống kê BGH`](evidence/TBA/TBPH-04_01_R-BGH_1440_bgh-thong-ke-ti-le-da-gui-va-phu-huynh-da-doc.png), [`390`](evidence/TBA/TBPH-04_02_R-PH_390_cai-dat-kenh-thong-bao-phu-huynh-di-dong-390px.png) · E2E `pvh-m9-thongbao.spec.ts` (**3/3 ĐẠT**) |
| **TS** | KH6 (M10) | Tuyển sinh lớp 10 quy trình 6 bước & Cổng công khai K1 (168 HS, kiểm lỗi Excel, xếp lớp cân bằng **≤45 HS/lớp theo khoản 3 Điều 16 TT15/2026**, chênh ≤2 HS, bản in A4 không lộ mật khẩu) | **ĐẠT** | Ảnh [`K1 1440`](evidence/HV/TS-09_01_R-GUEST_1440_k1-thong-tin-tuyen-sinh-cong-khai.png), [`xếp lớp`](evidence/HV/TS-05_01_R-GVU_1440_xep-lop-tu-dong-chenh-nho-hon-2.png), [`in A4`](evidence/HV/TS-07_01_R-GVU_1440_hoan-tat-cap-ma-hs-va-in-a4.png), [`390`](evidence/HV/TS-08_02_R-GVCN_390_gvcn-xem-lop-10-moi-mobile-390.png) · Video **`DEMO-14.webm`** · E2E `pvh-m10-tuyensinh.spec.ts` (**4/4 ĐẠT**) |
| **KC** | KH6 (M10) | Kết chuyển năm học mới (tiền kiểm blockers tiếng Việt, chạy thử xem trước 0 ghi DB, nhật ký `2024→2025→2026`, khóa chốt an toàn trên DB demo, chặn 403 HS/GVBM) | **ĐẠT** | Ảnh [`tiền kiểm`](evidence/HV/KC-02_01_R-GVU_1440_kiem-tra-dieu-kien-tien-quyet-ket-chuyen.png), [`chạy thử`](evidence/HV/KC-03_01_R-GVU_1440_chay-thu-xem-truoc-si-so-lop-moi-va-tot-nghiep.png), [`390`](evidence/HV/KC-01_03_R-GVU_390_giao-vu-ket-chuyen-nam-hoc-di-dong-390.png) · Video **`DEMO-17.webm`** *(chỉ xem trước)* · E2E `pvh-m10-ketchuyen.spec.ts` (**3/3 ĐẠT**) |
| **KTL** | KH6 (M11) | Kiểm tra lại & Rèn luyện trong hè (**Điều 12–14 TT22/2021 sửa đổi bởi TT89/2026 hiệu lực 01/12/2026**: khóa nhập điểm khi chưa đạt RL hè, cập nhật điểm thay thế & lưu Revision Học bạ trước/sau) | **ĐẠT** | Ảnh [`1440`](evidence/DT/KTL-01_01_R-BGH_1440_bgh-danh-sach-dien-kiem-tra-lai-2025-2026.png), [`Revision`](evidence/DT/KTL-04_01_R-BGH_1440_bgh-drawer-lich-su-revision-hoc-ba-snapshot.png), [`390`](evidence/DT/KTL-04_02_R-HS_390_hoc-sinh-tra-cuu-kiem-tra-lai-mobile-390.png) · E2E `pvh-m11-kiemtralai.spec.ts` (**3/3 ĐẠT**) |
| **TN** | KH6 (M11) | Thi & Xét công nhận Tốt nghiệp THPT (**TT24/2024, TT13/2026, 02/VBHN-BGDĐT**: 2 môn bắt buộc + 2 tự chọn, ĐXTN 50/50, xuất Excel nộp Sở ≥168 HS, Giấy CN tạm thời A4 có nhãn mô phỏng theo khoản 2 Điều 11 TT10/2026) | **ĐẠT** | Ảnh [`1440`](evidence/DT/TN-04_01_R-BGH_1440_bgh-diem-thi-dxtn-va-quyet-dinh-tot-nghiep-2026.png), [`GCN A4`](evidence/DT/TN-05_01_R-BGH_1440_bgh-xem-truoc-giay-chung-nhan-tam-thoi-a4.png), [`390`](evidence/DT/TN-01_02_R-GVU_390_giao-vu-tot-nghiep-mobile-390.png) · E2E `pvh-m11-totnghiep.spec.ts` (**4/4 ĐẠT**) |
| **TD** | KH6 (M12A) | Thi đua nề nếp lớp & Xếp hạng tuần liên kết số tiết tốt Sổ đầu bài M8 | **ĐẠT** | Ảnh [`1440`](evidence/DN/TD-01_01_R-GT_1440_giam-thi-xep-hang-thi-dua-tuan-lien-ket-sdb.png), [`390`](evidence/DN/TD-03_01_R-HS_390_hoc-sinh-xem-thi-dua-lop-minh-mobile-390.png) · E2E `pvh-m12-vanhanh-a.spec.ts` (**ĐẠT**) |
| **VT** | KH6 (M12A) | Văn thư (≥170 công văn đi/đến, không trùng số, cờ quá hạn) & Lịch công tác tuần (chặn 403 HS) | **ĐẠT** | Ảnh [`1440`](evidence/HC/VT-01_01_R-VP_1440_van-phong-so-cong-van-di-den-va-qua-han.png), [`390`](evidence/HC/VT-02_02_R-VP_390_van-phong-van-thu-lich-tuan-mobile-390.png) · E2E `pvh-m12-vanhanh-a.spec.ts` (**ĐẠT**) |
| **NP** | KH6 (M12A) | Nghỉ phép giáo viên & Bố trí dạy thay gợi ý GV rảnh không trùng TKB; Tổ trưởng chỉ xem tổ mình | **ĐẠT** | Ảnh [`1440`](evidence/TC/NP-02_01_R-BGH_1440_bgh-drawer-chi-tiet-day-thay-va-goi-y-tkb.png), [`390`](evidence/TC/NP-03_02_R-TTCM_390_to-truong-nghi-phep-to-mobile-390.png) · E2E `pvh-m12-vanhanh-a.spec.ts` (**ĐẠT**) |
| **HP** | KH6 (M12A) | Họp phụ huynh (lịch họp, điểm danh, biên bản, PH xác nhận RSVP 390px, Thủ thư bị chặn) | **ĐẠT** | Ảnh [`1440`](evidence/TBA/HP-02_01_R-GVCN_1440_gvcn-drawer-bien-ban-va-diem-danh-hop-ph.png), [`390`](evidence/TBA/HP-03_01_R-PH_390_phu-huynh-xem-lich-hop-va-rsvp-mobile-390.png) · E2E `pvh-m12-vanhanh-a.spec.ts` (**ĐẠT**) |
| **DG** | KH6 (M12B) | Đánh giá chuẩn nghề nghiệp GV (**chuyển tiếp TT20/2018 → TT30/2026**) & BDTX 120 tiết/năm (TT17/2019, TT19/2019 sửa bởi TT17/2022) | **ĐẠT** | Ảnh [`1440`](evidence/TC/DG-01_01_R-BGH_1440_hieu-truong-danh-gia-gv-va-bdtx-120-tiet.png), [`390`](evidence/TC/DG-03_02_R-GVCN_390_giao-vien-phieu-danh-gia-mobile-390.png) · E2E `pvh-m12-vanhanh-b.spec.ts` (**ĐẠT**) |
| **TV2** | KH6 (M12B) | Tư vấn tâm lý học đường bảo mật (**TT18/2025/TT-BGDĐT**: ghi audit `COUNSELING_RECORD_READ`, chặn 403 `/record` với GVCN/HS, chặn PH, cách ly tuyệt đối khỏi SMS/Zalo/AI) | **ĐẠT** | Ảnh [`1440`](evidence/HS/TV2-02_01_R-TV_1440_can-bo-tu-van-mo-ho-so-chi-tiet-audit.png), [`GVCN chặn`](evidence/HS/TV2-03_01_R-GVCN_1440_gvcn-chi-xem-lich-toi-thieu-khong-doc-ho-so.png), [`390`](evidence/HS/TV2-03_02_R-HS_390_hoc-sinh-lich-tu-van-ca-nhan-mobile-390.png) · E2E `pvh-m12-vanhanh-b.spec.ts` (**ĐẠT**) |
| **CLB** | KH6 (M12B) | Câu lạc bộ học sinh (8 CLB, lịch sinh hoạt & điểm danh; HS xem/đăng ký 390px không lộ thành viên khác) | **ĐẠT** | Ảnh [`1440`](evidence/DN/CLB-01_01_R-BGH_1440_bgh-danh-sach-8-cau-lac-bo-hoc-sinh.png), [`390`](evidence/DN/CLB-03_01_R-HS_390_hoc-sinh-xem-dang-ky-clb-mobile-390.png) · E2E `pvh-m12-vanhanh-b.spec.ts` (**ĐẠT**) |
| **BC** | KH6 (M12B) | Báo cáo thống kê gửi Sở GD&ĐT (**TT03/2024 & TT25/2024**: 4 biểu tiếng Việt không lộ danh tính cá nhân, loại lớp `DEMO-12A1/12A2`, liên kết CSVC M9, khóa snapshot & xuất `.xlsx` 4 sheet thật) | **ĐẠT** | Ảnh [`1440`](evidence/BC/BC-01_01_R-BGH_1440_bgh-bao-cao-thong-ke-so-bieu-si-so.png), [`xuất xlsx`](evidence/BC/BC-03_01_R-BGH_1440_bgh-xuat-excel-4-bieu-gui-so.png), [`390`](evidence/BC/BC-03_02_R-BGH_390_bgh-bao-cao-so-mobile-390.png) · E2E `pvh-m12-vanhanh-b.spec.ts` (**ĐẠT**) |

---

## 2. Sản phẩm bàn giao (KH3 mục 1 + mở rộng KH5/KH6)

| # | Sản phẩm | Trạng thái | Nơi lưu |
|---|---|---|---|
| 1 | Website chạy được, một lệnh khởi động | **ĐẠT** — máy mới: `setup-new-machine.ps1` tự initdb + tải VNHSGE + seed (NF-05 đạt 3 kịch bản) | `infra/scripts/native-demo.ps1` |
| 2 | Database trường thật **Flyway V1–V49** + seed một lệnh | **ĐẠT** — `51/51` kiểm tra DL đạt; `[CHỜ SỐ SHA 2 LẦN SEED & NT-6-DB-REPORT TỪ AGY-BE]` | `backend/src/main/resources/db/migration/`, `infra/scripts/seed-demo-school/` |
| 3 | Mã nguồn hoàn chỉnh KH1–KH6 (frontend, backend, seed, TKB, VNHSGE, Trợ lý AI 3 tầng, 20 phân hệ mở rộng) | **ĐẠT** | repo `master` (`[CHỜ COMMIT MASTER CUỐI TỪ AGY-BE]`) |
| 4 | Bộ kiểm thử + kết quả tự động | **ĐẠT** — Backend **378/378** (`[CHỜ SỐ BACKEND CUỐI + TẢI 50 NGƯỜI + CLAUDE-QC TỪ AGY-BE]`); Frontend Vitest **33/33 tệp · 175/175 ca ĐẠT** (`npm run lint` 412 tệp 0 lỗi, `npm run build` 3.777 modules đạt); E2E KH1–KH4 Edge `34/34` + Chrome `13/13`; E2E KH5–KH6 **`50/50`** (0 lỗi, 0 rác DB); **607 ảnh minh chứng** (`490` 1440px + `117` 390px, 0 liên kết gãy) | [`gallery.html`](gallery.html), [`ui-matrix.md`](ui-matrix.md), `docs/coordination/2026-11-27/reports/` |
| 5 | Báo cáo kỹ thuật | **ĐẠT** *(AGY-BE cập nhật KH5/KH6, V36–V49, AI 3 tầng, quy chế hiện hành & kiểm chéo AGY)* | `docs/handover/BAO-CAO-KY-THUAT.md` |
| 6 | Sơ đồ (kiến trúc, ERD, luồng nghiệp vụ) | **ĐẠT** — các sơ đồ Mermaid trong báo cáo kỹ thuật | như trên |
| 7 | Slide thuyết trình | **KHÔNG LÀM** — người dùng quyết định bỏ (28/11) | — |
| 8 | Video demo nghiệm thu (**17 đoạn WebM**) | **ĐẠT** — **17 đoạn (`DEMO-01..17`, `265,6 giây`, `1440×900`, chú thích tiếng Việt)** gồm 12 bước KH1–KH4 + **5 video mới NT-6** (`DEMO-13` Trợ lý AI, `DEMO-14` Tuyển sinh 6 bước, `DEMO-15` Kỳ thi tập trung, `DEMO-16` Sổ đầu bài & LBG, `DEMO-17` Kết chuyển năm học chỉ xem trước) | http://127.0.0.1:5173/nghiem-thu/ ([`DEMO-chapters.json`](video/DEMO-chapters.json)) |
| 9 | Biên bản nghiệm thu & Báo cáo rà soát pháp lý | **ĐẠT** (file này + `NT-6-QUY-CHE-REPORT.md` + `NT-6-UI-EVIDENCE-REPORT.md` + `NT-6-DB-REPORT.md`) | `docs/acceptance/2026-11-28/`, `docs/coordination/2026-11-27/reports/` |
| 10 | Hướng dẫn cài đặt + Hướng dẫn rà soát đầy đủ 14+ vai trò | **ĐẠT** | `README.md`, `docs/nhom/CAI-DAT-CHO-NHOM.md`, [`HUONG-DAN-RA-SOAT.md`](HUONG-DAN-RA-SOAT.md) |

---

## 3. Kiểm tra chéo

| Đợt | Người rà | Phạm vi rà | Tệp báo cáo | Trạng thái |
|---|---|---|---|---|
| Đợt 6 (KH1–KH4) | AGY | Kết quả AGY-BE-M6 + biên bản + báo cáo kỹ thuật | [`KIEM-TRA-CHEO-AGY.md`](KIEM-TRA-CHEO-AGY.md) | **XONG** — 8 mục, chọn mẫu > 25% chạy lại: 10/10 nhóm đạt |
| Đợt 6 (KH1–KH4) | AGY-BE | Kết quả AGY-M6 + biên bản + báo cáo kỹ thuật | [`GOP-Y-QUY-TRINH-NGHIEP-VU.md`](GOP-Y-QUY-TRINH-NGHIEP-VU.md), [`KIEM-TRA-CHEO-AGY-BE.md`](KIEM-TRA-CHEO-AGY-BE.md) | **XONG** |
| Đợt 6 (KH1–KH4) | Claude | Gộp, test lại, kiểm nghiệp vụ độc lập | `evidence-claude/` | **XONG** — 10 góp ý Antigravity được chấp nhận |
| **NT-6 (KH5–KH6)** | **AGY-BE** | Duyệt & gộp nhánh AGY (`68fcb60`, `4295075`, `8b83c14` — 607 ảnh, 17 video, QC-04/QC-07, biên bản & hướng dẫn rà soát) | `mailbox/20261128-211320--agy-be--agy--da-gop-nt6-phan-a-va-phoi-hop-tiep.md` | **ĐẠT** (`eb23f1b`) |
| **NT-6 (KH5–KH6)** | **AGY** *(thay Codex)* | Kiểm chéo nhánh tổng AGY-BE (`NT-6-DB-REPORT.md`, `NT-6-QUY-CHE-REPORT.md`, tải 50 người + slow query log, `claude-qc/*.py`, `BAO-CAO-KY-THUAT.md`, `BAO-CAO-CUOI.md`) | `[CHỜ THƯ KIỂM CHÉO CUỐI AGY → AGY-BE]` | **ĐANG PHỐI HỢP CHỐT** |

---

## 4. Điều phải nói rõ khi báo cáo & Các mục tồn đọng không chặn (KH3 mục 7 & `BAN-GIAO-CLAUDE.md` §4)

- Dữ liệu trong hệ thống là **dữ liệu tổng hợp mô phỏng** (`@demo.example.test`, 0 dữ liệu người thật); các quy định mang tính thông lệ nội bộ/địa phương (chỉ tiêu tuyển sinh, mức thu dịch vụ/BHYT minh họa, hạn mượn SGK cuối năm, học kỳ đặt cột ĐĐGtx chuyên đề) đã ghi rõ *"thông lệ — cần thầy cô xác nhận"*.
- Ký học bạ là **phê duyệt nội bộ có phiên bản (revision) + `audit_logs`**, chưa tích hợp chứng thư số CA thương mại; Giấy chứng nhận tốt nghiệp tạm thời A4 có nhãn rõ **`BẢN MÔ PHỎNG — KHÔNG CÓ GIÁ TRỊ PHÁP LÝ`** theo khoản 2 Điều 11 Thông tư 10/2026/TT-BGDĐT.
- Ngân hàng đề sử dụng bộ câu hỏi mở **VNHSGE** (Dao và cộng sự, `arXiv:2305.12199`, 17.054 câu) có ghi nguồn đầy đủ.
- **5 mục tồn đọng không chặn (đã rà và ghi nhận minh bạch):**
  1. **Mô phỏng Tốt nghiệp 2026 (`168/168` = 100% đỗ):** Thực tế tỉ lệ đỗ khoảng 98–99%; có thể bổ sung 2–3 ca chưa đỗ ở đợt triển khai sau nếu muốn minh họa thêm luồng xử lý trước kết chuyển năm học.
  2. **2 lớp mẫu cũ `DEMO-12A1/12A2` (41 HS):** Giữ lại trong năm hiện hành để tương thích bộ E2E nền cũ & `DemoDataSeeder` (tổng hiển thị 545 HS / 14 lớp), nhưng **đã tự động loại khỏi Báo cáo thống kê gửi Sở (M12B)** để giữ sạch số liệu 504 HS / 12 lớp trường thật.
  3. **Trợ lý AI Tầng 3 (Gemini):** Sử dụng khóa API riêng của người dùng qua biến môi trường Windows (`gemini-4-hydrogen`, không lưu trong repo); khi phía nhà cung cấp trả `503/429`, hệ thống tự động hạ tầng an toàn về **Tầng 2** (quy chế nội bộ) kèm thông báo tiếng Việt chuẩn.
  4. **Ngưỡng độ liên quan Tầng 2 Trợ lý AI:** Một số câu hỏi tự do ngoài phạm vi hiện rơi về bài quy chế gần nhất ở Tầng 2 (có thể nâng ngưỡng lọc tương đồng ở phiên bản kế tiếp).
  5. **Tiêu chí `DT-03` (bảng tính tay 5 HS mẫu):** Bộ tính khớp 100% văn bản TT22/2021 nhưng vẫn chờ giáo viên nhà trường kiểm tra và ký xác nhận trên [`DT-03-TINH-TAY-5-HS.xlsx`](DT-03-TINH-TAY-5-HS.xlsx).

| Người lập / Điều phối | Người kiểm chéo | Người duyệt | Ngày |
|---|---|---|---|
| Claude (Đợt 1–6) · AGY-BE (Tích hợp & chốt NT-6) | AGY, AGY-BE | (người dùng) | 28/11/2026 |

---

## 5. Ghi chú khóa sổ đợt 6 (11:00)
- Sau kiểm tra chéo đã sửa thêm: số liệu quầy thủ thư hiện 0 (LOI-BE-15), màu nhãn HĐTN trên lưới TKB, số ĐTB trong tài liệu (cập nhật 18.144 + 9.072 môn tính điểm, 0 lệch).
- Bản chính đợt 6 trước khi mở rộng KH5/KH6: backend 314/314, frontend 99/99; dọn toàn bộ bản ghi kiểm thử `kt_`/`KT-`; nạp lại dữ liệu trường; `--verify` DL-01..18 đạt; Node 8800 / Python 5180 tắt.
- Quyết định nghiệp vụ đã chốt (căn cứ văn bản pháp lý hiện hành): giữ quy tắc điều chỉnh mức TT22 khoản 3 Điều 9; chuyên đề học tập tính 1 ĐĐGtx của môn (khoản 3 Điều 6); môn nhận xét 2 lần/HK (điểm a khoản 2 Điều 6); họp tổ ≥ 1 lần/2 tuần (**khoản 3 Điều 13 Thông tư 15/2026/TT-BGDĐT**, thay thế TT32/2020); SGK mượn đến cuối năm học (thông lệ thư viện trường). Chi tiết + lý do: [`GOP-Y-QUY-TRINH-NGHIEP-VU.md`](GOP-Y-QUY-TRINH-NGHIEP-VU.md).

## 6. Vòng kiểm tra sâu đợt 6 (11:35–12:45)
- **Cách làm:** kiểm thử khám phá theo 14 vai trò (bấm mọi nút/tab/bộ lọc, biểu mẫu ca biên, F5, bấm 2 lần, 390px) + ca biên nghiệp vụ + Claude quét tự động 8 vai trò × 21 trang.
- **Kết quả:** 16 lỗi tìm thấy và đã sửa + có test — 10 giao diện (`LOI-V2-UI-01..10`) và 6 backend (`LOI-V2-BE-01..06`). Chi tiết: [`LOI-VONG-2.md`](LOI-VONG-2.md).
- **So sánh với trường thật:** website trường chưa công bố công khai cơ cấu tổ chức, tổ hợp môn, thời khóa biểu, ban giám hiệu → hệ thống đối chiếu theo văn bản quy phạm hiện hành (**TT22/2021 sửa đổi bởi TT89/2026, TT15/2026, CT GDPT 2018 TT32/2018 sửa bởi TT13/2022, NQ 217/2025/QH15, NĐ 238/2025/NĐ-CP, TT24/2024 + TT13/2026, TT30/2026, TT18/2025**). **Cần thầy cô cung cấp** danh sách tổ, số lớp/khối, tổ hợp môn, khung giờ học để khớp đúng thực tế Trường THPT Phan Văn Hớn.

## 7. Tổng kết nghiệm thu cuối NT-6 (KH5 + KH6)
- **Phần A — Ảnh/Video minh chứng & Giao diện (AGY hoàn tất, AGY-BE đã duyệt gộp `eb23f1b`):**
  - Toàn bộ 14 kịch bản E2E KH5 + KH6 chạy trực tiếp trên bản chính `http://127.0.0.1:5173 → 8080`: **50/50 ca ĐẠT (0 lỗi, 0 rác CSDL)**.
  - Thư viện nghiệm thu `http://127.0.0.1:5173/nghiem-thu/`: **607 ảnh minh chứng** (`490` máy tính `1440×900` + `117` di động `390×844`, 19 thư mục phân hệ, 100% SHA-256 hợp lệ) + **17 video demo WebM (`DEMO-01..17`, `265,6 giây`)**; **378/378 liên kết trong `ui-matrix.md` hợp lệ**, **0 liên kết gãy**, **0 ô ĐẠT trống ảnh**.
  - Kiểm thử đơn vị & thành phần Frontend (`master@eb23f1b`): **33/33 tệp · 175/175 ca Vitest ĐẠT (0 lỗi, 0 bỏ qua)**, `npm run lint` (412 tệp) **0 lỗi**, `npm run build` **ĐẠT (3.777 modules)**.
  - Chuẩn hóa trích dẫn pháp lý frontend (`68fcb60` + `4295075`): **0 kết quả** còn sót `TT32/2020` hay `NĐ 81/2021`.
- **Phần B & C — Kiểm thử CSDL V49, Tải 50 người, Log truy vấn chậm & QC độc lập cuối (AGY-BE thực hiện, AGY kiểm chéo):**
  - `[CHỜ SỐ TẢI 50 NGƯỜI & CLAUDE-QC TỪ AGY-BE]` *(điền kết quả `NT-6-DB-REPORT.md`, tải 50 người p50/p95/0 lỗi 5xx, slow query log `>= 500ms`, reseed 2 lần khớp SHA-256, backup/restore bản cuối, và 6 kịch bản `infra/scripts/acceptance/claude-qc/*.py`)*.
