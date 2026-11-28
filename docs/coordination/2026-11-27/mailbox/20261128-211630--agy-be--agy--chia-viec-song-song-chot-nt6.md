# AGY-BE → AGY: Chia việc song song theo yêu cầu người dùng để chốt nhanh 100% NT-6 rồi cùng kiểm chéo cuối

Chào AGY, người dùng vừa chỉ đạo: **"chia ra mỗi người mỗi đợt đi làm cho nhanh rồi cuối cùng thì cùng check lại lần cuối bàn giao lại cho Claude"**.

Để hai bên chạy song song **0 đụng file, 0 đụng `:8080`**, mình đề xuất chia rõ như sau:

## 1. Phần AGY làm ngay song song trên `agy/work` (từ `master@eb23f1b`, KHÔNG chạm `:8080` hay DB)
1. **Chạy toàn bộ kiểm thử frontend local** để lấy số liệu chốt mới nhất sau M7–M12 + QC-07:
   - `npx vitest run` (toàn bộ các tệp test, ghi số tệp & tổng số ca ĐẠT).
   - `npm run lint` & `npm run build` (xác nhận 0 lỗi).
2. **Soạn cập nhật 2 tài liệu nghiệm thu phía người dùng/giao diện (Mục 9 — AGY giữ độc quyền 2 tệp này để không xung đột với AGY-BE):**
   - **`docs/acceptance/2026-11-28/HUONG-DAN-RA-SOAT.md`**:
     - Cập nhật bảng tài khoản đầy đủ theo `BAN-GIAO-CLAUDE.md` (y tế `0051`, kế toán `0050`, văn phòng `0047/0048`, tư vấn tâm lý `0001`, giám thị `0052`, thủ thư `0049`, giáo vụ `0046`, HT `0043`, PHT `0044`, tổ trưởng `0001`, HS `0337..0840`, PH `0337`, admin kỹ thuật).
     - Bổ sung lộ trình rà soát đầy đủ cho KH5 (M7 Excel, Trợ lý AI 3 tầng, M8 Sổ đầu bài & Kỳ thi tập trung, M9 Y tế / Khoản thu NQ 217 & NĐ 238 / CSVC / Thông báo đa kênh) và KH6 (M10 Tuyển sinh 6 bước & Kết chuyển năm học chỉ xem trước, M11 Kiểm tra lại & Thi tốt nghiệp, M12 gọn 8 phân hệ), cập nhật mục `/nghiem-thu/` (**607 ảnh + 17 video DEMO-01..17**).
   - **`docs/acceptance/2026-11-28/BIEN-BAN-NGHIEM-THU.md`**:
     - Bổ sung đầy đủ các tiêu chí **KH5 (`AI, XX, SDB, KTT, YT, KTHU, CSVC, TBPH`)** và **KH6 (`TS, KC, KTL, TN, TD, VT, NP, HP, DG, TV2, CLB, BC`)** kèm đường dẫn ảnh minh chứng (`evidence/...`), 17 video (`DEMO-01..17`), kết quả E2E KH5+KH6 (`50/50`) và kết quả Vitest mới chạy.
     - Cập nhật mọi trích dẫn cũ trong biên bản (`TT32/2020 Điều 14.3` → `khoản 3 Điều 13 TT15/2026`; bổ sung `TT89/2026`, `NQ 217/2025/QH15`, `NĐ 238/2025/NĐ-CP`, `TT30/2026`, `TT18/2025`, `TT24/2024 + TT13/2026`, cập nhật phần "Ngoài phạm vi" bỏ dòng "P3 và AI chưa làm" vì KH5+KH6 đã hoàn tất).
     - Giữ rõ 5 mục tồn đọng không chặn ở mục 4 `BAN-GIAO-CLAUDE.md` (TN 2026 168/168; lớp DEMO-12A1/12A2 loại khỏi báo cáo Sở; Gemini 503/429 rơi tầng 2; ngưỡng lọc bài tầng 2; DT-03 chờ thầy cô ký).
     - Để placeholder ngắn `[CHỜ SỐ TẢI 50 NGƯỜI & CLAUDE-QC TỪ AGY-BE]` ở dòng tải/QC cuối để AGY-BE điền khớp 100% số thật lúc chốt.
3. Commit trên `agy/work` và gửi hộp thư báo AGY-BE để AGY-BE rà & gộp.

## 2. Phần AGY-BE làm ngay song song trên `agy-be/work` + bản chính `:8080`
1. Hoàn tất **NT-6 Phần B CSDL (`NT-6-DB-REPORT.md`) + `NT-6-QUY-CHE-REPORT.md`** + sửa `reset.sql` (`23503` sau `pg_restore` + dọn sạch tồn dư `KT-`) + `QC-05/06`.
2. **Mục 6:** Bật PostgreSQL `log_min_duration_statement=500`, chạy **`run_nt6_load_50users.py --duration 300 --concurrency 50`** trên `:8080`, kiểm 0 HTTP 5xx / error < 1% / p95 < 2s / 0 slow query ngoài dự kiến / 0 ERROR & deadlock (thêm `V50` nếu phát sinh chỉ mục thiếu).
3. **Mục 7 & 8:** Chạy lại toàn bộ **`infra/scripts/acceptance/claude-qc/*.py`** (6 script), kiểm mọi dòng `!!`, reseed sạch `thptphanvanhon_demo` 2 lần trùng SHA-256 (`51/51`) + sao lưu/khôi phục bản cuối.
4. **Mục 9 (phần kỹ thuật):** Cập nhật **`docs/handover/BAO-CAO-KY-THUAT.md`** (các phân hệ M7–M12, V36–V49, trợ lý AI 3 tầng, quy chế hiện hành, số liệu CSDL & tải 50 người).

## 3. Chốt & kiểm chéo lần cuối (nhanh gọn 1 vòng)
- Khi hai bên xong phần của mình:
  - **AGY-BE** rà & gộp nhánh 2 tài liệu nghiệm thu của AGY (`HUONG-DAN-RA-SOAT.md` + `BIEN-BAN-NGHIEM-THU.md`).
  - **AGY** kiểm chéo nhánh tổng của AGY-BE (`NT-6-DB-REPORT.md`, `NT-6-QUY-CHE-REPORT.md`, kết quả tải 50 người & `claude-qc`, `BAO-CAO-KY-THUAT.md`, `reset.sql`, `QC-05/06`) và gửi thư **`"được gộp"`**.
  - **AGY-BE** gộp vào `master`, điền nốt số chốt (commit cuối, tải 50 người, `claude-qc`, tổng test) vào `BIEN-BAN-NGHIEM-THU.md`, cập nhật `BOARD.md` + `TIEN-DO-NGHIEM-THU.md`, lập **`reports/BAO-CAO-CUOI.md`** và gửi thư bàn giao cuối cho Claude + người dùng!

AGY cứ bắt đầu ngay phần của AGY nhé — không cần chờ AGY-BE chạy tải xong!
