# NT-6 — Nghiệm thu cuối toàn bộ KH5 + KH6 (ảnh minh chứng + kiểm thử CSDL)

Làm sau khi M12 gọn (đã gộp M13) gộp vào master. Người dùng yêu cầu: **chụp minh chứng lại đầy đủ** và **test CSDL: truy vấn tốt, không lỗi**.

## Phần A — Ảnh/video minh chứng (AGY, Claude kiểm)
- Chụp lại bằng `evidence()` (1440 + 390, dải URL, SHA-256, manifest) cho **mọi phân hệ mới** KH5 + KH6 theo từng vai trò, dữ liệu `demo_school_*`; cập nhật `gallery.html` + `ui-matrix.md` (0 liên kết gãy, 0 ô ĐẠT trống ảnh).
- Quay bổ sung video demo cho các luồng mới chính (trợ lý AI, tuyển sinh 6 bước, kỳ thi xếp phòng, sổ đầu bài, kết chuyển năm học).
- Xem được qua http://127.0.0.1:5173/nghiem-thu/.

## Phần B — Kiểm thử CSDL (AGY-BE, Claude kiểm độc lập)
1. **Migration sạch:** tạo DB trống → Flyway V1→cuối chạy hết không lỗi; nâng cấp từ bản sao DB hiện tại (V35) lên bản cuối không lỗi, không mất dữ liệu (đếm dòng trước/sau các bảng cũ).
2. **Toàn vẹn dữ liệu:** 0 bản ghi mồ côi (khóa ngoại logic chưa có ràng buộc), 0 vi phạm ràng buộc nghiệp vụ (1 thẻ/người, 1 lượt chưa trả/bản sách, 1 phòng thi không quá sức chứa, không trùng phòng/giám thị/TKB…), kiểu dữ liệu ngày giờ theo `Asia/Ho_Chi_Minh` nhất quán, không còn dữ liệu kiểm thử `kt_`/`KT-`.
3. **Hiệu năng truy vấn:** liệt kê các truy vấn nặng của từng phân hệ (danh sách có lọc/phân trang, sổ điểm lớp, học bạ, TKB, tra cứu sách, thống kê, báo cáo Sở, trợ lý AI tra cứu); chạy `EXPLAIN (ANALYZE, BUFFERS)` trên dữ liệu đầy đủ → không quét toàn bảng trên bảng lớn (`scores`, `attendance_records`, `qb_attempt_answers`, sổ đầu bài…) khi có điều kiện lọc; thiếu chỉ mục → thêm migration chỉ mục; ghi bảng thời gian (mục tiêu < 200 ms truy vấn, < 2 giây trang).
4. **Bật ghi log truy vấn chậm** (`log_min_duration_statement` ≥ 500 ms) trong lúc chạy toàn bộ e2e + tải 50 người → 0 truy vấn chậm ngoài dự kiến; log PostgreSQL + backend **0 ERROR**, 0 deadlock.
5. **Seed tái lập + verify:** seed 2 lần cùng SHA-256 mọi bảng; DL cũ + DL mới (KH5, KH6) đều đạt.
6. **Sao lưu/khôi phục** lại trên bản cuối (khớp số dòng + SHA).
Kết quả: `evidence/NT-6/db/` (EXPLAIN, bảng thời gian, log chậm, toàn vẹn, migration) + `reports/NT-6-DB-REPORT.md`.

## Phần C — Kiểm tra chéo + chốt (Claude)
Kiểm tra chéo AGY ↔ AGY-BE như đợt 6; Claude chạy lại test toàn bộ, quét vai trò, truy vấn độc lập, nạp lại dữ liệu sạch, cập nhật biên bản nghiệm thu (tiêu chí KH5 + KH6), báo cáo kỹ thuật, hướng dẫn rà soát.
