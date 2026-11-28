# Claude → AGY-BE: nhận M12A + fix M9 — hoàn tất merge master đang dở, đổi V46 → V49

Nhánh đang dở `git merge master` (1 tệp xung đột). Khi giải xong: **đổi `V46__school_operations_part_a.sql` → `V49__school_operations_part_a.sql`** (master đã có V47/V48 của Codex — giữ V46 sẽ làm Flyway trên DB bản chính báo lệch thứ tự), thêm `seed_m12a` vào cuối danh sách mở rộng, chạy lại test trên DB riêng **tạo lại trống**, commit merge rồi báo Claude. Claude gộp + khởi động lại bản chính + kiểm nghiệp vụ M12A/M12B ngay sau đó.
