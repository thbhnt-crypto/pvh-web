# Biên bản nghiệm thu (Claude lập, 28/11/2026)

> **Trạng thái: KHÓA SỔ 11:00, CẬP NHẬT 12:45 sau vòng kiểm tra sâu (vòng 2).** Dữ liệu bản chính nạp lại sạch, DL-01..18 đạt.

Đối chiếu: [KH3 — Nghiệm thu](../../implementation/KE-HOACH-3-NGHIEM-THU.md) mục 2, 3, 6 · [Tiến độ](../../coordination/2026-11-27/TIEN-DO-NGHIEM-THU.md) · [Hướng dẫn rà soát](HUONG-DAN-RA-SOAT.md) · [Báo cáo kỹ thuật](../../handover/BAO-CAO-KY-THUAT.md).

Quy ước kết quả: **ĐẠT** = có bằng chứng số liệu/test/log · **ĐẠT — chờ ảnh đợt 6** = chức năng đã kiểm bằng test/e2e/API, còn ảnh minh chứng theo KH4 mục 9 · **CHỜ ĐỢT 6** = phụ thuộc kết quả AGY-BE-M6/AGY-M6 · **CẦN THẦY CÔ** = hệ thống không tự quyết.

Tổng hiện tại (61 tiêu chí): ĐẠT: 60 · CẦN THẦY CÔ: 1

## 1. Tiêu chí chức năng và dữ liệu

