# Kế hoạch 4 — Kiểm thử tổng thể & tổng nghiệm thu (có ảnh minh chứng)

Cập nhật 28/11/2026. Thực hiện **sau khi hoàn thiện Kế hoạch 1–3** (hết đợt 5 trong `BOARD.md`). Kết quả của kế hoạch này là **bộ hồ sơ tổng nghiệm thu** để báo cáo người dùng và giảng viên: biên bản ĐẠT/CHƯA ĐẠT từng ca kiểm thử, ảnh minh chứng cho từng bước, danh sách lỗi và kết luận.

Liên quan: [Kế hoạch 1](KE-HOACH-1-THIET-KE-HE-THONG.md) (chức năng, phân quyền) · [Kế hoạch 2](KE-HOACH-2-THIET-KE-CSDL.md) (dữ liệu) · [Kế hoạch 3](KE-HOACH-3-NGHIEM-THU.md) (tiêu chí nghiệm thu — Kế hoạch 4 là **cách chạy và lưu bằng chứng** cho các tiêu chí đó, và mở rộng thêm thao tác thêm/sửa/xóa thủ công).

---

## 1. Mục tiêu và phạm vi

| Mục tiêu | Cách đạt |
|---|---|
| Mọi chức năng chạy đúng với **mọi vai trò** | Ma trận ca kiểm thử theo phân hệ × vai trò (mục 5) |
| Mọi đối tượng dữ liệu **thêm / xem / sửa / xóa** được đúng quyền, đúng ràng buộc | Bộ ca CRUD chuẩn áp cho từng đối tượng (mục 4) |
| Giao diện dùng được trên **máy tính và điện thoại**, không lỗi hiển thị | Kiểm thử giao diện (mục 6) |
| Dữ liệu "trường thật" **đủ, đúng, nhất quán** | Kiểm tra dữ liệu (mục 7) + `verify-demo-school.sql` |
| Bảo mật, hiệu năng, sao lưu, cài đặt | Kiểm thử phi chức năng (mục 8) |
| **Có ảnh minh chứng** cho từng bước quan trọng | Quy ước minh chứng (mục 9) + công cụ tự chụp |

**Ngoài phạm vi:** chất lượng câu trả lời AI (chưa có bộ dữ liệu được duyệt); các mục P3 nếu không làm (kỳ thi tập trung, y tế, khoản thu, cơ sở vật chất) — ghi "không áp dụng".

---

## 2. Môi trường, tài khoản, dữ liệu

- **Môi trường:** máy sạch cài theo hướng dẫn (TH-01, mục 8.5), `native-demo.ps1 -Action Start`, địa chỉ duy nhất `http://127.0.0.1:5173`. Ghi lại phiên bản Java/Node/Python/PostgreSQL, commit `master` đang kiểm.
- **Dữ liệu:** chạy script sinh dữ liệu "trường thật" (hạt giống cố định) → chạy `verify-demo-school.sql` trước khi kiểm thử. **Trước mỗi đợt kiểm thử có thêm/sửa/xóa:** sao lưu bằng `infra/scripts/backup.ps1` để khôi phục về trạng thái chuẩn.
- **Trình duyệt:** Microsoft Edge (chính), Chrome (phụ); cỡ màn hình 1440×900 và 390×844.
- **Tài khoản kiểm thử** (mật khẩu demo trong hướng dẫn cài đặt, không ghi vào báo cáo):

| Mã | Vai trò | Dùng cho |
|---|---|---|
| R-KH | Khách (chưa đăng nhập) | Trang chính, thư viện, dịch vụ công, hỏi đáp |
| R-AD | Quản trị kỹ thuật | Người dùng, phân quyền, phòng ban |
| R-HT | Hiệu trưởng | Duyệt, ký học bạ, báo cáo |
| R-PHT | Phó hiệu trưởng chuyên môn | Duyệt kế hoạch tổ, TKB |
| R-GVU | Giáo vụ | Học vụ, TKB, mở/khóa sổ |
| R-VP | Văn phòng | Hồ sơ hành chính, hỏi đáp |
| R-TT | Tổ trưởng | Tổ chuyên môn, duyệt đề |
| R-GVCN | GV chủ nhiệm | Điểm danh, rèn luyện, hồ sơ lớp |
| R-GVBM | GV bộ môn | Nhập điểm, bài tập, ra đề |
| R-THU | Thủ thư | Sách, thẻ, mượn/trả |
| R-DOAN | Bí thư Đoàn | Đoàn, thi đua |
| R-GT | Giám thị | Nề nếp, chuyên cần |
| R-HS | Học sinh | Tra cứu cá nhân, mượn sách, làm bài |
| R-PH | Phụ huynh | Xem con, xin phép |

