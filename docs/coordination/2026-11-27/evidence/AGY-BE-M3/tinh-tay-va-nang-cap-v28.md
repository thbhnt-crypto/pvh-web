# Bằng chứng AGY-BE-M3 — Tính tay 5 học sinh, nâng cấp V27 → V30 trên điểm cũ & đối chiếu TKB

Tất cả dữ liệu dưới đây là giả lập, dùng để kiểm chứng công thức Thông tư 22/2021/TT-BGDĐT, đường nâng cấp cơ sở dữ liệu có sẵn điểm cũ (ORAL/QUIZ15/TEST1) và thuật toán xếp thời khóa biểu 12 lớp thật.

## 1. Bảng tính tay 5 học sinh mẫu (khớp `Tt22CalculatorTest`)

- Công thức ĐTB môn học kỳ: `(Σ ĐĐGtx + 2×ĐĐGgk + 3×ĐĐGck) / (số cột TX + 5)`, làm tròn 1 chữ số thập phân.
- Công thức ĐTB môn cả năm: `(ĐTBmhkI + 2×ĐTBmhkII) / 3`, làm tròn 1 chữ số thập phân.
- Quy tắc thi bù định kỳ (GK/CK): có điểm lần 2 (`attempt = 2`) thì lấy lần 2; vắng không phép (`UNEXCUSED`) chưa thi bù tính `0.0`; vắng có phép (`EXCUSED`) chưa thi bù đánh dấu chưa đủ điều kiện tổng kết (`null`).

| Học sinh | Môn mẫu HK1 | Môn mẫu HK2 | ĐTB cả năm | Học tập cả năm | Danh hiệu (rèn luyện Tốt) |
|---|---|---|---|---|---|
| HS1 | `(36 + 2×9 + 3×9) / 9 = 9,0` | `(37 + 2×9 + 3×10) / 9 = 9,4` | `(9,0 + 2×9,4) / 3 → 9,3` | `TOT` (6 môn ≥ 9,0; môn nhận xét `DAT`) | `XUAT_SAC` |
| HS2 | `(25 + 2×7 + 3×9) / 8 = 8,25 → 8,3` | `(26 + 2×8 + 3×8) / 8 = 8,25 → 8,3` | `(8,3 + 2×8,3) / 3 = 8,3` | `TOT` (6 môn ≥ 8,0; chỉ 1 môn ≥ 9,0) | `GIOI` |
| HS3 | GK vắng có phép, thi bù L2 = 6,0 → `(15 + 2×6 + 3×8) / 7 → 7,3` | `(14 + 2×7 + 3×7) / 7 = 7,0` | `(7,3 + 2×7,0) / 3 → 7,1` | `KHA` (6 môn ≥ 6,5; môn nhận xét `DAT`) | Không có |
| HS4 | GK vắng không phép, chưa thi bù → `(15 + 2×0 + 3×6) / 7 → 4,7` | `(12 + 2×6 + 3×6) / 7 = 6,0` | `(4,7 + 2×6,0) / 3 → 5,6` | `DAT` (6 môn ≥ 5,0; 1 môn nhận xét `CHUA_DAT`) | Không có |
| HS5 | CK vắng có phép, chưa thi bù → thiếu ĐTB HK1 | `(32 + 2×8 + 3×8) / 9 = 8,0` | Chưa đủ (`incomplete = true`) | Chưa xếp loại | Không có |

## 2. Kiểm tra nâng cấp V27 → V30 trên schema chứa điểm cũ (`V28LegacyUpgradeIntegrationTest`)

- Tạo schema riêng có dữ liệu V1–V27 gồm các cột `ORAL`, `QUIZ15`, `TEST1`, `MIDTERM`, `FINAL` và các dòng điểm cũ, sau đó chạy Flyway nâng cấp thẳng lên V30:
  - Toàn bộ `ORAL`, `QUIZ15`, `TEST1` chuyển sang `type = 'TX'`, bảo tồn nguyên vẹn loại gốc ở `legacy_assessment_type` và đánh `ordinal` tăng dần không trùng theo từng `(class_id, subject_id, term_id, type)`.
  - Các dòng `scores` cũ được gán `attempt = 1`, không mất điểm nào.
  - Bảng `gradebooks` được điền lùi (`OPEN`) cho mọi tổ hợp `(class_id, subject_id, term_id)` đã có bài kiểm tra.
  - API điểm cũ (`/api/v1/classes/.../assessments`, `/api/v1/assessments/.../scores`, `/api/v1/score-change-requests`) vẫn đọc/ghi bình thường và tuân thủ trạng thái khóa của `gradebooks`.

## 3. Đối chiếu dữ liệu 3 năm & thời khóa biểu 12 lớp thật

- Xem chi tiết tổng kiểm 2 lượt chạy liên tiếp tại [`verify-run-1.json`](verify-run-1.json) và [`verify-run-2.json`](verify-run-2.json) (khớp 100% SHA-256 trên cả 29 tập bảng; `DL-01..09, 12, 13` đều `true`).
- Xem chi tiết đo hiệu năng và chạy xếp TKB trực tiếp qua HTTP trên cổng `8180` tại [`perf-and-live-tkb.json`](perf-and-live-tkb.json):
  - `DL-07`: Số cột TX đúng quy tắc số tiết/năm (`≤35 → 2`, `36–70 → 3`, `>70 → 4`).
  - `DL-08`: 100% dòng `subject_term_results` (39.312 dòng) và `subject_year_results` (19.656 dòng) khớp tính lại trực tiếp từ bảng `scores`.
  - `DL-09`: Thời khóa biểu HK1 & HK2 năm `2026–2027` (696 tiết của 12 lớp `demo-school`, 29 tiết/lớp/tuần) đạt **0 trùng giáo viên, 0 trùng lớp, 0 trùng phòng**, tiết Chào cờ và Sinh hoạt lớp đúng vị trí cố định; chạy xếp lại trực tiếp qua API `/api/v1/timetable/generate` mất **531,01 ms** với **0 vi phạm cứng**.