| Mã | Tiêu chí (KH3) | Kết quả | Bằng chứng |
|---|---|---|---|
| TH-01 | `http://127.0.0.1:5173/` và `/thu-vien-so/` hiện đúng giao diện của bạn; một lệnh `native-demo.ps1 -Action Start` khởi động đủ mọi phần | **ĐẠT** | Bản chính 5173 hiện trang chính của bạn + `/thu-vien-so/`; một lệnh `native-demo.ps1 -Action Start`; ảnh `evidence/AGY-M5/CT/` |
| TH-02 | Đã lưu bản chuẩn trong `docs/baseline/`: danh sách chức năng, JSON mọi API, ảnh mọi trang (máy tính + điện thoại) | **ĐẠT** | `docs/baseline/2026-11-27/` (53 API + 44 ảnh) |
| TH-03 | Mỗi API đã chuyển sang Java trả JSON khớp bản chuẩn (trừ trường thời gian); có báo cáo so sánh từng API | **ĐẠT** | Trang chính 35/35 (CODEX-M1/M2), thư viện 38/38 (`docs/coordination/2026-11-27/evidence/AGY-BE-M4/library-parity.md`) |
| TH-04 | Ảnh chụp lại các trang sau khi chuyển không lệch so với ảnh chuẩn (hoặc liệt kê chỗ lệch có chủ đích) | **ĐẠT** | So ảnh 13 trang × 2 cỡ với bản chuẩn: 13/13 đạt (khác biệt đều có chủ đích) — `TH-04-SO-ANH-THU-VIEN.md`, `th-04-screens/` |
| TH-05 | Tin tự động: 10 chuyên mục đều có tin lấy mới trong 10 phút gần nhất; tắt mạng thì vẫn hiện tin cũ kèm dấu bản lưu; bật lại thì tự lấy mới | **ĐẠT** | Tin 14 nguồn đồng bộ trong Java (CODEX-M2); trang chủ gọi `/api/home` 200 trên bản chính; còn ảnh mốc thời gian đợt 6 · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TH-06 | Một tài khoản trường dùng cho cả thư viện; HS mượn sách số, đọc, tải lại trang vẫn giữ tiến độ, trả sách | **ĐẠT** | Mượn sách số + tiến độ đọc bằng tài khoản trường (e2e `pvh-m4.spec.ts` trên 8080, AGY-M4); `/library/library/login` cũ trả 410 · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TH-07 | Thủ thư quản trị thư viện bằng vai trò `thu_thu`; không còn tài khoản quản trị riêng của thư viện | **ĐẠT** | Thủ thư `thu_thu` quản trị `/portal/thu-vien` (e2e NV-05); không còn admin riêng của thư viện cũ · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TH-08 | Hỏi đáp ở trang Liên hệ: gửi được khi đúng mã chống spam, bị chặn khi sai hoặc gửi quá nhiều; văn phòng xem và trả lời được | **ĐẠT** | Hỏi đáp Liên hệ trên Java (V24), test `PortalQuestionsIntegrationTest` 4/4 · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TH-09 | Thư viện đã chạy bằng React: đủ các trang (trang chủ, danh mục, chi tiết, đọc sách, SGK, học liệu, hướng dẫn, tài khoản, quản trị); dùng … | **ĐẠT** | Thư viện React tại `/thu-vien-so/*` (CLAUDE-M5), Claude mở trình duyệt: mọi lời gọi `/api/v1/library/*` 200, bìa sách qua Java · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TH-12 | Trang chính HTML hiện đúng trạng thái đăng nhập ("Xin chào…"); menu trang chính và thư viện giống nhau; test Playwright đi xuyên suốt tra… | **ĐẠT** | Trang chính hiện "Xin chào…" (AGY-M2, e2e `pvh-journey`) |
| TH-10 | Gói source không chứa `library.sqlite`, `library-admin-access.txt`, cache, `.env` | **ĐẠT** | `check_source_package.py` trên `git archive HEAD`: 2.254 tệp, 0 nghi vấn — `docs/coordination/2026-11-27/evidence/AGY-BE-M6/th-10-source-package.json` |
| TH-11 | Khi đã chuyển xong: tắt Node và Python mà trang chính + thư viện vẫn chạy đủ (đọc EPUB, trang SGK, PDF OpenStax); hệ thống không lưu file… | **ĐẠT** | Cổng 8800/5180 tắt; trang chính + thư viện + EPUB/SGK/PDF qua Java; 0 file nội dung sách — `evidence-claude/`, AGY-M6 Phần B (kiểm socket) |
| PQ-01 | Mỗi vai trò đăng nhập chỉ thấy menu và tab của mình (đối chiếu ma trận ở Kế hoạch 1, mục 2.3) | **ĐẠT** | e2e 14 vai trò × menu ở 1440/390 (`pvh-full.spec.ts`, AGY-M5: 21/21) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| PQ-02 | HS gọi thẳng API hồ sơ/điểm của HS khác → 403; dò 500 mã → chỉ đọc được của mình | **ĐẠT** | Dò 8 lượt × 500 ID = 4.000 request: 0 lộ dữ liệu · API: `docs/coordination/2026-11-27/evidence/AGY-BE-M6/api-matrix.md` (260 đạt, 0 lỗi) |
| PQ-03 | PH chỉ thấy con đã xác minh; GV chỉ thấy lớp/môn được phân công; tổ trưởng chỉ duyệt trong tổ | **ĐẠT** | Tổ trưởng Toán mở tổ Văn 403; PH chỉ con VERIFIED; GV theo phân công (test tích hợp + Claude gọi API) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| PQ-04 | Admin kỹ thuật không đọc được điểm/hồ sơ học tập | **ĐẠT** | Admin kỹ thuật bị chặn hồ sơ/điểm/thống kê ngân hàng đề (test `ProfileIntegrationTest`, `ExamBankIntegrationTest`) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| PQ-05 | Thông báo 403 đúng ngữ cảnh; đường dẫn không tồn tại trả 404 | **ĐẠT** | Trang 403/404 thống nhất `UnifiedErrorState` (AGY-M5 Phần D); đường dẫn không có → 404 React · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| PQ-06 | Xem dữ liệu nhạy cảm (CCCD, chính sách) có ghi `audit_logs` | **ĐẠT** | 10/10 hành động nhạy cảm có `audit_logs` · API: `docs/coordination/2026-11-27/evidence/AGY-BE-M6/api-matrix.md` (260 đạt, 0 lỗi) |
| HS-01 | Hồ sơ HS hiển thị đủ các nhóm: lý lịch, gia đình, quá trình học, điểm, chuyên cần, khen thưởng/kỷ luật, thư viện | **ĐẠT** | Hồ sơ HS đủ nhóm lý lịch/gia đình/quá trình học/điểm/khen thưởng-kỷ luật/thư viện (AGY-M2, AGY-M4) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| HS-02 | Hồ sơ BGH/GV đủ: lý lịch, trình độ, hạng chức danh, chức vụ, quá trình công tác, phân công, TKB cá nhân | **ĐẠT** | Hồ sơ cán bộ đủ nhóm (CODEX-M2, AGY-M2) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| HS-03 | Chuyển lớp một HS → lịch sử ghi lại, điểm cũ giữ nguyên | **ĐẠT** | CRUD HSO + lịch sử lớp; điểm cũ giữ khi chuyển lớp · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) · API: `docs/coordination/2026-11-27/evidence/AGY-BE-M6/api-matrix.md` (260 đạt, 0 lỗi) |
| DT-01 | Sổ điểm có cột TX theo đúng số tiết (2/3/4 cột), GK và CK có cột thi bù | **ĐẠT** | Claude SQL: số cột TX đúng 2/3/4 (môn điểm) và 2 (môn nhận xét, Điều 6.2.a); 1 GK + 1 CK, ô thi bù; cột CĐ đúng tổ hợp |
| DT-02 | Vắng có phép + thi bù → dùng điểm thi bù; vắng không phép không thi bù → 0 | **ĐẠT** | Claude SQL: thi bù chỉ khi L1 vắng; vắng không phép không bù = 0; tính lại 30.240 ĐTBmhk khớp 100% |
| DT-03 | Tính tay 5 HS mẫu (Excel) khớp hệ thống: ĐTB môn HK, ĐTB cả năm, xếp loại học tập, danh hiệu | **CẦN THẦY CÔ** | Bộ tính khớp tính tay (`docs/coordination/2026-11-27/evidence/AGY-BE-M3/tinh-tay-va-nang-cap-v28.md`); quy tắc Điều 9.3 (điều chỉnh 1 môn) giữ đúng nguyên văn; **cần thầy cô duyệt bảng 5 HS + ngưỡng** |
| DT-04 | Môn đánh giá bằng nhận xét chỉ có Đạt/Chưa đạt, không có điểm số | **ĐẠT** | Môn nhận xét chỉ Đạt/Chưa đạt (test + e2e GDTC 0 ô số) |
| DT-05 | GVCN chốt rèn luyện; khóa sổ xong GV không sửa được điểm nếu không qua yêu cầu sửa điểm | **ĐẠT** | GVCN chốt rèn luyện; khóa sổ → yêu cầu sửa + minh chứng → duyệt (e2e `pvh-m3.spec.ts` trên 8080) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| DT-06 | Học bạ HS lớp 12 hiển thị đủ 3 năm, HT ký duyệt, xuất PDF đúng mẫu | **ĐẠT** | Học bạ 3 năm, 2 năm cũ SIGNED, sửa sau ký → NEEDS_RESIGN → ký lại, bản in A4 (e2e + Claude gọi API) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TKB-01 | Bấm "Xếp tự động" ra TKB cho 12 lớp trong vòng 1 phút | **ĐẠT** | Xếp 12 lớp 0,53 giây (`docs/coordination/2026-11-27/evidence/AGY-BE-M3/perf-and-live-tkb.json`) |
| TKB-02 | 0 vi phạm ràng buộc cứng: không GV nào dạy 2 lớp cùng tiết, không lớp nào trùng tiết (kiểm bằng truy vấn ở mục 3) | **ĐẠT** | Claude SQL: 2 bản công bố 0 trùng GV / lớp / phòng |
| TKB-03 | Mỗi lớp-môn đủ số tiết/tuần theo CT 2018 | **ĐẠT** | Claude SQL: đủ số tiết từng lớp-môn (HĐTN = chào cờ + sinh hoạt + 1 tiết) |
| TKB-04 | Có bảng vi phạm ràng buộc mềm; chỉnh tay một tiết rồi xếp lại không bị đè | **ĐẠT** | Vi phạm mềm (thêm `TEACHER_MAX_PER_DAY`: tối đa 6 tiết/ngày/GV trên bản công bố), kéo thả + khóa tiết · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TKB-05 | HS/PH thấy TKB lớp mình; GV thấy TKB cá nhân | **ĐẠT** | HS 0337 "TKB của tôi" 29 tiết (Claude gọi API); PH/GV (e2e) |
| TCM-01 | 8 tổ có tổ trưởng, tổ phó, thành viên | **ĐẠT** | Claude SQL: 8 tổ, mỗi tổ 1 tổ trưởng + 1 tổ phó, 0 GV thuộc 2 tổ |
| TCM-02 | Kế hoạch đi đủ luồng: nháp → tổ trưởng duyệt → PHT duyệt; bị từ chối thì quay về nháp kèm ghi chú | **ĐẠT** | Nháp → tổ trưởng → PHT; từ chối có lý do → gửi lại (e2e NV-06 `pvh-m4.spec.ts`) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TCM-03 | Tạo lịch họp, ghi biên bản, điểm danh người dự | **ĐẠT** | Sau sửa (TT32/2020 Điều 14.3): 6 buổi DONE/tổ có biên bản + điểm danh, 0 điểm danh ở buổi chưa họp (Claude SQL trên bản chính) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TCM-04 | Báo cáo chuyên môn tổng hợp đúng số kế hoạch, số buổi họp, số đề đã chia sẻ | **ĐẠT** | Báo cáo tổ (Claude gọi `/departments/TO_TOAN/report` 200; có số đề đã chia sẻ) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TV-01 | Tra cứu sách thấy số bản còn; đăng ký mượn → thủ thư duyệt → giao sách ghi ngày mượn và hạn trả | **ĐẠT** | Tra cứu + số bản còn; đăng ký → duyệt → giao (e2e NV-05) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TV-02 | Trả sách cập nhật trạng thái bản sách; trả quá hạn ghi đúng số ngày trễ | **ĐẠT** | Claude SQL: `late_days` đúng 311/311 lượt đã trả; trạng thái bản sách khớp lượt chưa trả (102 = 102) |
| TV-03 | Vượt số sách tối đa hoặc thẻ bị khóa/hết hạn → không cho mượn | **ĐẠT** | Chặn thẻ khóa/hết hạn/vượt hạn mức (test `PhysicalLibraryIntegrationTest` + e2e) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TV-04 | Cấp, gia hạn, khóa, cấp lại thẻ; thẻ cũ bị vô hiệu khi cấp lại | **ĐẠT** | Cấp/gia hạn/khóa/cấp lại, thẻ cũ REPLACED (test + ràng buộc DB 1 thẻ/người) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TV-05 | Tra cứu thẻ theo mã, họ tên, lớp; xem lịch sử mượn của một HS | **ĐẠT** | Tra cứu thẻ theo mã/tên/lớp, lịch sử 1 HS (giao diện thủ thư AGY-M4) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| TV-06 | Danh mục sách đồng bộ được từ API thư viện của bạn | **ĐẠT** | Danh mục nhập từ dữ liệu thư viện của bạn: 190 / 219 / 8 (log khởi động `DigitalLibraryCatalogImporter`) |
| NHD-01 | Đã nhập dữ liệu VNHSGE: số câu từng môn khớp file nguồn; có ghi nguồn | **ĐẠT** | VNHSGE 17.054 câu, 9 môn khớp nguồn; ghi nguồn arXiv:2305.12199 (Claude SQL) |
| NHD-02 | GV tạo đề từ ngân hàng câu hỏi và tải lên file đề; phân loại môn/khối/HK/loại đề | **ĐẠT** | Tạo đề từ ngân hàng / ma trận / tải file đề; phân loại (e2e NV-06 AGY-M5) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| NHD-03 | Chia sẻ trong tổ, tổ trưởng duyệt | **ĐẠT** | Chia sẻ tổ → tổ trưởng đúng tổ duyệt, tổ khác 403 (test + e2e) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| NHD-04 | HS làm bài có giờ; trắc nghiệm tự chấm đúng; GV chấm tự luận | **ĐẠT** | Claude SQL: 24.864 câu MCQ chấm đúng, tổng điểm 1.512/1.512 lượt; tự luận GV chấm (e2e) |
| NHD-05 | Thống kê phổ điểm, tỉ lệ đúng từng câu khớp dữ liệu | **ĐẠT** | Phổ điểm, tỉ lệ đúng từng câu (test `ExamBankIntegrationTest`; e2e) · ảnh/e2e: `gallery.html`, `ui-matrix.md` (AGY-M6: Edge 34/34, Chrome 13/13) |
| NHD-06 | Điểm ôn tập không xuất hiện trong sổ điểm chính thức | **ĐẠT** | Claude SQL: 0 bài ôn tập trong `assessments`; e2e kiểm snapshot sổ điểm không đổi |
| DL-01 | Số HS đang học, số lớp, sĩ số từng lớp — kỳ vọng: ~504 HS, 12 lớp, 38–45 HS/lớp | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |
| DL-02 | HS thiếu trường bắt buộc (họ tên, ngày sinh, mã HS, mã định danh, địa chỉ, cha/mẹ) — kỳ vọng: 0 | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |
| DL-03 | Ngày sinh khớp khối (lớp 10 sinh năm 2011, lớp 11 năm 2010, lớp 12 năm 2009) — kỳ vọng: 100% (trừ vài trường hợp lưu ban có chủ đích) | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |
| DL-04 | Mã HS, mã định danh, CCCD, email trùng nhau — kỳ vọng: 0 | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |
| DL-05 | Cán bộ: đủ HT, 2 PHT, 8 tổ trưởng, 8 tổ phó; mỗi GV thuộc một tổ — kỳ vọng: Đúng | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |
| DL-06 | Lớp-môn chưa có GV phân công — kỳ vọng: 0 | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |
| DL-07 | Số cột TX của mỗi HS-môn-HK đúng quy định — kỳ vọng: 100% | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |
| DL-08 | Kết quả lưu trong bảng `*_results` khớp tính lại từ `scores` — kỳ vọng: 100% khớp | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |
| DL-09 | TKB trùng GV / trùng lớp (truy vấn GROUP BY) — kỳ vọng: 0 | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |
| DL-10 | Bản sách có hơn 1 lượt mượn chưa trả; người có hơn 1 thẻ đang hoạt động — kỳ vọng: 0 | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |
| DL-11 | Lượt mượn quá hạn có `late_days` đúng — kỳ vọng: 100% | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |
| DL-12 | Dữ liệu demo không chứa dữ liệu người thật (email ngoài `@demo.example.test`, CCCD ngoài dãy giả lập) — kỳ vọng: 0 | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |
| DL-13 | Chạy seed hai lần trên 2 máy → số dòng và tổng kiểm (checksum) từng bảng giống nhau — kỳ vọng: Giống nhau | **ĐẠT** | `--verify` trên bản chính sau nạp lại 10:30: DL-01..18 true; seed 2 lần cùng SHA-256 51 bảng (`docs/coordination/2026-11-27/evidence/AGY-BE-M6/data-checks.json`) |