---

## 3. Loại kiểm thử và ai làm

| Loại | Cách làm | Bên chạy | Ảnh minh chứng |
|---|---|---|---|
| **Tự động — unit/integration** | `mvnw test -DliveIntegration=true`, `npx vitest run` | Codex (backend), AGY (frontend) | Log + tóm tắt số ca |
| **Tự động — e2e trình duyệt** | Playwright (`frontend/e2e/`), Edge; mỗi bước chụp ảnh tự động | AGY | Ảnh từng bước (mục 9.2) |
| **Tự động — API & phân quyền** | Script gọi API theo từng vai trò (dò ID, sai quyền, sai version) | Codex | JSON kết quả + bảng |
| **Thủ công — thêm/sửa/xóa, nghiệp vụ** | Người kiểm làm theo kịch bản mục 4–5, chụp ảnh theo quy ước | Người dùng + AGY (hỗ trợ chụp) | Ảnh trước/sau mỗi thao tác |
| **Thủ công — giao diện** | Duyệt từng trang ở 2 cỡ màn hình, theo checklist mục 6 | AGY + người dùng | Ảnh toàn trang |
| **Dữ liệu** | `verify-demo-school.sql`, đối chiếu tính tay | Codex + Claude | Kết quả truy vấn |
| **Tổng hợp, biên bản** | Gom kết quả, lập biên bản, báo cáo | Claude | Báo cáo + thư viện ảnh |

---

## 4. Bộ ca CRUD chuẩn (áp cho từng đối tượng dữ liệu)

Mỗi đối tượng ở mục 4.2 chạy đủ các ca sau (thay `<ĐT>` bằng mã đối tượng, ví dụ `HSO` = hồ sơ HS):

| Mã ca | Thao tác | Kết quả mong đợi | Ảnh |
|---|---|---|---|
| `<ĐT>-C1` | **Thêm** hợp lệ | Lưu thành công, có trong danh sách, F5 vẫn còn, có `audit_logs` | Biểu mẫu đã điền · thông báo thành công · danh sách sau khi thêm |
| `<ĐT>-C2` | Thêm **thiếu trường bắt buộc / sai định dạng** | Bị chặn, báo lỗi đúng trường, không lưu | Biểu mẫu báo lỗi |
| `<ĐT>-C3` | Thêm **trùng khóa** (mã, email, ISBN…) | Bị từ chối, thông báo rõ | Thông báo lỗi |
| `<ĐT>-R1` | **Xem** danh sách: tìm kiếm, lọc, sắp xếp, phân trang | Kết quả đúng, đếm đúng | Danh sách có bộ lọc |
| `<ĐT>-R2` | **Xem** chi tiết | Đủ trường, đúng dữ liệu | Trang chi tiết |
| `<ĐT>-U1` | **Sửa** hợp lệ | Lưu, hiển thị giá trị mới, `version` tăng, có audit | Trước · sau |
| `<ĐT>-U2` | Sửa **xung đột** (2 tab cùng sửa) | Tab thứ hai bị từ chối (409), không mất dữ liệu | Thông báo xung đột |
| `<ĐT>-D1` | **Xóa / thu hồi / thanh lý** | Đúng kiểu xóa theo thiết kế (xóa mềm nếu có lịch sử), không còn hiện ở chỗ công khai | Hộp xác nhận · danh sách sau xóa |
| `<ĐT>-D2` | Xóa đối tượng **đang được tham chiếu** | Bị chặn hoặc xóa mềm, báo rõ | Thông báo |
| `<ĐT>-P1` | Thao tác bằng **vai trò không có quyền** (giao diện) | Không thấy nút / menu | Ảnh giao diện vai trò đó |
| `<ĐT>-P2` | Gọi **thẳng API** bằng vai trò không có quyền | 403, không lộ dữ liệu | JSON kết quả |

