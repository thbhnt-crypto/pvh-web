# Bảng tổng hợp kiểm thử tự động API, CRUD & Phân quyền 14 vai trò (AGY-BE-M6 — Phần A)

- **Máy chủ kiểm thử**: `http://127.0.0.1:8180` (`thptphanvanhon_codex`)
- **Số vai trò đăng nhập kiểm thử**: **14/14** (`R-KH, R-AD, R-HT, R-PHT, R-GVU, R-VP, R-TT, R-GVCN, R-GVBM, R-THU, R-DOAN, R-GT, R-HS, R-PH`)
- **Số đối tượng KH4 mục 4.2 + Báo cáo (`BC`)**: **33** (`32` đối tượng chuẩn + `BC`)
- **Tổng hợp ca CRUD + P2 (33 × 10 ca API)**: **260 ĐẠT (PASS)** · **0 LỖI (FAIL)** · **70 KAD (có lý do thiết kế)**
- **Quét dò ID 500 bản ghi (`PQ-02`)**: **ĐẠT 100%** (8 lượt × 500 ID = 4.000 request thực tế)
- **Cô lập Admin kỹ thuật (`PQ-04`)**: **ĐẠT 100%**
- **Nhật ký kiểm toán (`PQ-06`)**: **ĐẠT 100%** (`10/10` hành động nhạy cảm có `audit_logs`)

## 1. Ma trận kết quả CRUD & Phân quyền API theo đối tượng

| Mã ĐT | Phân hệ KH4 §9.1 | Đối tượng | C1 | C2 | C3 | R1 | R2 | U1 | U2 | D1 | D2 | P2 (14 vai trò) | Minh chứng JSON |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `USR` | `QT` | Tài khoản người dùng | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/USR.json](api/USR.json) |
| `ROL` | `QT` | Gán vai trò + phạm vi | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | [api/ROL.json](api/ROL.json) |
| `DEP` | `QT` | Phòng ban / tổ chuyên môn | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/DEP.json](api/DEP.json) |
| `HSO` | `HS` | Hồ sơ học sinh (+ gia đình, lịch sử) | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ➖ KAD | ✅ ĐẠT | [api/HSO.json](api/HSO.json) |
| `CBO` | `HS` | Hồ sơ cán bộ (+ thẻ lãnh đạo công khai) | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ➖ KAD | ✅ ĐẠT | [api/CBO.json](api/CBO.json) |
| `NAM` | `HV` | Năm học, học kỳ | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/NAM.json](api/NAM.json) |
| `LOP` | `HV` | Lớp học, sĩ số | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/LOP.json](api/LOP.json) |
| `MON` | `HV` | Môn học, tổ hợp môn & chuyên đề | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/MON.json](api/MON.json) |
| `PCG` | `HV` | Phân công giảng dạy | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ➖ KAD | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | [api/PCG.json](api/PCG.json) |
| `TKB` | `TB` | Phiên bản TKB, tiết học | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | [api/TKB.json](api/TKB.json) |
| `DDA` | `DD` | Buổi điểm danh, sửa điểm danh có lý do | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ➖ KAD | ✅ ĐẠT | [api/DDA.json](api/DDA.json) |
| `DPP` | `DD` | Đơn xin phép nghỉ / đi trễ | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/DPP.json](api/DPP.json) |
| `COT` | `DT` | Cột điểm TT22, điểm số, đề xuất sửa điểm | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | [api/COT.json](api/COT.json) |
| `RLU` | `DT` | Rèn luyện, nhận xét GVCN | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ➖ KAD | ✅ ĐẠT | [api/RLU.json](api/RLU.json) |
| `HBA` | `DT` | Học bạ số, kết quả năm & ký duyệt | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ➖ KAD | ✅ ĐẠT | [api/HBA.json](api/HBA.json) |
| `KTH` | `KT` | Khen thưởng / kỷ luật học sinh | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/KTH.json](api/KTH.json) |
| `KHT` | `TC` | Kế hoạch tổ chuyên môn | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/KHT.json](api/KHT.json) |
| `HOP` | `TC` | Sinh hoạt tổ, biên bản họp tổ | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | [api/HOP.json](api/HOP.json) |
| `SAC` | `TV` | Đầu sách giấy, bản sách & thư viện số | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/SAC.json](api/SAC.json) |
| `THE` | `TV` | Thẻ thư viện | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | [api/THE.json](api/THE.json) |
| `MUO` | `TV` | Yêu cầu mượn, lượt mượn / trả sách | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | [api/MUO.json](api/MUO.json) |
| `CAU` | `NH` | Câu hỏi ngân hàng đề | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | [api/CAU.json](api/CAU.json) |
| `DEO` | `NH` | Đề ôn tập / kiểm tra & lượt làm bài | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | [api/DEO.json](api/DEO.json) |
| `BTA` | `HT` | Bài tập về nhà, bài nộp & chấm bài | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/BTA.json](api/BTA.json) |
| `QUZ` | `HT` | Trò chơi trắc nghiệm trực tiếp (Quiz) | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | [api/QUZ.json](api/QUZ.json) |
| `DOA` | `DN` | Hoạt động Đoàn, đoàn viên & điểm thi đua | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | [api/DOA.json](api/DOA.json) |
| `BAI` | `ND` | Bài viết, chuyên mục & ảnh (CMS) | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/BAI.json](api/BAI.json) |
| `TLS` | `TV` | Tài liệu số nội bộ & lưu trữ tệp | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/TLS.json](api/TLS.json) |
| `HSC` | `HC` | Hồ sơ hành chính công (một cửa) | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ➖ KAD | ✅ ĐẠT | [api/HSC.json](api/HSC.json) |
| `HDA` | `CT` | Hỏi đáp công khai trang Liên hệ | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | [api/HDA.json](api/HDA.json) |
| `TIN` | `CT` | Tin tức đồng bộ nguồn ngoài | ➖ KAD | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | [api/TIN.json](api/TIN.json) |
| `TBA` | `TBA` | Thông báo nội bộ | ➖ KAD | ➖ KAD | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ➖ KAD | ➖ KAD | ✅ ĐẠT | [api/TBA.json](api/TBA.json) |
| `BC` | `BC` | Báo cáo BGH, thống kê & nhật ký kiểm toán | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ✅ ĐẠT | ➖ KAD | ✅ ĐẠT | [api/BC.json](api/BC.json) |

