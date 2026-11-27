# Bản source web native

Giải nén thư mục pvh-web và đọc docs/nhom/CAI-DAT-CHO-NHOM.md, SETUP.md.
Phân công Trí/Khánh/Việt/Kiệt tại docs/nhom/PHAN-CONG-4-THANH-VIEN.md.
Gói gồm runtime hiện hành, migrations, env mẫu, tài liệu và bằng chứng kiểm tra hẹp.
Không chứa .env thật, DB/tệp đang dùng, node_modules/venv/JAR hoặc model đã tải.
Cài các phụ thuộc native và chuẩn bị encoder theo SETUP.md trước khi dùng AI.
Prototype src/server/SQLite và ZIP cũ vẫn được giữ ở workspace gốc, không nằm trong gói runtime này.
Nghiên cứu chờ duyệt dữ liệu. Không dùng gói này để tuyên bố full regression/benchmark đã đạt.
RELEASE-MANIFEST.json liệt kê SHA256 từng tệp source; manifest.json ngoài ZIP có hash ZIP.
