# Kế hoạch 5 — Bổ sung phân hệ cho giống trường thật (28/11/2026)

Người dùng yêu cầu "lên danh sách, bổ sung một thể". Đi kèm KH1–KH4; cùng quy tắc: dữ liệu mô phỏng như thật (không dữ liệu người thật), phân quyền theo vai trò + phạm vi, nguồn có sẵn ưu tiên, căn cứ văn bản quy định ghi rõ, mỗi phân hệ có test + e2e + ảnh minh chứng + tiêu chí nghiệm thu.

## 1. Danh sách bổ sung

| # | Phân hệ | Làm gì (đủ dùng như trường thật) | Vai trò chính | Tiêu chí |
|---|---|---|---|---|
| ★ | **Trợ lý AI nhà trường chạy được** (bắt buộc — người dùng yêu cầu) | Luôn trả lời được không cần dịch vụ ngoài: (1) dữ liệu cá nhân theo quyền (TKB, điểm, vắng, sách mượn, lịch dạy, lớp chủ nhiệm, số liệu BGH), (2) tra cứu quy chế/bài viết đã duyệt có trích nguồn (PostgreSQL full-text khi ai-service tắt), (3) mô hình ngôn ngữ tùy chọn khi có khóa API; không lộ dữ liệu ngoài phạm vi | Mọi vai trò | AI-01..06 |
| 0 | **Nhập/xuất Excel** (đang làm, M7) | Sổ điểm (xuất + nhập có xem trước), tổng kết lớp, TKB, sách giấy, quá hạn/thống kê, DT-03 tính tay | GV, GVCN, giáo vụ, thủ thư | XX-01..06 |
| 1 | **Sổ đầu bài điện tử + lịch báo giảng** | Mỗi tiết theo TKB đã công bố: GV ghi tên bài/nội dung (theo PPCT môn), HS vắng, nhận xét + xếp loại tiết (A/B/C/D), ký xác nhận; GVCN xem sổ lớp mình; giáo vụ/BGH duyệt tuần, thống kê tiết thiếu ghi / dạy thay / dạy bù; lịch báo giảng tuần sinh từ TKB | GVBM, GVCN, giáo vụ, BGH | SDB-01..05 |
| 2 | **Kỳ thi tập trung** (giữa kỳ / cuối kỳ) | Tạo kỳ thi theo khối–môn–ngày–ca; **xếp phòng thi tự động** (≤ 24 HS/phòng, trộn lớp, số báo danh, danh sách dán phòng), **phân công coi thi** (2 GV/phòng, không coi môn mình dạy, cân bằng số buổi), sơ đồ chỗ ngồi; xuất Excel danh sách phòng/coi thi; nhập điểm thi về sổ điểm cột GK/CK (có ghi vắng → thi bù) | Giáo vụ, BGH, GV | KTT-01..05 |
| 3 | **Y tế học đường** | Hồ sơ sức khỏe HS (chiều cao, cân nặng, BMI, thị lực, bệnh mãn tính, dị ứng — dữ liệu nhạy cảm có audit), khám sức khỏe định kỳ, **sổ theo dõi lượt đến phòng y tế** (triệu chứng, xử trí, báo PH, cho về), BHYT (số thẻ giả lập, hạn), thống kê (BMI theo khối, cận thị, lượt khám); PH xem của con, GVCN xem lớp mình (không xem bệnh án chi tiết) | Y tế, GVCN, PH, BGH | YT-01..05 |
| 4 | **Khoản thu** (mô phỏng, **không** thanh toán thật) | Danh mục khoản thu theo năm học (BHYT, học phí theo quy định TP — miễn/giảm theo đối tượng, các khoản thu hộ), lập **phiếu thu** cho từng HS theo đối tượng miễn giảm, ghi nhận đã thu/chưa thu (tiền mặt/chuyển khoản — chỉ ghi nhận), công nợ theo lớp, biên lai PDF, xuất Excel; PH xem khoản phải nộp của con | Kế toán, BGH, GVCN, PH | KTHU-01..05 |
| 5 | **Cơ sở vật chất** | Danh mục phòng (đã có) + **thiết bị/tài sản** (mã, loại, phòng, tình trạng, năm đưa vào dùng), **đặt phòng/thiết bị** (phòng máy, phòng thí nghiệm, máy chiếu — kiểm trùng với TKB), **báo hỏng → giao xử lý → hoàn thành**, kiểm kê cuối năm | Văn phòng, giáo vụ, GV, BGH | CSVC-01..05 |
| 6 | **Thông báo phụ huynh đa kênh** | Tự sinh thông báo khi: điểm được công bố, HS vắng (chuyên cần), sách quá hạn, khoản thu đến hạn, lượt đến phòng y tế; gửi qua **trong hệ thống + email (Mailpit)** + **kênh SMS/Zalo giả lập** (bảng hàng đợi + nhật ký gửi, chưa nối nhà mạng); PH chọn kênh nhận; thống kê đã gửi/đã đọc | Hệ thống, PH, GVCN | TBPH-01..04 |