## 2. Ma trận phân quyền trực tiếp `P2` (14 vai trò × 33 nhóm API)

Ký hiệu: `2xx/400` = Vai trò được phép đi qua tầng phân quyền (`ALLOWED`) · `403` = Chặn đúng quyền, 0 lộ dữ liệu (`DENIED_403`) · `401` = Chặn khách chưa đăng nhập (`DENIED_UNAUTH`).

| Mã ĐT | Endpoint kiểm `P2` | R-KH | R-AD | R-HT | R-PHT | R-GVU | R-VP | R-TT | R-GVCN | R-GVBM | R-THU | R-DOAN | R-GT | R-HS | R-PH |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `USR` | `/api/v1/admin/users/19529` | `401`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `ROL` | `/api/v1/admin/users/grant-targets?scopeType=DEPARTMENT` | `401`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `DEP` | `/api/v1/departments` | `401`✓ | `400`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `HSO` | `/api/v1/students` | `401`✓ | `403`✓ | `400`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `CBO` | `/api/v1/principal/public-profile` | `401`✓ | `403`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `NAM` | `/api/v1/academic-years/69` | `401`✓ | `403`✓ | `200`✓ | `200`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `LOP` | `/api/v1/classes/667` | `401`✓ | `403`✓ | `200`✓ | `200`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `MON` | `/api/v1/subjects` | `401`✓ | `403`✓ | `400`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `PCG` | `/api/v1/teaching-assignments` | `401`✓ | `403`✓ | `400`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `TKB` | `/api/v1/timetable/versions/45/approve` | `401`✓ | `403`✓ | `409`✓ | `409`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `DDA` | `/api/v1/attendance-sessions` | `401`✓ | `403`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `400`✓ | `403`✓ | `403`✓ |
| `DPP` | `/api/v1/leave-requests/1875/review` | `401`✓ | `403`✓ | `409`✓ | `409`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `409`✓ | `403`✓ | `403`✓ |
| `COT` | `/api/v1/grading/gradebooks/667/GDCD/scores` | `401`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `409`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `RLU` | `/api/v1/grading/classes/664/conduct/19067` | `401`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `409`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `HBA` | `/api/v1/grading/students/19109/transcript/5/sign` | `401`✓ | `403`✓ | `409`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `KTH` | `/api/v1/profiles/students/19109/rewards` | `401`✓ | `403`✓ | `400`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `KHT` | `/api/v1/departments/TO_VAN/plans` | `401`✓ | `403`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `HOP` | `/api/v1/departments/TO_TOAN/meetings` | `401`✓ | `403`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `SAC` | `/api/v1/library/physical/titles` | `401`✓ | `403`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `THE` | `/api/v1/library/cards/4502/lock` | `401`✓ | `403`✓ | `200`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `MUO` | `/api/v1/library/loan-requests?page=0&size=5` | `401`✓ | `403`✓ | `200`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `CAU` | `/api/v1/exambank/questions?page=0&size=5` | `401`✓ | `403`✓ | `200`✓ | `200`✓ | `200`✓ | `403`✓ | `200`✓ | `200`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `DEO` | `/api/v1/exambank/student/assignments` | `401`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `200`✓ | `403`✓ |
| `BTA` | `/api/v1/teacher/assignments` | `401`✓ | `403`✓ | `400`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `QUZ` | `/api/v1/games/6` | `401`✓ | `403`✓ | `403`✓ | `403`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `200`✓ | `403`✓ |
| `DOA` | `/api/v1/youth/emulation/log` | `401`✓ | `403`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ |
| `BAI` | `/api/v1/principal/articles/16/review` | `401`✓ | `403`✓ | `409`✓ | `409`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `TLS` | `/api/v1/documents` | `401`✓ | `400`✓ | `400`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `400`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `HSC` | `/api/v1/admin/admin-requests?page=1&size=5` | `401`✓ | `403`✓ | `200`✓ | `200`✓ | `200`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `HDA` | `/api/v1/admin/portal-questions?page=1&size=5` | `401`✓ | `403`✓ | `200`✓ | `200`✓ | `403`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `TIN` | `/api/v1/admin/external-news?page=1&size=5` | `401`✓ | `403`✓ | `200`✓ | `200`✓ | `403`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `TBA` | `/api/v1/notifications/2107/read` | `401`✓ | `403`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |
| `BC` | `/api/v1/principal/summary?termId=1` | `401`✓ | `403`✓ | `200`✓ | `200`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ | `403`✓ |

