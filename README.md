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