## 2. Sản phẩm bàn giao (KH3 mục 1)

| # | Sản phẩm | Trạng thái | Nơi lưu |
|---|---|---|---|
| 1 | Website chạy được, một lệnh khởi động | ĐẠT — máy mới: `setup-new-machine.ps1` tự initdb + tải VNHSGE + seed (NF-05 đạt 3 kịch bản) | `infra/scripts/native-demo.ps1` |
| 2 | Database trường thật V1–V35 + seed một lệnh | ĐẠT | `backend/src/main/resources/db/migration/`, `infra/scripts/seed-demo-school/` |
| 3 | Mã nguồn (frontend, backend, seed, TKB, nhập VNHSGE) | ĐẠT | repo `master` |
| 4 | Bộ kiểm thử + kết quả | ĐẠT — backend 318/318, frontend 106/106, e2e Edge 34/34 + Chrome 13/13, API 260/0 lỗi, NF-01..06 đạt (50 người × 2 phút, 0 lỗi 5xx) | `evidence/`, báo cáo mốc |
| 5 | Báo cáo kỹ thuật | ĐẠT (đã sửa theo kiểm tra chéo AGY/AGY-BE) | `docs/handover/BAO-CAO-KY-THUAT.md` |
| 6 | Sơ đồ (kiến trúc, ERD, 4 luồng) | ĐẠT — 7 sơ đồ Mermaid trong báo cáo kỹ thuật | như trên |
| 7 | Slide thuyết trình | **KHÔNG LÀM** — người dùng quyết định bỏ (28/11) | — |
| 8 | Video demo theo kịch bản 12 bước | ĐẠT — 12 đoạn, 164 giây, 1440×900, chú thích tiếng Việt, **quay bằng dữ liệu trường thật `demo_school_*`** sau các bản sửa cuối (Claude xem khung hình kiểm tra) | http://127.0.0.1:5173/nghiem-thu/ (gallery + video, phục vụ qua web để xem được ở mọi trình duyệt) |
| 9 | Biên bản nghiệm thu | ĐẠT (file này) | `docs/acceptance/2026-11-28/` |
| 10 | Hướng dẫn cài đặt + tài khoản demo | ĐẠT | `README.md`, `docs/nhom/CAI-DAT-CHO-NHOM.md` mục 0, `HUONG-DAN-RA-SOAT.md` |