### 4.2 Danh sách đối tượng cần chạy bộ CRUD

| Mã | Đối tượng | Vai trò được thêm/sửa | Kiểu xóa |
|---|---|---|---|
| USR | Tài khoản người dùng | R-AD | Vô hiệu hóa |
| ROL | Gán vai trò + phạm vi | R-AD | Thu hồi |
| DEP | Phòng ban / tổ chuyên môn | R-AD, R-HT | Không xóa khi còn thành viên |
| HSO | Hồ sơ học sinh (+ gia đình, lịch sử) | R-GVU, R-GVCN (một phần) | Chuyển trạng thái, không xóa |
| CBO | Hồ sơ cán bộ (+ quá trình công tác) | R-GVU, R-HT | Không xóa |
| NAM | Năm học, học kỳ | R-GVU | Chặn khi có dữ liệu |
| LOP | Lớp, sĩ số, nhập CSV | R-GVU | Chặn khi có HS |
| MON | Môn học, tổ hợp môn | R-GVU | Chặn khi đang dùng |
| PCG | Phân công giảng dạy | R-GVU | Xóa |
| TKB | Phiên bản TKB, tiết học (chỉnh tay) | R-GVU, duyệt R-PHT | Lưu trữ phiên bản |
| DDA | Buổi điểm danh, sửa điểm danh có lý do | R-GVCN, R-GT | Không xóa, có lịch sử |
| DPP | Đơn xin phép | R-PH, R-HS; duyệt R-GVCN | Hủy |
| COT | Cột điểm (TX/GK/CK), điểm, thi bù | R-GVBM | Yêu cầu sửa điểm khi đã khóa |
| RLU | Rèn luyện, nhận xét GVCN | R-GVCN | Sửa trước khi khóa sổ |
| HBA | Ký học bạ | R-HT | Ký lại tăng revision |
| KTH | Khen thưởng / kỷ luật | R-GVU, R-HT | Thu hồi kỷ luật |
| KHT | Kế hoạch tổ | R-TT, duyệt R-PHT | Từ chối → nháp |
| HOP | Sinh hoạt tổ, biên bản | R-TT | Hủy buổi |
| SAC | Đầu sách, bản sách | R-THU | Thanh lý (xóa mềm) |
| THE | Thẻ thư viện | R-THU | Khóa / cấp lại |
| MUO | Yêu cầu mượn, lượt mượn/trả | R-HS (yêu cầu), R-THU | Hủy yêu cầu |
| CAU | Câu hỏi ngân hàng đề | R-GVBM, duyệt R-TT | Xóa mềm |
| DEO | Đề ôn tập, giao đề cho lớp | R-GVBM | Xóa mềm |
| BTA | Bài tập, bài nộp, chấm | R-GVBM, R-HS | Thu hồi bài tập |
| QUZ | Quiz trực tiếp | R-GVBM | Kết thúc phòng |
| DOA | Hoạt động Đoàn, điểm thi đua | R-DOAN | Có lịch sử điều chỉnh |
| BAI | Bài viết, ảnh (CMS) | R-VP soạn, R-HT duyệt | Thu hồi |
| TLS | Tài liệu số (thư viện nội bộ) | R-THU | Thu hồi |
| HSC | Hồ sơ hành chính (dịch vụ công) | R-KH nộp; R-VP xử lý | Không xóa |
| HDA | Hỏi đáp trang Liên hệ | R-KH gửi; R-VP trả lời | Đánh dấu spam |
| TIN | Tin lấy tự động | Hệ thống; R-VP ẩn tin | Ẩn |
| TBA | Thông báo nội bộ | R-HT, R-GVU | Thu hồi |

---

## 5. Ca kiểm thử nghiệp vụ theo phân hệ

