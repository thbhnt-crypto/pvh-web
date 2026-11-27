# Báo cáo Nghiệm thu Ticket AGY-B-T01 (Revision R3) — 11/11/2026

Báo cáo hoàn thiện đợt soát xét Revision R3 cho ticket **AGY-B-T01** của Agent Profile B, tuân thủ nghiêm ngặt chỉ đạo tại `C-REVIEW-03.md` và `AGY-B-T01-R3.md`.

---

## 1. Tuyên bố Tuân thủ & Nguyên tắc Nghiệm thu R3

1. **Khảo sát ngữ nghĩa Assertion thực tế**:
   - Không đánh giá sự tồn tại của kiểm thử chỉ dựa trên tên test method. Đã đọc nội dung assertion của từng method để phân loại đúng:
     - `FEAT-M05-04` (Quy trình sửa điểm): Test `AcademicAccessTest:globalAcademicManagerCanReadAndManage` chỉ kiểm tra phân quyền đọc/quản lý của Academic Manager; chưa có test cho quy trình đề xuất, phê duyệt và cập nhật điểm. Ghi nhận `PENDING:T15` và nêu rõ khoảng trống.
     - `FEAT-M05-10` (Thời khóa biểu tuần): Test `AcademicAccessTest:homeroomRequiresActualAssignmentAndMatchingScope` chỉ kiểm tra quyền truy cập của GVCN; chưa kiểm tra hiển thị lưới lịch tuần. Ghi nhận `PENDING:T16` và nêu rõ khoảng trống.
2. **Trung thực về Hiện vật và Kết quả đo lường**:
   - `FEAT-M12-06`: Fixture trong `test_research.py` chỉ phục vụ kiểm tra thuật toán chia tập (`Grouped Split`), mã nguồn ghi chú rõ *"Schema/splitting test fixtures only, never written into research data or included in benchmark results"*. Bộ 1.200 mẫu thực tế + 120 mẫu OOD được thẩm định chưa có trong repo -> Đưa về `PARTIAL` và `PENDING:T32`.
   - `FEAT-M13-03` & `FEAT-M13-04`: Test `test_percentile_includes_tail` chỉ kiểm tra thuật toán tính toán percentile; các đợt benchmark tải 50 người dùng đồng thời (p95 < 1s) và 5 AI requests (p95 < 15s) chưa từng được chạy trên hạ tầng thật -> Đưa về `PARTIAL` và `PENDING:T37`.
   - `FEAT-M13-05`: Đã có các script `infra/scripts/backup.ps1` và `restore-drill.ps1`; tài liệu thiết kế `BAO-CAO-KY-THUAT.md:55` không phải là log diễn tập khôi phục thảm họa thực tế dưới 15 phút -> Không tính là `HISTORICAL_BUILD`, đưa về `PARTIAL` và `PENDING:T38`.
   - `FEAT-M01-01` & `FEAT-M13-07`: Kịch bản native launcher và đóng gói sản phẩm hoàn chỉnh đang nằm trong phạm vi hoàn thiện của T08 và T39 -> Đưa về `PARTIAL` và `PENDING`.
   - `FEAT-M13-01` & `FEAT-M13-02`: Đổi sang `STATIC_ONLY` trỏ trực tiếp cấu hình tĩnh TypeScript (`tsconfig.json:1`) và Maven (`backend/pom.xml:1`).
   - `FEAT-M11-10`: Giữ nguyên trung thực `ABSENT` và `PENDING:T30`.
3. **Đồng bộ hóa 100% Số liệu**:
   - Toàn bộ bảng biểu, số lượng phân bố trạng thái và danh sách khoảng trống được tính toán động trực tiếp từ tệp `B-FEATURE-TRACE.csv` (R3), loại bỏ triệt để tình trạng lệch số liệu giữa báo cáo và tệp CSV.

---

## 2. Thống kê Toàn cục Ma trận R3