## 3. Lý do chi tiết các ô `KAD` (Không áp dụng theo thiết kế KH4 mục 4.2)

| Ca | Lý do thiết kế |
|---|---|
| `USR-U2` | PATCH /api/v1/admin/users/{id} tăng security_version nội bộ để thu hồi phiên, không nhận version từ client. |
| `ROL-C3` | Theo KH4 mục 4.2: PUT /role thay thế tập quyền nguyên tử (idempotent), không áp dụng trùng khóa C3. |
| `ROL-R2` | Theo KH4 mục 4.2 (ca áp dụng: C1,C2,R1,U1,D1,P1,P2): xem trực tiếp qua danh sách vai trò và grants của người dùng. |
| `ROL-U2` | Theo KH4 mục 4.2: khóa bi quan roleRepository.lockForAdministration(), không dùng version client. |
| `ROL-D2` | Chặn hạ quyền admin cuối cùng đã kiểm ở roleRepository.lockForAdministration(); KH4 mục 4.2 đánh dấu KAD. |
| `DEP-U2` | Bảng departments là danh mục tổ chức không dùng cột version (xung đột version áp ở kế hoạch tổ KHT và biên bản HOP). |
| `HSO-D1` | Theo KH4 mục 4.2: hồ sơ học sinh không xóa, chỉ chuyển trạng thái (STUDYING -> TRANSFERRED/GRADUATED). |
| `HSO-D2` | Theo KH4 mục 4.2: không có API xóa hồ sơ học sinh. |
| `CBO-C1` | Theo hợp đồng PROFILE-API.md: hồ sơ cán bộ đồng bộ từ tài khoản nhân sự & phân công tổ, không mở POST tạo rời. |
| `CBO-C3` | Hồ sơ cán bộ gắn 1-1 với user_id nên không áp dụng tạo trùng. |
| `CBO-D1` | Theo KH4 mục 4.2: hồ sơ cán bộ không xóa. |
| `CBO-D2` | Theo KH4 mục 4.2: hồ sơ cán bộ không xóa. |
| `NAM-R2` | Danh sách /academic-years và /terms trả đầy đủ trường chi tiết của từng năm học/học kỳ. |
| `NAM-U2` | Bảng academic_years/terms không dùng cột version. |
| `LOP-R2` | Thông tin chi tiết lớp và sĩ số nằm trực tiếp trong danh sách /api/v1/classes. |
| `LOP-U2` | Bảng classes không dùng cột version. |
| `MON-R2` | Danh mục môn học và tổ hợp môn trả đầy đủ chi tiết trong API danh sách. |
| `MON-U2` | Danh mục môn/tổ hợp không dùng cột version. |
| `PCG-R2` | Bản ghi phân công giảng dạy hiển thị đầy đủ trong danh sách. |
| `PCG-U1` | Thay đổi phân công thực hiện bằng xóa phân công cũ và tạo phân công mới. |
| `PCG-U2` | Bảng teaching_assignments không dùng cột version. |
| `PCG-D2` | Xóa phân công giảng dạy là thao tác thu hồi phân công hợp lệ. |
| `TKB-C3` | Theo KH4 mục 4.2: cho phép sinh nhiều phiên bản nháp để so sánh phương án xếp TKB. |
| `TKB-D2` | Theo KH4 mục 4.2: phiên bản TKB lưu trữ lịch sử (ARCHIVED), không xóa cứng. |
| `DDA-D1` | Theo KH4 mục 4.2: buổi điểm danh không xóa, mọi thay đổi lưu lịch sử attendance_changes. |
| `DDA-D2` | Theo KH4 mục 4.2: buổi điểm danh không xóa. |
| `DPP-C3` | Theo KH4 mục 4.2: học sinh có thể gửi nhiều đơn xin phép theo từng buổi/đợt. |
| `COT-C3` | Khởi tạo cột điểm TT22 là idempotent (không sinh cột trùng). |
| `COT-R2` | Sổ điểm trả trọn vẹn ma trận học sinh × cột điểm và ĐTBmhk trong API gradebooks. |
| `COT-D1` | Theo KH4 mục 4.2: cột điểm chính khóa không xóa, sau khóa sổ phải đi qua quy trình đề xuất sửa điểm. |
| `RLU-C3` | Kết quả rèn luyện cập nhật theo khóa (student_id, term_id). |
| `RLU-R2` | Chi tiết rèn luyện và nhận xét của từng học sinh hiển thị trong danh sách lớp và /teacher/comments. |
| `RLU-D1` | Theo KH4 mục 4.2: kết quả rèn luyện không xóa. |
| `RLU-D2` | Theo KH4 mục 4.2: kết quả rèn luyện không xóa. |
| `HBA-C1` | Theo KH4 mục 4.2 (ca áp dụng: R1,R2,U1,P1,P2): học bạ được tổng hợp tự động từ điểm & rèn luyện. |
| `HBA-C3` | Mỗi học sinh × năm học có duy nhất một dòng ký học bạ theo revision. |
| `HBA-D1` | Học bạ là hồ sơ pháp lý không xóa; mở khóa sổ tự động chuyển sang NEEDS_RESIGN. |
| `HBA-D2` | Chặn ký khi còn sổ điểm OPEN hoặc chưa đủ 2 học kỳ (409 GRADEBOOK_NOT_LOCKED). |
| `KTH-C3` | Một học sinh có thể nhận nhiều khen thưởng trong năm học. |
| `KHT-C3` | Một tổ chuyên môn có thể lập nhiều bản kế hoạch theo tuần/tháng/chuyên đề. |
| `HOP-C3` | Tổ chuyên môn có thể tổ chức nhiều phiên họp chuyên đề. |
| `HOP-D2` | Theo KH4 mục 4.2: buổi họp tổ chỉ chuyển trạng thái CANCELLED, giữ lịch sử. |
| `SAC-U2` | PUT /physical/titles tăng version phía DB, không yêu cầu version trong thân request. |
| `THE-U2` | Theo KH4 mục 4.2: thao tác thẻ dùng khóa dòng DB, không truyền version từ client. |
| `THE-D2` | Theo KH4 mục 4.2 (ca áp dụng: C1,C2,C3,R1,R2,U1,D1,P1,P2): thẻ chỉ khóa hoặc cấp lại REPLACED. |
| `MUO-U2` | Mượn/trả dùng khóa SELECT FOR UPDATE + partial unique index. |
| `MUO-D2` | Phiếu mượn lưu lịch sử vĩnh viễn, không xóa. |
| `CAU-C3` | Ngân hàng câu hỏi cho phép nhiều biến thể câu hỏi cùng chủ đề. |
| `CAU-D2` | Xóa câu hỏi là xóa mềm (deleted_at) nên đề cũ đã tham chiếu vẫn bảo toàn dữ liệu. |
| `DEO-C3` | Cho phép tạo nhiều đề ôn tập cùng môn/khối. |
| `DEO-D2` | Xóa đề là xóa mềm để giữ lịch sử lượt làm bài. |
| `BTA-C3` | Cho phép giao nhiều bài tập trong cùng học kỳ. |
| `QUZ-D2` | Theo KH4 mục 4.2 (ca áp dụng: C1,R1,D1,P1,P2): phòng Quiz không xóa cứng. |
| `DOA-D2` | Điểm thi đua lưu nhật ký bất biến class_emulation_logs, điều chỉnh bằng bút toán bù trừ. |
| `TLS-C3` | Tài liệu số nội bộ định danh theo ID và lưu phiên bản qua document_revisions. |
| `HSC-C3` | Mỗi lượt nộp hồ sơ sinh mã tra cứu độc lập. |
| `HSC-D1` | Theo KH4 mục 4.2: hồ sơ hành chính công lưu vết đầy đủ, không xóa. |
| `HSC-D2` | Theo KH4 mục 4.2: hồ sơ hành chính công không xóa. |
| `HDA-C3` | Mỗi challenge token chỉ dùng một lần (replay token trả 400). |
| `TIN-C1` | Theo KH4 mục 4.2: tin lấy tự động do tiến trình đồng bộ nền (PortalNewsScheduler) thu thập từ 14 nguồn. |
| `TIN-C3` | Upsert tự động theo khóa duy nhất external_url. |
| `TIN-D2` | Theo KH4 mục 4.2: tin đồng bộ chỉ ẩn (hidden=true), không xóa cứng để không bị tải lại ở lần sync sau. |
| `TBA-C1` | Thông báo hộp thư chuông sinh tự động qua Outbox/NotificationDispatcher khi công bố bài ANNOUNCEMENT, giao bài, duyệt đơn, khóa điểm. |
| `TBA-C2` | Phát hành/thu hồi thông báo toàn trường đã kiểm ở đối tượng BAI (channel=ANNOUNCEMENT). |
| `TBA-C3` | Outbox đảm bảo idempotent theo sự kiện. |
| `TBA-U2` | Đánh dấu đã đọc là thao tác idempotent trên hộp thư người nhận. |
| `TBA-D1` | Thu hồi thông báo phát hành thực hiện qua PUT /admin/articles/{id}/withdraw (đã PASS ở BAI-D1). |
| `TBA-D2` | Hộp thư thông báo cá nhân không xóa cứng. |
| `BC-C3` | Định mức tiết dạy cập nhật theo khóa (teacher_id, academic_year_id). |
| `BC-D2` | Xóa định mức trả về định mức chuẩn của trường. |

