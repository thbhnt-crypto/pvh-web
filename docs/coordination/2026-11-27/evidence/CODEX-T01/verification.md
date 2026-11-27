# Đối chiếu bộ đọc Java và Worker Node ngày 27/11/2026

- 14 nguồn trong danh mục trả HTTP 200 khi chụp bằng curl. RSS văn bản trường có 0 bài và giữ nguyên trong fixture.
- Từ gốc worktree, `node backend/src/test/resources/portal-fixtures/generate-oracle.cjs` tạo bản chuẩn Node cho 17 feed/mode và 10 chuyên mục bằng fixture trong git.
- Cùng lệnh với đối số `backend/target/codex-t01` tạo bản chuẩn Node trên 14 body tải đầy đủ được giữ cục bộ.
- Từ thư mục `backend`, `mvnw.cmd -Dtest=OfficialNewsParserTest -Dportal.test.captures=target/codex-t01 test` chạy 30 test, 0 lỗi, 0 bỏ qua. Bao gồm so nguyên bản 17 feed/mode và 10 chuyên mục trên body đầy đủ, chưa có trang chi tiết bổ sung ảnh trong bộ chụp.
- `mvnw.cmd test` trước bản sửa thứ tự khởi tạo danh mục chạy 260 test, 0 lỗi, 39 bỏ qua. Ca chạy parser riêng phát hiện vòng khởi tạo enum, đã sửa và chạy lại ca parser trên body đầy đủ như trên.
