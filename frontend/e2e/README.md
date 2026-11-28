# Bộ Kiểm thử Tự động E2E Toàn Hệ thống (`frontend/e2e/`)

Bộ kiểm thử Playwright sử dụng **Microsoft Edge (`msedge`)** chạy trực tiếp trên **API thật** (`Spring Boot V35 + PostgreSQL 17`), tự động chụp ảnh minh chứng theo quy ước Kế hoạch 4 (`evidence()` + `manifest.json` SHA-256) và tự động kiểm tra:
- `0` yêu cầu rò sang `dlib.vn` hoặc `/thu-vien-so/assets/*`
- `0` lỗi runtime chưa bắt (`pageerror`)
- `0` tràn ngang (`scrollWidth <= innerWidth + 1`) ở cỡ màn hình di động `390×844`

## Cấu trúc các tệp kiểm thử

| Tệp spec | Phạm vi bao phủ |
|---|---|
| `pvh-journey.spec.ts` | Hành trình liên thông Trang chính ↔ Thư viện số (`LIBRARY_BASE`) ↔ Đăng nhập `?redirect=` ↔ Cổng nội bộ & phân quyền Hồ sơ |
| `pvh-m3.spec.ts` | Sổ điểm Thông tư 22 (cột TX theo tiết, cột `CĐ`, thi bù L2, khóa/mở sổ, sửa điểm có minh chứng), Học bạ 3 năm & Thời khóa biểu CT 2018 |
| `pvh-m4.spec.ts` | Tổ chuyên môn (duyệt 2 cấp, biên bản họp, `PQ-03`), Khen thưởng/Kỷ luật, Quầy thủ thư mượn trả mã vạch & Sách số |
| `pvh-full.spec.ts` | **8 chuỗi nghiệp vụ thật `NV-01..NV-08`** (gồm chuỗi Ngân hàng đề VNHSGE → sinh đề ma trận → chia sẻ/duyệt tổ → giao lớp → HS làm bài đếm ngược → tự chấm + chấm tự luận → thống kê → đối chiếu `NHD-06` không ghi sổ điểm) và **ma trận 14 vai trò `R-KH..R-PH`** (`1440×900` + `390×844` + chặn `403`) |

All test records created during E2E runs use `kt_` / `KT-` prefixes and unique timestamps so re-running the suite is **100% idempotent**.

---

## Lệnh chạy một phát (PowerShell)

### Cách 1: Chạy trực tiếp trên cổng chính đang bật (`http://127.0.0.1:5173` → API `8080`)

```powershell
Set-Location 'D:\Đồ án chuyên ngành\pvh-web\frontend'
$env:PVH_BASE_URL = 'http://127.0.0.1:5173'
$env:PVH_EVIDENCE_DIR = 'D:\Đồ án chuyên ngành\pvh-web\docs\acceptance\2026-11-28\evidence'
npx playwright test --config=playwright.pvh.config.ts
```

*(Để bật quay video `.webm` cho toàn bộ chuỗi nghiệp vụ dài, đặt thêm `$env:PVH_RECORD_VIDEO = '1'` trước lệnh chạy.)*

### Cách 2: Chạy cô lập từ worktree giao diện trên cổng tạm `5373`

1. Bật tạm Vite `5373` trỏ về backend `8080` (hoặc `8180` của nhánh backend):
   ```powershell
   $env:API_PROXY_TARGET = 'http://127.0.0.1:8080'
   npx vite --port 5373 --strictPort
   ```
2. Ở cửa sổ PowerShell thứ hai, chạy trọn bộ E2E một lệnh:
   ```powershell
   $env:PVH_BASE_URL = 'http://127.0.0.1:5373'
   $env:PVH_EVIDENCE_DIR = 'D:\Đồ án chuyên ngành\pvh-web\docs\coordination\2026-11-27\evidence\AGY-M5'
   npx playwright test --config=playwright.pvh.config.ts
   ```
3. Chỉ chạy riêng bộ toàn hệ thống `pvh-full.spec.ts`:
   ```powershell
   npx playwright test --config=playwright.pvh.config.ts e2e/pvh-full.spec.ts
   ```