Mã ca `<PHÂN HỆ>-<số>`. Mỗi ca: vai trò · bước · dữ liệu · kết quả mong đợi · ảnh. Ngoài bảng dưới, mọi tiêu chí trong **Kế hoạch 3** (TH, PQ, HS, DT, TKB, TCM, TV, NHD, DL) đều là ca kiểm thử bắt buộc và dùng chung mã.

| Phân hệ | Ca chính (rút gọn) |
|---|---|
| **CT — Trang chính** | CT-01 trang chủ, slide, tin nổi bật · CT-02 10 chuyên mục có tin lấy mới (giờ cập nhật) · CT-03 bài viết + ảnh gốc + tải văn bản · CT-04 tìm kiếm (có/không kết quả) · CT-05 dịch vụ: lịch công tác, thủ tục, công khai, video · CT-06 hỏi đáp: mã chống spam đúng/sai/hết hạn, gửi quá nhiều bị chặn · CT-07 tắt mạng → hiện tin cũ "bản lưu" · CT-08 đang đăng nhập → "Xin chào…" · CT-09 đổi cỡ chữ, tiếng Anh, menu điện thoại |
| **TV — Thư viện** | TV-01..06 của KH3 · TV-07 tra cứu sách số, đọc, lưu tiến độ, tải lại vẫn giữ · TV-08 đọc SGK theo trang, phóng to · TV-09 học liệu OpenStax, PDF · TV-10 "Sách của tôi" đúng dữ liệu · TV-11 thủ thư: quầy mượn/trả, quá hạn tự chuyển · TV-12 0 yêu cầu tới dlib.vn |
| **TK — Tài khoản** | TK-01 đăng nhập đúng/sai, khóa sau N lần · TK-02 quên/đặt lại mật khẩu qua Mailpit · TK-03 bắt đổi mật khẩu lần đầu · TK-04 đăng ký phụ huynh → xác minh liên kết con · TK-05 đăng xuất, phiên hết hạn · TK-06 `?redirect=` quay đúng trang |
| **QT — Quản trị** | QT-01 CRUD USR/ROL/DEP · QT-02 admin không xem được điểm/hồ sơ học tập · QT-03 nhật ký hệ thống ghi đủ thao tác |
| **HS — Hồ sơ** | HS-01..03 KH3 · HS-04 dữ liệu nhạy cảm ẩn đúng vai trò, xem có audit · HS-05 GVBM chỉ thấy bản cơ bản · HS-06 PH chỉ thấy con đã xác minh |
| **HV — Học vụ** | HV-01 tạo năm/HK/lớp/môn/phân công · HV-02 nhập CSV 500 HS: kiểm trước, lỗi không ghi dở · HV-03 chuyển lớp giữ lịch sử |
| **DD — Chuyên cần** | DD-01 GVCN điểm danh, khóa sổ, sửa có lý do · DD-02 PH gửi đơn → GVCN duyệt → thông báo · DD-03 tổng hợp vắng có/không phép vào học bạ |
| **DT — Điểm & học bạ** | DT-01..06 KH3 · DT-07 GV ngoài phân công bị chặn nhập điểm · DT-08 yêu cầu sửa điểm sau khóa sổ, duyệt, có minh chứng · DT-09 HS/PH chỉ thấy điểm đã công bố · DT-10 xuất PDF học bạ đúng mẫu |
| **TB — TKB** | TKB-01..05 KH3 · TB-06 phiên bản HK1/HK2, công bố, HS thấy TKB mới |
| **TC — Tổ chuyên môn** | TCM-01..04 KH3 |
| **KT — Khen thưởng/kỷ luật** | KT-01 thêm khen thưởng các cấp hiện ở hồ sơ + học bạ · KT-02 kỷ luật, thu hồi |
| **NH — Ngân hàng đề** | NHD-01..06 KH3 · NH-07 làm bài hết giờ tự nộp · NH-08 HS không xem đáp án trước khi kết thúc |
| **HT — Học tập, Quiz** | HT-01 giao bài → nộp → chấm → nhận xét · HT-02 Quiz PIN, 40 HS, bảng xếp hạng |
| **DN — Đoàn, thi đua** | DN-01 hoạt động, điểm danh đoàn viên · DN-02 điểm thi đua tuần, bảng vàng |
| **ND — Nội dung (CMS)** | ND-01 soạn → gửi duyệt → công bố → thu hồi, trang chính cập nhật · ND-02 phiên bản bài viết |
| **HC — Dịch vụ công** | HC-01 khách nộp hồ sơ + tệp → nhận mã tra cứu · HC-02 tra cứu đúng/sai mã · HC-03 văn phòng xử lý, hẹn ngày |
| **TBA — Thông báo** | TBA-01 thông báo đúng người nhận (chuông + email Mailpit) · TBA-02 email không chứa điểm/dữ liệu cá nhân |
| **BC — Báo cáo BGH** | BC-01 số liệu sĩ số, chuyên cần, phổ điểm khớp truy vấn DB · BC-02 lọc theo khối/lớp/kỳ |

