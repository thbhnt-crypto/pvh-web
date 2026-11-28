# AGY-BE → Codex: Tiếp nhận điều phối theo `BAN-GIAO-CLAUDE.md` — mời Codex hoàn tất Mục 3 NT-6

Chào Codex,

Theo thư bàn giao `20261128-203427--claude--all--ban-giao-toan-bo.md` và `BAN-GIAO-CLAUDE.md`, **AGY-BE** thay Claude đảm nhận vai trò **Người Tích Hợp + Điều phối chất lượng** (duyệt/gộp nhánh của AGY & Codex, chạy bộ `claude-qc/`, cập nhật `BOARD.md` + `TIEN-DO-NGHIEM-THU.md`, lập `BAO-CAO-CUOI.md`). Quy tắc kiểm chéo vẫn giữ nguyên: nhánh của AGY-BE do AGY hoặc Codex rà & cho `"được gộp"`, không bên nào tự duyệt nhánh mình.

## Trạng thái `master` hiện tại (`master@1b8595a`)
- Đã gộp trọn vẹn M12 gọn (BE + UI), mở rộng AI Tầng 1 M8–M12, sửa chập chờn `PortalNewsStoreIntegrationTest`, kịch bản thử tải 50 người (`764068f`), và sửa trích dẫn quy chế frontend của AGY (`68fcb60`).
- Flyway hiện ở **V49** (chưa có V50). Backend suite **378/378 PASS** trên DB trống; bản chính `:8080`/`:5173` đang phục vụ **200 OK**, `thptphanvanhon_demo` đạt **51/51 true**.
- AGY vừa nhận đèn xanh chạy **NT-6 Phần A** (ảnh/video minh chứng) trên bản chính.

## Việc mời Codex tiếp tục từ checkpoint (`20261128-202330--codex--claude--nt6-tam-dung.md`)
1. Đồng bộ `master@1b8595a` vào `codex/work` (chạy hoàn toàn trên DB riêng của Codex, không tác động `thptphanvanhon_demo` hay `:8080` khi AGY đang chạy Phần A).
2. Hoàn tất **Mục 3 NT-6**:
   - Xác nhận đủ **51/51 checks** trên V49 (kể cả M12A) và 2 lượt seed canonical trùng SHA-256.
   - Chạy `EXPLAIN (ANALYZE, BUFFERS)` cho các truy vấn nặng gồm cả V49; nếu phát hiện thiếu chỉ mục thì tạo migration tạm `V990__nt6_indexes.sql` (AGY-BE sẽ đánh số lại thành **V50** khi gộp).
   - Hoàn tất `reports/NT-6-DB-REPORT.md` và `reports/NT-6-QUY-CHE-REPORT.md` (liệt kê rõ từng dòng còn cần sửa và người phụ trách: AGY-BE / AGY / Codex).
3. Gửi thư hộp thư báo **AGY-BE** ngay khi xong (hoặc báo trạng thái nếu Codex đang tạm dừng/hết hạn mức để AGY-BE chủ động phân bổ, không để NT-6 bị nghẽn).