## 2. Không làm (ghi rõ lý do trong báo cáo)
- **Kết nối CSDL ngành / SMAS / vnEdu:** cần tài liệu API + tài khoản do Sở cấp.
- **Chữ ký số học bạ pháp lý:** cần chứng thư số + nhà cung cấp chữ ký số được công nhận; hiện là ký duyệt nội bộ có phiên bản + audit.
- **Gửi SMS/Zalo thật, thanh toán trực tuyến thật:** cần hợp đồng nhà mạng/Zalo OA/cổng thanh toán — làm kênh giả lập có nhật ký.
- **Đánh giá chất lượng trợ lý AI theo bộ 240 câu có người chấm** (KH cũ): cần người chấm được duyệt; trợ lý vẫn được làm cho chạy được và kiểm bằng ≥ 30 câu hỏi theo vai trò.

## 3. Căn cứ (đối chiếu khi làm, trích dẫn vào báo cáo)
- Sổ đầu bài, kiểm tra/đánh giá, kỳ thi: TT22/2021 (đánh giá), Điều lệ trường TT32/2020 (hồ sơ quản lý: sổ ghi đầu bài, kế hoạch dạy học), thông lệ tổ chức kiểm tra tập trung.
- Y tế: quy định công tác y tế trường học (Thông tư liên tịch 13/2016/TTLT-BYT-BGDĐT) — hồ sơ sức khỏe, sổ theo dõi.
- Khoản thu: quy định học phí/miễn giảm hiện hành của TP.HCM (chỉ mô phỏng số liệu, ghi rõ "minh họa").
- Thiết bị: thông lệ quản lý thiết bị dạy học, kiểm kê tài sản cuối năm.
Không có văn bản thì ghi "thông lệ — cần thầy cô xác nhận".

## 4. CSDL (V36+ theo thứ tự làm)
V36 nhập/xuất (nếu cần bảng phiên nhập) · V37 sổ đầu bài + báo giảng · V38 kỳ thi tập trung · V39 y tế · V40 khoản thu · V41 cơ sở vật chất · V42 thông báo đa kênh. Mỗi migration chạy an toàn trên DB đang có dữ liệu; seed mô phỏng mở rộng `seed-demo-school` (giữ tái lập checksum, verify DL mới).

## 5. Dữ liệu mô phỏng (số lượng)
Sổ đầu bài: đủ tiết đã dạy từ 05/09 đến 28/11/2026 cho 12 lớp (≈ 12 tuần × 348 tiết, có tiết dạy thay/bù, vài tiết chưa ghi để thống kê) · Kỳ thi: giữa kỳ HK1 2026–2027 đã thi (đầu tháng 11, khớp điểm GK hiện có), cuối kỳ HK1 đã lên kế hoạch (tháng 12, chưa thi) · Y tế: hồ sơ 504 HS, khám đầu năm, ~300 lượt đến phòng y tế · Khoản thu: năm 2026–2027, 504 phiếu, ~85% đã nộp, có miễn giảm · CSVC: ~400 thiết bị, ~150 lượt đặt phòng, ~40 phiếu báo hỏng · Thông báo: sinh từ các sự kiện trên, có trạng thái đã đọc.

## 6. Lộ trình
| Mốc | Bên | Nội dung | Hạn |
|---|---|---|---|
| M7 | AGY-BE + AGY | Nhập/xuất Excel + DT-03 (đang làm) | 14:30 |
| **MAI** | AGY-BE + AGY | **Trợ lý AI chạy được (ưu tiên cao nhất)** | 16:00 |
| M8 | AGY-BE + AGY | Sổ đầu bài + báo giảng; Kỳ thi tập trung | 17:30 |
| M9 | AGY-BE + AGY | Y tế; Khoản thu; Cơ sở vật chất; Thông báo đa kênh | 19:00 |
| Nghiệm thu bổ sung | Claude + kiểm tra chéo | Test, e2e, ảnh, quét vai trò, nạp lại sạch, cập nhật biên bản + báo cáo kỹ thuật | 19:30 |
Hợp đồng API mỗi mốc gửi trước trong 15 phút đầu; Claude duyệt; kiểm tra chéo AGY ↔ AGY-BE như đợt 6.
