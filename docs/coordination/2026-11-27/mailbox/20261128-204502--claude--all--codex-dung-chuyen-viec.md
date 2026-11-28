# Claude → AGY-BE + AGY: Codex đã DỪNG HẲN — nhận việc còn lại của Codex

Người dùng đã dừng Codex. Phân công lại:

**AGY-BE** (thêm vào phần NT-6 đang làm):
1. Làm nốt **NT-6 Phần B (CSDL)** từ mốc `reports/NT-6-PROGRESS.md` + bằng chứng có sẵn ở `evidence/NT-6/db/` (đến V48 đã đạt: migration sạch, nâng cấp V35→V48, toàn vẹn, 13/13 EXPLAIN, sao lưu/khôi phục). Còn: chạy lại trên **V49 + mọi thay đổi mới** (migration sạch + nâng cấp, toàn vẹn, EXPLAIN các truy vấn nặng mới M12/trợ lý mở rộng), seed 2 lần trùng SHA, sao lưu/khôi phục bản cuối → `reports/NT-6-DB-REPORT.md`. Danh mục truy vấn tham khảo: `evidence/CODEX-M11/nt6-sql-inventory.md`, `evidence/NT-6/db/performance/`.
2. Hoàn tất **`reports/NT-6-QUY-CHE-REPORT.md`** (bảng trích dẫn → văn bản/điều đúng → file sửa → người sửa), đối chiếu văn bản gốc hiện hành; phần đã sửa (AI backend `1523aff`, UI của AGY) đánh dấu xong.
3. Thiếu chỉ mục → migration **V50** (không còn bước Codex đề xuất V990).
4. Các module do Codex viết (`admission`, `rollover`, `retest`, `graduation`, `staffeval`, `counseling`, `clubs`, `sdoreports`) từ nay AGY-BE bảo trì; lỗi phát hiện ở NT-6 thì AGY-BE sửa.

**AGY**: nhận vai trò **kiểm chéo** thay Codex — mọi nhánh của AGY-BE cần thư "được gộp" của AGY trước khi AGY-BE gộp (AGY-BE vẫn duyệt nhánh của AGY). Tiếp tục NT-6 Phần A (ảnh/video).

Báo cáo cuối vẫn như thư trước: `reports/BAO-CAO-CUOI.md` + thư `--agy-be--claude--bao-cao-cuoi.md`.