| Chỉ số | Giá trị | Tỷ lệ | Ghi chú kỹ thuật |
|:---|:---:|:---:|:---|
| **Tổng số tính năng (FEAT)** | **144** | 100% | Khớp chính xác `C-FEATURE-CATALOG.csv` |
| **Tổng số ca kiểm thử (TC)** | **144** | 100% | Khớp chính xác `C-TEST-CATALOG.csv` |
| **Trạng thái Hiện thực (implementation_state)** | | | |
| - `PRESENT` (Đã có mã nguồn hiện thực) | **131** | **91.0%** | 13 phân hệ nghiệp vụ, giao diện và backend |
| - `PARTIAL` (Hiện thực một phần / Chờ dữ liệu/đo tải) | **12** | **8.3%** | Gồm M01-01, M01-03, M01-04, M11-06, M12-06, M12-07, M12-08, M12-10, M13-03, M13-04, M13-05, M13-07 |
| - `ABSENT` (Chưa hiện thực) | **1** | **0.7%** | `FEAT-M11-10` (Trợ lý hỏi đáp thông tin cá nhân mẫu) |
| **Trạng thái Bằng chứng (evidence_state)** | | | |
| - `UNIT_MOCK` | **124** | **86.1%** | Unit/integration test có method thực tế trong test suite |
| - `PENDING` | **16** | **11.1%** | Chờ test nghiệp vụ chuyên sâu, benchmark hoặc dataset |
| - `HISTORICAL_LIVE` | **2** | **1.4%** | Đã chứng minh trực tiếp trên PostgreSQL native trong T02 R1 |
| - `STATIC_ONLY` | **2** | **1.4%** | Xác thực qua cấu hình hệ thống (tsconfig.json, pom.xml) |
| - `HISTORICAL_BUILD` | **0** | **0.0%** | Loại bỏ hoàn toàn việc dùng tài liệu thiết kế làm bằng chứng build |
| **Tổng số tính năng có khoảng trống (Gaps)** | **49** | **34.0%** | Ghi nhận chi tiết trong `B-GAPS.md` |

---

## 3. Bảng Kiểm kê Theo Phân hệ Nghiệp vụ (Module Checklist)

Bảng dưới đây thống kê trung thực phần chức năng đã có mã nguồn, phần có test tự động và phần còn khoảng trống nghiệp vụ / chờ bằng chứng đo lường thực tế:

| Phân hệ | Tổng số FEAT | PRESENT | PARTIAL | ABSENT | UNIT_MOCK | LIVE | STATIC | PENDING | Số Gaps | Tóm tắt tình trạng nghiệp vụ & kiểm thử |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---|
| **M01** | 7 | 4 | 3 | 0 | 4 | 2 | 0 | 1 | 3 | Hạ tầng monorepo & Spring Boot; chờ native launcher (T08), JDBC session (T03), MinIO S3 (T07). |
| **M02** | 14 | 14 | 0 | 0 | 14 | 0 | 0 | 0 | 0 | Xác thực, phân quyền RBAC & mã PIN; đã có test unit/integration và kiểm chứng live PG17. |
| **M03** | 9 | 9 | 0 | 0 | 9 | 0 | 0 | 0 | 6 | Cổng thông tin công cộng, Tin tức, Sự kiện & Phản hồi; đã có test API và smoke test giao diện. |
| **M04** | 8 | 8 | 0 | 0 | 8 | 0 | 0 | 0 | 4 | Tổ chức nhân sự, Hồ sơ CB-GV-NV & Phân công chuyên môn; đã có test phân quyền và toàn vẹn dữ liệu. |
| **M05** | 11 | 11 | 0 | 0 | 6 | 0 | 0 | 5 | 6 | Quản lý Học vụ, Sổ điểm & Thời khóa biểu; phân quyền đã test, chờ test quy trình sửa điểm & lưới TKB. |
| **M06** | 16 | 16 | 0 | 0 | 16 | 0 | 0 | 0 | 6 | Tuyển sinh trực tuyến lớp 10 & Khảo sát ý kiến; đã có test xác thực CCCD, mã hồ sơ và chống fake-success. |
| **M07** | 9 | 9 | 0 | 0 | 9 | 0 | 0 | 0 | 2 | Dịch vụ công, Thư viện số & Tiếp công dân; đã có test quy trình mượn trả và bảo mật mã tra cứu hồ sơ. |
| **M08** | 13 | 13 | 0 | 0 | 13 | 0 | 0 | 0 | 3 | Quản lý Học tập & Khảo thí; đã có test giao/chấm bài tập và ngân hàng đề thi; chờ test mini-game & bình luận. |
| **M09** | 17 | 17 | 0 | 0 | 17 | 0 | 0 | 0 | 4 | Công tác Học sinh, Đoàn Đội & Thi đua; đã có test kỷ luật/khiếu nại; chờ test xếp hạng và bục vinh danh. |
| **M10** | 12 | 12 | 0 | 0 | 12 | 0 | 0 | 0 | 5 | Báo cáo, Thống kê & Kiểm toán; đã có test audit trail; chờ test thống kê giờ dạy, phổ điểm & APM (T04). |
| **M11** | 11 | 9 | 1 | 1 | 9 | 0 | 0 | 2 | 2 | Trợ lý AI & RAG; đã có test bound trích dẫn nguồn; M11-10 là ABSENT (T30), M11-06 chờ benchmark 240 Q&A (T31). |
| **M12** | 10 | 6 | 4 | 0 | 6 | 0 | 0 | 4 | 4 | Nghiên cứu thích ứng AI; pipeline mô hình có test thuật toán; chờ dataset chuẩn (T32), huấn luyện (T33), đối chứng (T35). |
| **M13** | 7 | 3 | 4 | 0 | 1 | 0 | 2 | 4 | 4 | Hiệu năng & Vận hành; TS strict và Spring Boot là STATIC_ONLY; chờ đo tải 50 VU/5 AI (T37), restore drill (T38). |

