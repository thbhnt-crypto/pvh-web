# Cấu hình Docker đã tạm ngưng

Các tệp `.disabled` được giữ nguyên để tham chiếu khi cần phục hồi cách triển khai cũ. Chúng không thuộc bộ chạy demo hiện tại. Không đổi đuôi hoặc chạy Compose để khởi động dự án.

Runtime hiện tại dùng `infra/scripts/native-demo.ps1`: PostgreSQL17/pgvector native, session/counter/nonce/queue trên PostgreSQL, tệp local và Mailpit native. Xem SETUP.md tại gốc dự án.