## 4. Kết quả dò 500 ID (`PQ-02`), cô lập Admin (`PQ-04`) và Audit (`PQ-06`)

| Hạng mục | Mẫu thử | Được phép (`200`) | Bị chặn (`403`) | Bất thường | Kết quả |
|---|---:|---:|---:|---:|---|
| `R-HS` → `/api/v1/profiles/students/{id}` | 500 | 1 | 499 | 0 | ✅ ĐẠT |
| `R-PH` → `/api/v1/profiles/students/{id}` | 500 | 1 | 499 | 0 | ✅ ĐẠT |
| `R-HS` → `/api/v1/grading/students/{id}/results` | 500 | 1 | 499 | 0 | ✅ ĐẠT |
| `R-PH` → `/api/v1/grading/students/{id}/transcript` | 500 | 1 | 499 | 0 | ✅ ĐẠT |
| `R-HS` → `/api/v1/profiles/students/{id}/library` | 500 | 1 | 499 | 0 | ✅ ĐẠT |
| `R-HS` → `/api/v1/exambank/stats/students/{id}` | 500 | 1 | 499 | 0 | ✅ ĐẠT |
| `R-HS` → `/api/v1/library/cards/{id}` | 500 | 0 | 500 | 0 | ✅ ĐẠT |
| `R-HS` → `/api/v1/exambank/attempts/{id}` | 500 | 3 | 497 | 0 | ✅ ĐẠT |

### Nhật ký kiểm toán (`audit_logs` — `PQ-06`)

| Mã hành động (`action`) | Số dòng ghi nhận trong phiên chạy | Trạng thái |
|---|---:|---|
| `PROFILE_SENSITIVE_READ` | 41 | ✅ ĐẠT |
| `TT22_SCORES_SAVED` | 9 | ✅ ĐẠT |
| `SCORE_CHANGE_REQUESTED` | 9 | ✅ ĐẠT |
| `SCORE_CHANGE_APPROVED` | 9 | ✅ ĐẠT |
| `TRANSCRIPT_SIGNED` | 8 | ✅ ĐẠT |
| `TRANSCRIPT_EXPORTED` | 9 | ✅ ĐẠT |
| `LIBRARY_CARD_LOCK` | 24 | ✅ ĐẠT |
| `USER_ROLE_UPDATE` | 37 | ✅ ĐẠT |
| `PUBLIC_QUESTION_ANSWERED` | 3 | ✅ ĐẠT |
| `EXTERNAL_NEWS_HIDDEN` | 6 | ✅ ĐẠT |
