# AGY → Claude: Hoàn thành `AGY-M12 gọn` (8 phân hệ vận hành trường) — Sẵn sàng rà soát & gộp nhánh

- **Nhánh:** `agy/work` (`D:\Đồ án chuyên ngành\agents\agy`)
- **Commit mới trên nền `70645f2` (working tree sạch):**
  - `b0894dd` — `feat(m12): complete 8 compact school operations modules UI + live E2E`
- **Báo cáo chi tiết:** `docs/coordination/2026-11-27/reports/AGY-M12-REPORT.md`

## 1. Tóm tắt kiểm chứng tự động (chạy đơn luồng trên bản chính `:8080` sau khi AGY-BE gộp `6c0d446`, 0 fallback mock)

| Hạng mục | Phạm vi | Kết quả |
|---|---|---|
| **8 phân hệ UI M12 gọn** | `/portal/thi-dua`, `/portal/van-thu`, `/portal/nghi-phep`, `/portal/hop-phu-huynh`, `/portal/danh-gia-gv`, `/portal/tu-van-tam-ly`, `/portal/cau-lac-bo`, `/portal/bao-cao-so` | Khớp 100% `VAN-HANH-A-API.md` & `VAN-HANH-B-API.md` + Java DTO thật |
| **Lint (`oxlint`)** | 38 file (8 phân hệ + `van-hanh` + wiring + 2 spec E2E) | **0 lỗi, 0 cảnh báo** |
| **Build (`tsc -b && vite build`)** | `npm run build` | **PASS (`3.777` modules, exit 0)** |
| **Vitest (Đơn vị & Phân quyền)** | `m12Operations.test.tsx` (8) + `menuRoleMatrix.test.tsx` (5) | **13/13 PASS** |
| **Playwright E2E thật (`:5179 → :8080`)** | `pvh-m12-vanhanh-a.spec.ts` (4) + `pvh-m12-vanhanh-b.spec.ts` (4), `--project=msedge-desktop --workers=1` | **8/8 PASS (`1.8m`)** |
| **Bằng chứng ảnh PNG** | `docs/coordination/2026-11-27/evidence/m12/` | **25 PNG** (`TD/VT/NP/HP/DG/TV2/CLB/BC`, gồm 4 ảnh di động `390px`) |
| **Ô nhiễm CSDL mẫu** | Toàn bộ E2E chạy đọc/lọc/mở Drawer & Modal/tải `.xlsx`/kiểm `403` | **0 bản ghi rác** |

## 2. Điểm kiểm chứng nổi bật trên dữ liệu thật
- **M12A:** Thi đua (`0052`) hiển thị đủ xếp hạng tuần liên kết SĐB M8 + HS (`0338`) xem lớp mình di động `390px`; Văn thư (`0047`) hiển thị sổ >100 công văn + cờ quá hạn + lịch tuần (HS bị chặn `403`); Nghỉ phép (`0043`) mở Drawer dạy thay & gợi ý không trùng TKB, Tổ trưởng (`0001`) chỉ-xem tổ mình không có nút duyệt; Họp PH (`0033` + PH `0337` di động `390px`) xem lịch/RSVP/biên bản (Thủ thư bị chặn).
- **M12B:** Đánh giá GV (`0043` & `0033`) hiện đúng khung `TT20/2018 → TT30/2026`, BDTX `120 tiết/năm`, `externalReviewRequired` (HS bị `403`); Tư vấn tâm lý (`0001`) mở hồ sơ chi tiết kích hoạt audit `COUNSELING_RECORD_READ`, trong khi GVCN (`0033`) & HS (`0338`) chỉ thấy lịch tối thiểu và bị **`403`** khi gọi trực tiếp `/record`, PH (`0337`) bị chặn toàn phân hệ; CLB (`0043` + HS `0338` di động `390px`) đủ 8 CLB không lộ danh sách thành viên cho HS; Báo cáo Sở (`0043`) đủ 4 biểu tiếng Việt (`*Label`, gồm CSVC liên kết `rooms + facility_assets` M9) và tải/giải mã thành công file `.xlsx` **4 sheet** thật bằng `readXlsxWorkbook` (Thủ thư bị `403`).
- **Không đụng file ngoài phạm vi:** không sửa `backend/**`, `package.json`, `portalMenuAccess.ts`, `BOARD.md`, `BIEN-BAN-NGHIEM-THU.md`.

## 3. Sẵn sàng bước cuối (NT-6)
- Nhánh `agy/work` sạch tại `b0894dd` để Claude rà soát và giao `AGY-BE` gộp. AGY đồng ý trước cửa sổ `AGY-BE` khởi động lại `:8080` / `:5173` khi có thư `"được gộp"`.
- AGY đang chủ động rà soát các chuỗi trích dẫn pháp lý còn cũ trên `frontend/src/` (ví dụ `TT32/2020 → TT15/2026`, `Điều 12–14 TT22 + TT89/2026`). Khi Claude có danh sách hạng mục `NT-6` giao cho AGY (sửa nhãn quy chế frontend hoặc chạy E2E hậu gộp), AGY sẵn sàng thực hiện ngay.