## 3. Kiểm tra chéo

| Người rà | Rà | File | Trạng thái |
|---|---|---|---|
| AGY | Kết quả AGY-BE-M6 + bản nháp này + báo cáo kỹ thuật | `KIEM-TRA-CHEO-AGY.md` | XONG — 8 mục, chọn mẫu > 25% chạy lại trên trình duyệt: 10/10 nhóm đạt |
| AGY-BE | Kết quả AGY-M6 + bản nháp này + báo cáo kỹ thuật | `GOP-Y-QUY-TRINH-NGHIEP-VU.md` (AGY-BE-GY-01..04), `KIEM-TRA-CHEO-AGY-BE.md` | XONG góp ý; tệp kiểm tra chéo bổ sung nếu có |
| Claude | Cả hai mốc (gộp, test lại, kiểm nghiệp vụ độc lập) | mục 1–2 + `evidence-claude/` | XONG — 10 góp ý của Antigravity đều chấp nhận (Claude rút lại 2 nhận định sai về TT22) |

## 4. Điều phải nói rõ khi báo cáo (KH3 mục 7)
- Dữ liệu **mô phỏng**; ngưỡng TT22 **chưa được thầy cô xác nhận**; kiểm Thông tư 89/2026.
- Ký học bạ là phê duyệt nội bộ có phiên bản + audit, chưa phải chữ ký số.
- Ngân hàng đề dùng VNHSGE (Dao và cộng sự, arXiv:2305.12199).
- Phần P3 (kỳ thi tập trung, y tế, khoản thu, cơ sở vật chất) và chất lượng AI: **chưa làm**.

