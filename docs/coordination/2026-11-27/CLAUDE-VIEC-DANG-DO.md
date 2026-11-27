# Việc Claude đang dở — ghi chú để làm tiếp

Cập nhật 28/11/2026. Vai trò hiện tại của Claude: **điều phối + kiểm tra chất lượng** (duyệt, gộp, giữ migration/file dùng chung). Các việc dưới đây tạm hoãn để tiết kiệm quota; làm theo thứ tự ưu tiên.

## Ưu tiên 1 — CLAUDE-M2: chuyển trang chính sang backend Java, tắt Node — ✅ PHẦN API XONG 28/11
- **Tình trạng:** backend Java đã có (`/api/v1/portal/*`, CODEX-M1 gộp ở `2c256c2`, khớp 35/35). Trang chính HTML vẫn gọi `/api/*` → Node 8800.
- **Cần làm:**
  1. `frontend/vite.config.ts`: chuyển tiếp `/api/home|category|article|search|service|document|source-photo|questions…` → Java `/api/v1/portal/...` (rewrite đường dẫn, `changeOrigin` cho backend). `/thu-vien-so/api/news` → `/api/v1/portal/library-news` khi thư viện còn dùng.
  2. Đặt `app.public-base-url` = origin công khai (`http://127.0.0.1:5173`) cho POST hỏi đáp.
  3. Chạy lại `tools/parity/portal.mjs` qua cổng 5173 + chụp lại ảnh trang chính, so với `docs/baseline/2026-11-27/screens/*--portal--*`.
  4. Tin tự động chạy từ Java: kiểm `news_sync_runs` có lượt OK cho 17 nguồn.
  5. Còn lại cho Node: chỉ phục vụ file tĩnh trang chính + cầu nối `/thu-vien-so/`. Tắt hẳn Node khi file tĩnh trang chính được Vite/nginx phục vụ trực tiếp và thư viện React thay `/thu-vien-so/`.
  6. Ghi `nginx.conf` cùng quy tắc để đóng gói.
- **28/11 đã làm:** `vite.config.ts` chuyển 8 API trang chính sang `/api/v1/portal/*` (đặt `PORTAL_API=node` để quay về Node); sửa lỗi chia đường dẫn `/gioi-thieu/c/...` (trước bị React chiếm, đã chụp lại 2 ảnh bản chuẩn); `nginx.conf` cùng quy tắc; DB chính lên V24; đối chiếu qua 5173: **35/35 + 1/1 + 8/8 khớp**. **Còn lại:** Node vẫn phục vụ file tĩnh trang chính + cầu nối `/thu-vien-so/` → tắt ở CLAUDE-M5 khi thư viện React thay `/thu-vien-so/`. Nguồn `youth` (doanthanhnien.vn) Java lỗi trong khi Node lấy được → đã giao Codex.
- **Có thể giao cho AGY** nếu Claude thiếu quota (AGY đã quen proxy Vite) — chỉ cần mở quyền sửa `vite.config.ts`.

## Ưu tiên 2 — Khởi động lại frontend bản chính — ✅ XONG 28/11 (build lại toàn bộ, `/thu-vien-moi/` chạy ở 5173)
- Bản chính 5173 đang chạy `vite preview` từ trước khi thêm `/thu-vien-moi` → `/thu-vien-moi/*` ở 5173 chưa đi vào React. Cần `native-demo.ps1 -Action Stop` rồi `Start -SkipBuild` (sau khi `npm run build` trên master). Lưu ý: AGY đang dùng chung backend 8080 — báo hộp thư trước khi khởi động lại.

## Ưu tiên 3 — Kiểm tra chất lượng còn nợ
- ✅ 28/11: test backend trên master **283/283 qua** (có liveIntegration). ~~Chạy lại **toàn bộ test backend trên master** sau khi gộp CODEX-M1 (Codex báo 283 test, 0 lỗi trên nhánh của họ; chưa chạy lại trên master).~~
- `src/test/newsSection.test.tsx` chập chờn khi chạy cả bộ → đã giao AGY sửa trong AGY-M2 Phần E.
- `LoginForm` chưa đọc `?redirect=` → đã giao AGY-M2 Phần C.
- 1 test `JdbcSessionLiveIntegrationTest` hỏng khi bản chính chiếm cổng 8080 (môi trường) → chạy khi bản chính tắt, hoặc đề xuất dùng cổng ngẫu nhiên.
- `docs/baseline`: chưa có ảnh trang chi tiết sách mở và trang đọc sách cũ (script không tìm thấy liên kết) — chụp bổ sung theo mã sách nếu cần cho so sánh.

## Ưu tiên 4 — Migration cho các mốc sau (hoặc ủy quyền Codex như V25–V27)
- V28 điểm TT22 · V29 môn CT 2018 + tổ hợp · V30 TKB · V31 khen thưởng/kỷ luật · V32 tổ chuyên môn · V33 thư viện số · V34 sách giấy/thẻ/mượn · V35 ngân hàng đề (thiết kế ở KH2). Giữ đúng thứ tự số.
- Hợp đồng API cho mốc 3 (điểm/học bạ/TKB) trước khi giao song song CODEX-M3 / AGY-M3.

## Ghi nhớ cho báo cáo (Hạn chế)
- Codex báo văn bản sửa đổi TT22 (89/2026/TT-BGDĐT, hiệu lực 01/12/2026 theo Cổng Chính phủ — **cần người dùng xác minh với thầy cô**): bổ sung học bạ số/ký số và quy trình đánh giá lại hè. Đồ án giữ ký duyệt nội bộ + ngưỡng cấu hình (`grading_rules.effective_from`); ghi vào mục Hạn chế. (CODEX-M3-Q1)

## Ưu tiên 5 — Nghiệm thu cuối (CLAUDE-M6)
- Chạy toàn bộ tiêu chí KH3 (TH, PQ, HS, DT, TKB, TCM, TV, NHD, DL), `verify-demo-school.sql`, điền biên bản, cập nhật `docs/handover/BAO-CAO-KY-THUAT.md`, kịch bản demo, slide/video.

## Trạng thái các bên (28/11)
| Bên | Mốc | Trạng thái |
|---|---|---|
| Codex | CODEX-M1 | ĐÃ GỘP |
| Codex | CODEX-M2 (giai đoạn 1 backend, hồ sơ V26–V27, dữ liệu người 500 HS) | ĐÃ GIAO |
| AGY | AGY-M1 | ĐÃ GỘP |
| AGY | AGY-M2 (hồ sơ UI, menu theo vai trò, redirect, "Xin chào", e2e) | ĐÃ GIAO |
