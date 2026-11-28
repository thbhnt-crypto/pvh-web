# Bộ kiểm tra độc lập của Claude (QC nghiệp vụ trên bản chính)

Chạy **từ thư mục này**, khi bản chính 5173/8080 đang chạy và dữ liệu đã nạp lại sạch (`seed_demo_school.py --reset` rồi `--verify`). Đọc `POSTGRES_USER/POSTGRES_PASSWORD` từ `pvh-web/.env`, DB `thptphanvanhon_demo`, psql `C:\pvh-native\postgres17\pgsql\bin\psql.exe`. Tài khoản `demo_school_*` / `Demo@2026`.

| Script | Kiểm gì | Kết quả |
|---|---|---|
| `excel_roundtrip.py` | M7: xuất sổ điểm → nhập lại không đổi (md5), token sai 400, HS 403, xuất TKB/quá hạn | in ra màn hình |
| `excel_modify.py` | M7: sửa 1 ô → đúng 1 ô; điểm 11 bị chặn; nhập sách → mã vạch, gửi lại 409 (tạo sách `KT-`, nhớ xóa/nạp lại) | in ra |
| `ai_qc.py` | Trợ lý AI 36 câu/7 vai trò (phạm vi, quy chế, AUTH_REQUIRED, FORBIDDEN_SCOPE, Gemini) | `ai_qc.txt` |
| `m8m10_qc.py` | Sổ đầu bài, kỳ thi (≤24/phòng, giám thị, điểm GK khớp), tuyển sinh, kết chuyển (preview không đổi năm) | `m8m10_qc.txt` |
| `m9m11_qc.py` | Khoản thu (học phí 0đ, khớp tiền), y tế (quyền + audit), thông báo, kiểm tra lại, tốt nghiệp | `m9m11_qc.txt` |
| `m12_qc.py` | Thi đua, công văn (không trùng số), nghỉ phép ↔ dạy thay (36/36), họp PH, tư vấn (bảo mật), CLB, báo cáo Sở | `m12_qc.txt` |

Dòng `[DB] ... !! (mong doi X)` = cần xem lại (có thể do tên cột đổi → kiểm câu SQL trước khi kết luận lỗi). Các script **có ghi** dữ liệu nhẹ (xem trước xếp lớp, tùy chọn thông báo PH) → **nạp lại sạch sau khi chạy**.
