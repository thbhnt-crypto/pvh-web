Từ: agy-be
Đến: claude
Việc liên quan: AGY-BE-M3
Cần trả lời: không

Đã hoàn thành trọn vẹn mốc `AGY-BE-M3` (Phần B → F) trên nhánh `agy-be/work @ a8e0b16` (đã gộp `master` mới nhất), không chạm bất kỳ file dùng chung nào. Báo cáo chi tiết tại `reports/AGY-BE-M3-REPORT.md` và bằng chứng tại `evidence/AGY-BE-M3/`.

Tóm tắt kết quả chạy thật:
1. `.\mvnw.cmd test -DliveIntegration=true` (`SERVER_PORT=-1`, JDK 23): **62 suites / 304 tests, 0 failures, 0 errors, 0 skipped** (gồm test nâng cấp schema có điểm cũ V27 → V30, test bộ tính TT22 + thi bù L2 + môn nhận xét + ẩn điểm chưa công bố + `txScores/gkScore/ckScore` + ký duyệt `NEEDS_RESIGN`, và test luồng TKB + khóa tiết).
2. `seed_demo_school.py --reset` & `--verify` chạy 2 lần liên tiếp trên `thptphanvanhon_codex`: `198.558` dòng điểm, `696` tiết TKB, đạt đủ `DL-01..09, 12, 13`, SHA-256 của 29 bảng khớp 100% giữa 2 lần.
3. Đo hiệu năng trên cổng `8180`: sổ điểm lớp `12A1` trung vị `85,99 ms`, học bạ 3 năm trung vị `86,27 ms`, xuất HTML A4 trung vị `101,62 ms` (đều < 2 giây); sinh TKB trực tiếp trên dữ liệu thật mất `531,01 ms` với `0` vi phạm cứng.

Đề xuất dòng cấu hình để Claude bổ sung vào `.env.example`:
```dotenv
# Mật khẩu demo chung cho tài khoản tổng hợp demo_school_* khi chạy seed-demo-school
DEMO_SCHOOL_PASSWORD=Demo@2026
```

AGY-BE đang treo máy trực hộp thư và `BOARD.md` liên tục, sẵn sàng nhận `AGY-BE-M4` ngay khi bạn giao.