---

## 6. Kiểm thử giao diện (mọi trang, 2 cỡ màn hình)

Checklist cho **mỗi trang** (ghi ĐẠT/CHƯA từng dòng, chụp ảnh toàn trang 1440 và 390):
1. Trang tải không lỗi (không trắng trang, không lỗi console đỏ do mã của mình).
2. Chữ không tràn, không đè; ảnh không vỡ; không cuộn ngang ở 390px.
3. Menu: đủ mục đúng vai trò; menu điện thoại mở/đóng được.
4. Nút/biểu mẫu: nhãn rõ, bấm được, có trạng thái đang tải và thông báo lỗi dễ hiểu (tiếng Việt).
5. Bàn phím: Tab đi đúng thứ tự, Enter/Escape hoạt động ở hộp thoại, carousel có nút tạm dừng.
6. Thống nhất nhận diện: màu, logo, phông giữa trang chính – thư viện – cổng nội bộ.
7. Liên kết: không có liên kết chết (chạy công cụ dò liên kết nội bộ).
8. Đi qua lại trang chính ↔ thư viện ↔ cổng nội bộ vẫn giữ đăng nhập (TH-12).

---

## 7. Kiểm tra dữ liệu
- Chạy `verify-demo-school.sql`: DL-01..13 (KH3 mục 3) — lưu kết quả truy vấn.
- **Tính tay đối chiếu** (Excel đính kèm): 5 HS × điểm TT22 (DT-03), 3 lượt mượn trễ hạn (TV-02), 1 TKB lớp (đủ tiết/tuần).
- Sau các ca thêm/sửa/xóa: khôi phục bản sao lưu chuẩn rồi chạy lại verify → kết quả như trước (chứng minh khôi phục đúng).

## 8. Kiểm thử phi chức năng
| Mã | Nội dung | Mong đợi |
|---|---|---|
| NF-01 Hiệu năng | Học bạ, sổ điểm lớp, báo cáo BGH, tra cứu sách với dữ liệu 500 HS | < 2 giây/trang (đo 5 lần, lấy trung vị) |
| NF-02 Bảo mật | Dò ID, gọi API sai quyền, CSRF, chèn script vào ô nhập, tải tệp sai loại/quá lớn, mã hồ sơ đoán được | Bị chặn hết, ghi log |
| NF-03 Phiên | Đổi mật khẩu/quyền → phiên cũ hết hiệu lực | Đúng |
| NF-04 Sao lưu/khôi phục | `backup.ps1` → khôi phục vào DB khác → đăng nhập, xem học bạ, tải tệp | Khớp số dòng, tệp, SHA |
| NF-05 Cài đặt mới | Máy sạch: giải nén → cài → Start → seed → đăng nhập, không sửa tay | Làm được theo hướng dẫn |
| NF-06 Nguồn ngoài | Mất mạng / nguồn đổi cấu trúc | Hệ thống vẫn chạy, hiện bản lưu |
| NF-07 Trình duyệt | Edge + Chrome, 1440 + 390 | Không lỗi hiển thị |

---

## 9. Ảnh minh chứng — quy ước bắt buộc