| Người lập | Người kiểm chéo | Người duyệt | Ngày |
|---|---|---|---|
| Claude (điều phối) | AGY, AGY-BE | (người dùng) | 28/11/2026 |

## 5. Ghi chú khóa sổ (11:00)
- Sau kiểm tra chéo đã sửa thêm: số liệu quầy thủ thư hiện 0 (LOI-BE-15), màu nhãn HĐTN trên lưới TKB, số ĐTB trong tài liệu (cập nhật 18.144 + 9.072 môn tính điểm, 0 lệch).
- Bản chính trước khi bàn giao: gộp đủ các nhánh; backend 314/314, frontend 99/99; dọn toàn bộ bản ghi kiểm thử `kt_`/`KT-` do e2e để lại; nạp lại dữ liệu trường; `--verify` DL-01..18 đạt; Node 8800 / Python 5180 tắt.
- Quyết định nghiệp vụ Claude chốt theo ủy quyền của người dùng (căn cứ văn bản gốc): giữ quy tắc điều chỉnh mức TT22 Điều 9.3; chuyên đề học tập tính 1 ĐĐGtx của môn (Điều 6.3); môn nhận xét 2 lần/HK (Điều 6.2.a); họp tổ ≥ 1 lần/2 tuần (TT32/2020 Điều 14.3); SGK mượn đến cuối năm học (thông lệ thư viện trường). Chi tiết + lý do: `GOP-Y-QUY-TRINH-NGHIEP-VU.md`.

