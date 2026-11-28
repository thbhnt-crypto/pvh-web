# Báo cáo Nghiệm thu NT-6 Phần A — Ảnh & Video Minh chứng Toàn bộ KH5 + KH6 + QC-07

- **Người thực hiện:** AGY (Frontend & E2E Engineer)
- **Nhánh:** `agy/work` (đồng bộ từ `master@8f516be`, đã gộp trước `68fcb60` rà trích dẫn TT15/2026 & TT89/2026)
- **Môi trường chạy thật:** Bản chính `http://127.0.0.1:5173 → http://127.0.0.1:8080` (PostgreSQL Flyway **V1–V49**, dữ liệu sạch `demo_school_*`, 51/51 DL)
- **Chế độ chạy:** 1 luồng tuần tự (`--project=msedge-desktop --workers=1`), **0 rác CSDL demo** sau teardown

---

## 1. Kết quả chạy lại toàn bộ E2E KH5 + KH6 (chụp `evidence()` chuẩn `1440` + `390`)

### Đợt 1 — 8 kịch bản KH5 (`28/28 ĐẠT`, 0 lỗi, 1 ca bỏ qua có điều kiện không khóa API; `3,5 phút`)
| Kịch bản | Phân hệ | Kết quả | Minh chứng `1440` & `390` |
|---|---|---|---|
| `pvh-m7-excel.spec.ts` | `XX` (Xuất/Nhập Excel) | **3/3 ĐẠT** | Đủ `1440` + `390` (`UI-07`) |
| `pvh-mai-assistant.spec.ts` | `AI` (Trợ lý AI 3 tầng) | **3/3 ĐẠT** (+ `AI-06` đã lưu) | Đủ `1440` + `390` (`UI-08`) |
| `pvh-m8-sodaubai.spec.ts` | `SDB` (Sổ đầu bài & LBG) | **5/5 ĐẠT** | Đủ `1440` + `390` (`SDB-05`) |
| `pvh-m8-kythi.spec.ts` | `KTT` (Kỳ thi tập trung) | **4/4 ĐẠT** | Đủ `1440` + `390` (`KTT-05`) |
| `pvh-m9-yte.spec.ts` | `YT` (Y tế học đường) | **3/3 ĐẠT** | Đủ `1440` + `390` (`YT-04`) |
| `pvh-m9-khoanthu.spec.ts` | `KTHU` (Khoản thu NQ 217) | **3/3 ĐẠT** | Đủ `1440` + `390` (`KTHU-05`) |
| `pvh-m9-csvc.spec.ts` | `CSVC` (Cơ sở vật chất) | **4/4 ĐẠT** | Đủ `1440` + `390` (`CSVC-05`) |
| `pvh-m9-thongbao.spec.ts` | `TBPH` (Thông báo đa kênh) | **3/3 ĐẠT** | Đủ `1440` + `390` (`TBPH-04`) |

### Đợt 2 — 6 kịch bản KH6 (`22/22 ĐẠT`, 0 lỗi; `2,6 phút`)
| Kịch bản | Phân hệ | Kết quả | Minh chứng `1440` & `390` |
|---|---|---|---|
| `pvh-m10-tuyensinh.spec.ts` | `TS` (Tuyển sinh lớp 10) | **4/4 ĐẠT** | Đủ `1440` + `390` (`TS-09`, `TS-08`) |
| `pvh-m10-ketchuyen.spec.ts` | `KC` (Kết chuyển năm học — chỉ xem trước) | **3/3 ĐẠT** | Đủ `1440` + `390` (`KC-01`) |
| `pvh-m11-kiemtralai.spec.ts` | `KTL` (Kiểm tra lại & RL hè) | **3/3 ĐẠT** | Đủ `1440` + `390` (`KTL-04`) |
| `pvh-m11-totnghiep.spec.ts` | `TN` (Thi tốt nghiệp THPT) | **4/4 ĐẠT** | Đủ `1440` + `390` (`TN-01`, `TN-05`) |
| `pvh-m12-vanhanh-a.spec.ts` | `TD, VT, NP, HP` (M12 Phần A) | **4/4 ĐẠT** | Đủ `1440` + `390` cả 4 phân hệ |
| `pvh-m12-vanhanh-b.spec.ts` | `DG, TV2, CLB, BC` (M12 Phần B) | **4/4 ĐẠT** | Đủ `1440` + `390` cả 4 phân hệ |

**Tổng cộng E2E KH5 + KH6:** **50/50 ca ĐẠT (0 lỗi)**, **20/20 phân hệ mở rộng đủ cả `1440×900` và `390×844` (0 tràn ngang `scrollWidth <= innerWidth + 1`)**, **0 `pageerror`**, **0 request ngoài bị cấm**, **0 rác DB sau teardown**.