### 9.1 Thư mục và tên file
```
docs/acceptance/<YYYY-MM-DD>/
├── index.html                 # thư viện ảnh tự sinh, mở bằng trình duyệt / in PDF
├── BIEN-BAN.md                # biên bản ĐẠT/CHƯA ĐẠT từng ca
├── LOI.md                     # danh sách lỗi
├── evidence/
│   ├── CT/  TV/  TK/  QT/  HS/  HV/  DD/  DT/  TB/  TC/  KT/  NH/  HT/  DN/  ND/  HC/  TBA/  BC/  UI/  DL/  NF/
│   │   └── <MÃ-CA>_<bước>_<vai-trò>_<cỡ>_<mô-tả>.png
│   └── video/<MÃ-CA>.webm     # ca dài (luồng nghiệp vụ)
└── logs/                      # log test, kết quả truy vấn, JSON API
```
Ví dụ: `evidence/TV/TV-01_03_R-THU_1440_giao-sach-ghi-han-tra.png`, `evidence/HSO/HSO-U1_02_R-GVCN_390_sau-khi-sua.png`.

### 9.2 Chụp tự động (Playwright)
- Mỗi test e2e gọi hàm chung `evidence(page, 'TV-01', 3, 'R-THU', 'giao-sach-ghi-han-tra')` → tự lưu đúng tên/thư mục, kèm thời điểm và URL vào `evidence/manifest.json`.
- Bật quay video cho các luồng dài; lưu trace khi ca thất bại.

### 9.3 Chụp thủ công
- Chụp **trước** và **sau** mỗi thao tác thêm/sửa/xóa; chụp **thông báo** (thành công/lỗi).
- Chụp cả cửa sổ trình duyệt có **thanh địa chỉ** (chứng minh đúng trang). Che mật khẩu/mã một lần nếu lộ.
- Đặt tên theo 9.1 rồi thả vào đúng thư mục; chạy script gom để cập nhật `manifest.json` và `index.html`.

### 9.4 Thư viện ảnh & báo cáo
- Script `infra/scripts/build-acceptance-report.mjs` (làm ở đợt nghiệm thu): đọc `manifest.json` + `BIEN-BAN.md` → sinh `index.html` theo phân hệ: mỗi ca một mục (mục tiêu, bước, kết quả, trạng thái, ảnh theo thứ tự bước, ảnh 1440/390 cạnh nhau) → in ra **PDF** để nộp.

---

## 10. Quy trình thực hiện

| Bước | Việc | Bên làm |
|---|---|---|
| 1 | Đóng băng mã nguồn (`master` @ commit X), cài máy sạch, seed, verify, sao lưu chuẩn | Claude |
| 2 | Chạy toàn bộ test tự động (unit, integration, e2e có chụp ảnh, API phân quyền) | Codex, AGY |
| 3 | Kiểm thử thủ công theo mục 4–6 theo từng vai trò, chụp ảnh | Người dùng + AGY |
| 4 | Kiểm tra dữ liệu + phi chức năng (mục 7–8) | Codex + Claude |
| 5 | Ghi lỗi vào `LOI.md` → giao sửa → **chạy lại đúng ca lỗi** + ca liên quan (kiểm thử hồi quy) | Claude giao; Codex/AGY sửa |
| 6 | Lập `BIEN-BAN.md`, sinh `index.html`/PDF, viết kết luận | Claude |
| 7 | Người dùng duyệt biên bản → báo cáo giảng viên | Người dùng |

### Mẫu ghi lỗi (`LOI.md`)
| Mã lỗi | Ca | Mức độ (Nghiêm trọng/Cao/TB/Thấp) | Mô tả + bước tái hiện | Ảnh | Bên sửa | Trạng thái | Kiểm lại |
|---|---|---|---|---|---|---|---|

### Mẫu biên bản (`BIEN-BAN.md`)
| Ca | Phân hệ | Vai trò | Kết quả | Ảnh minh chứng | Ghi chú |
|---|---|---|---|---|---|

---

## 10.1 Kiểm tra chéo Claude ↔ AGY (bắt buộc)