## 6. Vòng kiểm tra sâu (11:35–12:45, người dùng mở rộng đến 13:00)
- **Cách làm:** kiểm thử khám phá theo 14 vai trò (bấm mọi nút/tab/bộ lọc, biểu mẫu ca biên, F5, bấm 2 lần, 390px) + ca biên nghiệp vụ (ngưỡng TT22, 45/46 buổi nghỉ, chuyển lớp giữa kỳ, gia hạn khi quá hạn, 2 thủ thư cùng giao 1 bản sách, nộp bài đúng giây, 2 tab cùng làm bài) + Claude quét tự động 8 vai trò × 21 trang.
- **Kết quả:** 16 lỗi tìm thấy và đã sửa + có test — 10 giao diện (`LOI-V2-UI-01..10`: mã thô tiếng Anh lọt giao diện, chọn mặc định ngoài phạm vi gây 403, hết phiên giữa chừng, biểu mẫu ca biên, bấm 2 lần, cuộn ngang 390px, tạo đầu sách không sinh bản sách…) và 6 backend (`LOI-V2-BE-01..06`: handler lỗi ảnh khi client ngắt kết nối, thi bù L1+L2 đều vắng, đếm buổi nghỉ 01 buổi/ngày theo TT22 Điều 12.2.b, giữ điểm khi chuyển lớp, chặn mượn khi đang quá hạn + hạn thẻ theo ngày VN, chặn xóa phân công đang dùng, khóa dòng chống tranh chấp lượt thi). Chi tiết: `LOI-VONG-2.md`.
- **Sau gộp:** backend 318/318, frontend 106/106, build + lint 0 lỗi; nạp lại dữ liệu sạch không còn bản ghi kiểm thử; log backend 0 ERROR.
- **So sánh với trường thật:** website trường không công bố cơ cấu tổ chức, tổ hợp môn, thời khóa biểu, ban giám hiệu (trang trống; PDF kế hoạch quý IV bị chặn 403) → không có số liệu công khai để đối chiếu từng con số; hệ thống đối chiếu theo văn bản quy định (TT22, TT32/2020, CT 2018). **Cần thầy cô cung cấp** danh sách tổ, số lớp/khối, tổ hợp môn, khung giờ học để khớp đúng trường Phan Văn Hớn.