---

## 2. Quay bổ sung 5 Video Demo mới (`DEMO-13`..`DEMO-17` — `pvh-nt6-demo-videos.spec.ts`)
Toàn bộ 5 video quay ở chế độ **100% chỉ đọc (0 ghi CSDL)**, độ phân giải `1440×900 WebM`, có dải chú thích tiếng Việt và đăng ký vào `docs/acceptance/2026-11-28/video/DEMO-chapters.json` (tổng **17 video / 265,6 giây** cùng `DEMO-01..12`):

| Mã video | Luồng nghiệp vụ | Vai trò | Thời lượng | Dung lượng |
|---|---|---|---:|---:|
| `DEMO-13.webm` | Trợ lý AI nhà trường 3 tầng (Tầng 1 dữ liệu thật · Tầng 2 quy chế · Chặn phạm vi & tư vấn tâm lý) | Học sinh 12A1 & BGH | `17,9s` | `7,56 MB` |
| `DEMO-14.webm` | Tuyển sinh lớp 10 quy trình 6 bước (K1 công khai · 168 HS · Xếp lớp ≤45 HS theo K3 Đ16 TT15/2026 · In A4) | Khách & Giáo vụ | `28,2s` | `9,82 MB` |
| `DEMO-15.webm` | Kỳ thi tập trung (Phòng thi ≤24 HS · Sơ đồ chỗ ngồi · Phân công coi thi · Đồng bộ điểm TT22) | Giáo vụ | `16,1s` | `4,24 MB` |
| `DEMO-16.webm` | Sổ đầu bài điện tử & Lịch báo giảng (GVBM · Sổ lớp 12A1 · Bản in A4 TT15/2026 · Duyệt tuần) | GVBM Toán & Giáo vụ | `23,2s` | `6,79 MB` |
| `DEMO-17.webm` | Kết chuyển năm học mới (**Chỉ xem trước**: tiền kiểm · Chạy thử 0 ghi DB · Lịch sử các năm) | Hiệu trưởng | `16,3s` | `5,34 MB` |

---

## 3. Cập nhật `manifest.json`, `gallery.html`, `ui-matrix.md` & Kiểm tra toàn vẹn
- Công cụ chuẩn hóa tự động: `frontend/scripts/update-nt6-ui-matrix.mjs` & `frontend/scripts/rebuild-nt6-gallery.mjs`.
- **Tổng ảnh minh chứng hợp nhất:** **607 ảnh** (`490` ảnh máy tính `1440×900` + `117` ảnh di động `390×844`) trên **19 thư mục phân hệ** (`BC, CT, DD, DN, DT, HC, HS, HT, HV, KT, ND, NH, QT, TB, TBA, TC, TK, TV, UI`).
- **Kiểm tra toàn vẹn tự động (`rebuild-nt6-gallery.mjs` + Edge Headless DOM):**
  - `missingEntries`: **0** · `orphanPngs`: **0** · `missingVideos`: **0**.
  - `totalMatrixLinks`: **378** · `brokenMatrixLinks`: **0** · `datWithoutEvidence` (ô ĐẠT trống ảnh): **0**.
  - `missingDesktop` (KH5+KH6): **0/20** · `missingMobile` (KH5+KH6): **0/20**.
  - Render DOM thật của `docs/acceptance/2026-11-28/gallery.html` trong Edge Headless: `607` thẻ ảnh, `17` khung `<video>`, `0` lỗi console/pageerror, `0` chuỗi `TT32` cũ.
  - Kiểm tra tuyến `http://127.0.0.1:5173/nghiem-thu/`: **HTTP 200 OK** (sẽ phục vụ ngay bản 607 ảnh + 17 video ngay khi AGY-BE gộp vào `master`).

---

## 4. Sửa bổ sung QC-07 (`Nghị định 81/2021/NĐ-CP` → `Nghị định 238/2025/NĐ-CP`)
- Đã cập nhật toàn bộ 4 vị trí còn sót tại `frontend/src/features/khoan-thu/FeeCatalogAndExemptionPanel.tsx` (dòng 87) và `frontend/src/features/khoan-thu/fixtures.ts` (dòng 173, 221, 234).
- Kiểm chứng: `git grep -n -E '32/2020|TT32|Thông tư 32|81/2021' frontend/src/ frontend/e2e/` → **0 kết quả**; `oxlint` **0 cảnh báo, 0 lỗi**; `npm run build` **ĐẠT** (`3.777` modules); `vitest run src/features/khoan-thu/khoanThu.test.tsx` **5/5 ĐẠT**.