---

## 4. Bàn giao & Tự kiểm tra (Self-Test Validation)

- **Công cụ kiểm tra**: Đã nâng cấp `B-VALIDATE.py` lên Revision R3 với 5 kịch bản tự kiểm tra có chèn lỗi giả lập (`--self-test`):
  1. Base validation: 0 errors trên dữ liệu thực tế.
  2. Injection `FEAT-M11-10 = PRESENT`: Bắt chính xác lỗi `PREMATURE_PROMOTION`.
  3. Injection `FEAT-M12-06 gap = NONE`: Bắt chính xác lỗi `MISSING_GAP`.
  4. Injection `FEAT-M13-05 = HISTORICAL_BUILD`: Bắt chính xác lỗi `INVALID_EVIDENCE_TYPE`.
  5. Injection Asymmetric Mapping: Bắt chính xác lỗi `ASYMMETRIC_MAPPING`.
- **Tuyên bố giới hạn kỹ thuật**: Validator đảm bảo tính toàn vẹn cú pháp, tồn tại của tệp, anchor, số dòng trong phạm vi tệp và ràng buộc nghiệp vụ hẹp. Validator không thay thế cho việc chạy thực thi runtime của các test method.
- **Bảo lưu dữ liệu lịch sử**: Toàn bộ kết quả và báo cáo của R0, R1 và R2 được bảo tồn nguyên vẹn (`B-*-R0.*`, `B-*-R1.*`, `B-*-R2.*`).

---

## 5. Danh mục Sản phẩm Bàn giao R3

1. `B-FEATURE-TRACE.csv` (144 dòng x 16 cột)
2. `B-TC-COVERAGE.csv` (144 dòng x 7 cột)
3. `B-GAPS.md` (Chi tiết toàn bộ 49 khoảng trống)
4. `B-VALIDATE.py` (Script kiểm tra tự động R3 kèm 5 self-tests)
5. `B-VALIDATE-R3.log` (Nhật ký chạy self-test và kiểm tra thành công)
6. `B-T01-R3-REPORT.md` (Báo cáo tổng kết đợt soát xét R3)
7. `B-T01-R3-FILES.json` (Bảng băm SHA256 xác thực toàn bộ tài liệu bàn giao)

---

### Ponytail Statement
- **Đã bỏ qua / Không thực hiện**: Không can thiệp hay sửa đổi bất kỳ tệp mã nguồn nào của ứng dụng (`frontend/`, `backend/`, `ai-service/`, infra); không tự ý chạy benchmark tải 50 VU hoặc diễn tập khôi phục thảm họa (để dành nguyên vẹn cho các ticket chuyên trách T37, T38).
- **Rủi ro người dùng cần lưu ý**: Mặc dù 131 tính năng đã có mã nguồn hiện thực và 124 tính năng có unit/integration test, 16 tính năng còn thiếu bằng chứng đo tải thực tế, dataset chuẩn hoặc quy trình phê duyệt chi tiết; cần thực hiện các ticket tương ứng (T08, T15, T16, T30, T31, T32, T33, T34, T35, T37, T38, T39) để hoàn thiện trước khi nghiệm thu vận hành chính thức.
