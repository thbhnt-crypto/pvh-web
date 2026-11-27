# Cổng trường và thư viện số THPT Phan Văn Hớn — bản local

Thư mục làm việc: **`D:\Đồ án chuyên ngành\pvh-web\phan-van-hon-local`**.

Đây là bản nguồn để phát triển tiếp cả giao diện và backend: web chính, thư viện, API, tài khoản, phiếu mượn, tiến độ đọc và dữ liệu SQLite. Không kèm dự án xuất bản Site. Bản sao được tạo ngày **27/11/2026**, từ hai thư mục nguồn local đang có; các thư mục cũ được giữ nguyên.

## Chạy dự án

1. Mở `start.cmd` ngay trong thư mục này.
2. Web chính: [http://127.0.0.1:8800/](http://127.0.0.1:8800/).
3. Thư viện: [http://127.0.0.1:8800/thu-vien-so/](http://127.0.0.1:8800/thu-vien-so/).
4. Giữ cửa sổ chạy mở; bấm **Ctrl+C** để dừng hai máy chủ của bản này.

Các URL trên hoạt động sau khi khởi động chương trình trên máy. Cổng 8800 và 5180 được chọn để tránh nhầm với bản cũ ở 8796/5173. Đừng dùng URL cũ để kiểm tra thay đổi trong thư mục này.

`start.cmd` ưu tiên Python trong `.venv`, sau đó dùng Python sẵn trên máy tại `D:\DICH\re-toolkit\runtimes\python\Scripts\python.exe`. Nếu chuyển sang máy khác, cài Python 3.12 và Node.js 24 trở lên, chạy `setup.cmd` để tạo môi trường Python rồi chạy `start.cmd`. Môi trường hiện kiểm tra: Node.js 25.3.0, Python 3.12.8.

## Mã nguồn nằm ở đâu?

```text
phan-van-hon-local/
├── start.cmd                  Khởi động chung
├── setup.cmd                  Tạo môi trường Python khi cần
├── requirements.txt           Thư viện Python phục vụ ứng dụng
├── scripts/run_local.py       Build và chạy hai backend, quản lý tiến trình
├── web-chinh/                 Cổng trường: frontend + backend JavaScript
│   ├── public/                HTML, CSS, JS, ảnh và dữ liệu dự phòng
│   ├── worker/                API cổng trường, tin tức và xử lý dữ liệu
│   ├── scripts/               Build, Node preview và cầu nối thư viện
│   ├── drizzle/               SQL khởi tạo dữ liệu local
│   └── .local/questions.sqlite Cơ sở dữ liệu cổng trường
├── thu-vien-so/               Thư viện: frontend + backend Python
│   ├── server.py              HTTP server và định tuyến
│   ├── library_*.py           Tài khoản, mượn/đọc, nội dung và nguồn sách
│   ├── school_content.py      Nội dung và banner thư viện
│   ├── news_source.py         Nguồn tin và cache
│   ├── public/                Giao diện, ảnh, font, JS và CSS
│   ├── data/                  Danh mục, template, cache và library.sqlite
│   ├── scripts/               Công cụ thu thập dữ liệu và kiểm tra
│   └── vendor/                Thư viện công cụ được giữ từ bản nguồn
└── docs/                      Tài liệu frontend, backend và kiểm tra
```

- [Mô tả frontend](docs/FRONTEND.md)
- [Mô tả backend và dữ liệu](docs/BACKEND.md)
- [Ghi chú bản local và việc còn cần kiểm tra](docs/GHI_CHU_BAN_LOCAL.md)
- [Biên bản sao chép nguồn](docs/SAO_CHEP_NGUON.json)
- [Kết quả kiểm tra khởi động](docs/KIEM_TRA_KHOI_DONG.json)
- [Đối chiếu tệp giao diện và dữ liệu](docs/KIEM_TRA_TACH_THU_MUC.json)

## Khi phát triển tiếp

Sửa mã trong `web-chinh/` và `thu-vien-so/`. Sau khi sửa, dừng cửa sổ chạy rồi mở lại `start.cmd`; launcher sẽ build lại frontend cổng trường. `web-chinh/dist/` là kết quả build, không dùng làm nơi sửa mã gốc.

Hai cơ sở dữ liệu đã được sao chép bằng SQLite Backup API và kiểm tra `quick_check`. Từ thời điểm tách thư mục, dữ liệu tại đây phát triển độc lập với dữ liệu ở hai thư mục cũ. Khi sao lưu dự án, giữ cả mã nguồn và hai file SQLite; không chỉ sao chép HTML/CSS.

Nguồn sách và tin tức ngoài hệ thống cần Internet. Dự án có cache nhưng không tải sẵn toàn bộ sách. Việc gom thư mục và kiểm tra khởi động không phải xác nhận toàn bộ giao diện hoặc nghiệp vụ đã hết lỗi.