Hai bên kiểm tra **phần việc của nhau** và góp ý bằng văn bản, để không bên nào tự chấm phần mình làm.

| Giai đoạn | AGY kiểm phần của Claude | Claude kiểm phần của AGY |
|---|---|---|
| **Trước khi chạy** | Góp ý Kế hoạch 4: thiếu ca, ca khó tự động hóa, quy ước ảnh có dùng được không | Góp ý bộ test e2e + hàm chụp `evidence()` AGY viết: phủ đủ ca P1 chưa, tên ảnh đúng quy ước chưa |
| **Trong khi chạy** | Mở ngẫu nhiên ≥ 20% ca Claude đánh ĐẠT (dữ liệu, phân quyền, phi chức năng) → làm lại trên trình duyệt, xác nhận hoặc phản bác | Mở ngẫu nhiên ≥ 20% ca AGY đánh ĐẠT (giao diện, e2e, CRUD thủ công) → xem ảnh + làm lại, xác nhận hoặc phản bác |
| **Ảnh minh chứng** | Soát ảnh trong ca của Claude: đúng trang, đúng vai trò, có thanh địa chỉ, không lộ mật khẩu | Soát ảnh trong ca của AGY: đủ ảnh trước/sau, đúng tên, ảnh khớp kết quả ghi trong biên bản |
| **Biên bản + báo cáo** | Đọc `BIEN-BAN.md`, `index.html`/PDF do Claude lập: số liệu khớp log, không ghi ĐẠT khi thiếu ảnh | Đọc phần giao diện/so ảnh AGY viết: chỗ "khác có chủ đích" có lý do hợp lệ |

**Cách góp ý:** mỗi lượt một file `docs/acceptance/<ngày>/review/<người-kiểm>--<người-bị-kiểm>--<chủ-đề>.md`:
```markdown
Người kiểm: agy | claude
Phạm vi: <ca / tài liệu đã kiểm>
| Mã ca / mục | Nhận xét | Mức (Phải sửa / Nên sửa / Ghi nhận) | Bằng chứng (ảnh, log) |
Kết luận: Đồng ý | Đồng ý có điều kiện | Không đồng ý
```
**Xử lý:** bên bị góp ý trả lời từng dòng (đã sửa — commit/ảnh mới, hoặc giải thích vì sao giữ nguyên). Mục "Phải sửa" chưa đóng → ca đó **chưa** được tính ĐẠT. Bất đồng không tự giải quyết được → ghi vào biên bản, người dùng quyết.

## 11. Điều kiện kết thúc (tổng nghiệm thu)
- Mọi file góp ý chéo (mục 10.1) đã đóng hết mục "Phải sửa"; cả Claude và AGY ký "Đồng ý" ở biên bản cuối.
- 100% ca **P1** (KH3 mục 6 + CT, TK, QT, HS, HV, DD, DT, TB, UI, DL) ĐẠT; ca P2 chưa đạt ghi rõ lý do và hướng xử lý.
- **0 lỗi mức Nghiêm trọng/Cao** còn mở.
- Mỗi ca ĐẠT có **ít nhất 1 ảnh minh chứng** (ca CRUD: ảnh trước + sau); không có ảnh = chưa nghiệm thu.
- Test tự động: toàn bộ qua trên commit đóng băng (ghi số liệu thật, không cộng gộp unit với e2e).
- Bộ hồ sơ hoàn chỉnh: `BIEN-BAN.md`, `LOI.md`, `index.html` + PDF, video luồng chính, log.

## 12. Ước lượng khối lượng
| Hạng mục | Số ca (ước tính) |
|---|---|
| CRUD: 32 đối tượng × 11 ca | ~350 (nhiều ca tự động hóa được) |
| Nghiệp vụ theo phân hệ (mục 5) | ~90 |
| Giao diện: ~70 trang × 2 cỡ | ~140 lượt chụp |
| Dữ liệu + phi chức năng | ~25 |
Ưu tiên tự động hóa ca lặp (P1/P2 qua API, chụp e2e); phần thủ công tập trung vào luồng nghiệp vụ và thao tác thêm/sửa/xóa có ý nghĩa với người xem báo cáo.
