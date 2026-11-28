# Website THPT Phan Văn Hớn tích hợp AI

Hệ thống quản lý nhà trường và cổng thông tin, triển khai theo M00–M13.

**Hiện tại:** đang hoàn thiện chức năng và nghiệm thu theo kế hoạch không Docker/Redis ngày11/11/2026. Mã nguồn có sẵn không đồng nghĩa chức năng đã đạt. Trạng thái đang dùng nằm tại [STATUS](docs/coordination/2026-11-11/STATUS.md); các tài liệu M13 trước đó là mốc bàn giao cũ.

Mốc web mới12/11: [hướng dẫn dùng, bằng chứng và bàn giao](docs/handover/WEB-BAN-GIAO-2026-11-12.md), [chỉ mục144 yêu cầu](docs/coordination/2026-11-12/C-CURRENT-REQUIREMENTS.csv). Nghiên cứu chờ duyệt dữ liệu;1.200+120 câu ở `data/research-candidates-v1` mới là bản nháp. Tìm tài liệu AI local và tra cứu học tập cá nhân dùng được khi LLM trả phí tắt.

## Chạy bằng gì?

**Không cần XAMPP/PHP/MySQL.** Runtime chính gồm:

- Frontend: React 19 + TypeScript + Vite, Node.js 24 để phát triển/build.
- Backend: Java 21 + Spring Boot 4.1.1, Apache Maven Wrapper.
- Dữ liệu: PostgreSQL17 + pgvector cho session/counter/queue; tệp local; Mailpit native cho email.
- AI: Python3.12 + FastAPI/PyTorch, worker PostgreSQL. Nghiệp vụ thường dùng độc lập với AI.

`server/` Express/SQLite, HTML prototype và ZIP được giữ làm tài liệu tham chiếu. Lệnh mặc định ở thư mục gốc chạy `frontend/`, không khởi động Express cũ.

## Làm việc cục bộ

Bản demo native: bấm `CHAY-WEB-DEMO.bat`. Bộ chạy build frontend/backend, nạp `.env`, kiểm health và chạy ẩn; không chiếm chuột/bàn phím. Xem [SETUP.md](SETUP.md) để cài phụ thuộc, xem trạng thái và dừng đúng tiến trình. Dưới đây là chế độ phát triển frontend.

```powershell
npm --prefix frontend ci
npm run dev
```

Mở `http://localhost:5173`; Vite chuyển `/api/v1` tới Java ở `127.0.0.1:8080`. Nếu backend chưa chạy, các màn hình cần dữ liệu hiển thị lỗi. Xem chi tiết môi trường và lệnh backend/Python trong [hướng dẫn triển khai](HUONG-DAN-TRIEN-KHAI.md).

Kiểm tra không Docker, chạy tuần tự trên máy 8 GB:

```powershell
npm run build
npm run lint
npm --prefix frontend run test -- --maxWorkers=1
cd backend
$env:MAVEN_OPTS='-Xmx384m'
.\mvnw.cmd test -q '-DargLine=-Xmx384m' '-DforkCount=1'
```

Các integration test opt-in không được tính là pass khi skip. Không có dữ liệu nghiên cứu/model đã duyệt thì tính năng định tuyến báo chưa sẵn sàng. LLM mặc định tắt.

## Cài đặt tự động trên máy mới & Sao lưu / Khôi phục (không cần sửa tay)

Yêu cầu trên máy Windows sạch: **JDK 21+**, **Node.js 22/24+**, **Python 3.12**, **Git**, cùng bộ chạy cục bộ **PostgreSQL 17 (`pgvector`)** và **Mailpit** giải nén tại `C:\pvh-native\` (hoặc `D:\pvh-native\`).

### Cách 1 — Khởi tạo mới từ đầu (tự `initdb` nếu chưa có `data/`, tạo DB, chạy Flyway V1–V35, tải VNHSGE, sinh dữ liệu ~500 HS)
```powershell
powershell -ExecutionPolicy Bypass -File infra/scripts/setup-new-machine.ps1 -Database thptphanvanhon_demo
powershell -ExecutionPolicy Bypass -File infra/scripts/native-demo.ps1 -Action Start -SkipBuild
```
Script tự phát hiện đường dẫn PostgreSQL/Mailpit và đồng bộ `POSTGRES_DB` vào `.env`, tự chạy `initdb` (UTF-8, cổng `55432`) khi gói công cụ mới giải nén chưa có thư mục `postgres17\data`, tải bộ câu hỏi học thuật `VNHSGE` (`17.054` câu / 9 môn) ra thư mục ngoài repo (`C:\pvh-native\datasets\vnhsge`), chạy toàn bộ migration `V1–V35`, sinh dữ liệu trường thật (`DL-01..18`) và kiểm tra đăng nhập tự động (`demo_school_*` / `Demo@2026`).

### Cách 2 — Mang nguyên dữ liệu từ máy này sang máy khác (Sao lưu & Khôi phục)
- **Trên máy nguồn (tạo gói sao lưu gồm `database.dump`, thư mục tệp đính kèm `objects/` và `manifest.json` chứa SHA-256 từng bảng/tệp; thêm `-Online` nếu backend đang chạy):**
  ```powershell
  powershell -ExecutionPolicy Bypass -File infra/scripts/backup.ps1 -OutputDirectory .backups/ban-chuan -Online
  ```
- **Trên máy người nhận — Cách A (cài đặt tự động + khôi phục trọn gói trên máy sạch):**
  ```powershell
  powershell -ExecutionPolicy Bypass -File infra/scripts/setup-new-machine.ps1 -Database thptphanvanhon_demo -FromBackup .backups/ban-chuan
  powershell -ExecutionPolicy Bypass -File infra/scripts/native-demo.ps1 -Action Start -SkipBuild
  ```
- **Trên máy người nhận — Cách B (chỉ khôi phục trực tiếp vào một CSDL đích và đối chiếu SHA-256 số dòng + tệp):**
  ```powershell
  powershell -ExecutionPolicy Bypass -File infra/scripts/restore.ps1 -BackupDir .backups/ban-chuan -TargetDatabase thptphanvanhon_demo -Force
  ```

## Tài liệu

- [Cài đặt bản gửi nhóm trên Windows](docs/nhom/CAI-DAT-CHO-NHOM.md)
- [Phân công Trí, Khánh, Việt, Kiệt và hướng dẫn đọc hiểu chức năng](docs/nhom/PHAN-CONG-4-THANH-VIEN.md)
- [Database chatbot DEMO và cách cắm API](docs/nhom/CHATBOT-DATABASE-VA-API.md)
- [Kế hoạch M00–M13](docs/implementation/MASTER-PLAN.md)
- [Ma trận tính năng](docs/implementation/FEATURE-MATRIX.md), [kế hoạch test](docs/implementation/TEST-PLAN.md)
- [Hợp đồng M03–M11 và nghiên cứu M12](docs/implementation/)
- [Vận hành M13](docs/implementation/M13-RUNBOOK.md)
- [Báo cáo kỹ thuật 6 chương](docs/handover/BAO-CAO-KY-THUAT.md)
- [Kịch bản demo 10 bước](docs/handover/DEMO-10-BUOC.md)

Docker đang tạm hoãn theo yêu cầu. Chưa commit/push/publish mã nguồn.
