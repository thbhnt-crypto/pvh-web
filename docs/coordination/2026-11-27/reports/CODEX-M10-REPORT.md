# CODEX-M10 — Tuyển sinh lớp 10 và kết chuyển năm học

| Mục | Kết quả |
|---|---|
| Trạng thái | DONE |
| Nhánh và commit | `codex/work` · `336e557` |
| Nền tích hợp đã kiểm thử | `4acc964` |
| Hợp đồng | [TUYENSINH-KETCHUYEN-API.md](../contracts/TUYENSINH-KETCHUYEN-API.md) · gửi 16:45:25, Claude duyệt 16:49:36 giờ Việt Nam ngày 28/11/2026 |
| Cơ sở dữ liệu kiểm thử | `thptphanvanhon_codex_test` trên PostgreSQL 17 với `vector` |

## Backend

Đợt tuyển sinh tiếp nhận danh sách qua Excel có xem trước hoặc nguồn API đã cấu hình. Xác nhận ý định nhập học dùng mã ngẫu nhiên, băm trong DB và giới hạn lượt thử. Giáo vụ xử lý hồ sơ giấy, nguyện vọng và các ràng buộc xếp lớp. BGH duyệt bản xếp lớp theo phiên bản, sau đó giáo vụ hoàn tất hồ sơ, tài khoản, ghi danh và lựa chọn tổ hợp. Phụ huynh nhận thư mời có liên kết đặt mật khẩu HS một lần và dùng luồng liên kết hồ sơ hiện có. Giáo viên chủ nhiệm xem lớp đã công bố trong phạm vi được phân công.

Xếp lớp xét tổng điểm, hỗ trợ cấu hình cách phân xử khi bằng điểm, lần lượt dùng NV1 và NV2 theo chỉ tiêu. Lớp đồng nhất tổ hợp, chênh sĩ số tối đa hai và trần 45 HS. Thuật toán cân bằng giới tính, điểm và phân tán trường THCS khi bật. Ràng buộc lớp cố định, nhóm xếp chung và điều chỉnh theo lô được kiểm khi duyệt.

Kết chuyển kiểm tra khóa sổ điểm, chốt tổng kết, chữ ký học bạ ở revision cuối và quyết định công nhận tốt nghiệp lớp 12. Bản chạy thử có mã gắn dữ liệu nguồn. Xác nhận tạo năm, hai học kỳ, lớp, tổ hợp, ghi danh và phân công. Phân quyền theo lớp cho GVCN và GV bộ môn có phân công được sao sang lớp tương ứng. Trigger DB chặn ghi vào các bảng học vụ theo năm đã đóng. Hoàn tác trong ngày theo giờ Việt Nam, sau khi kiểm ảnh chụp đích và các quan hệ đã phát sinh.

## Endpoint

Các đường dẫn dưới đây có tiền tố `/api/v1`. Các phương thức thay đổi dữ liệu giữ CSRF.

| Nhóm | Endpoint | Quyền và kết quả |
|---|---|---|
| Đợt | `GET, POST /admission/campaigns`, `GET, DELETE /admission/campaigns/{id}` | Giáo vụ/BGH. Danh sách, tạo, chi tiết, xóa đợt mô phỏng chưa hoàn tất |
| Hồ sơ | `GET /admission/campaigns/{id}/applications`, `PUT .../applications/{appId}/enrollment`, `POST .../close-enrollment` | Giáo vụ/BGH. Checklist, lý do và chốt hồ sơ quá hạn |
| Nhập và đồng bộ | `GET .../import/template`, `POST .../import/preview`, `POST .../import/confirm`, `POST .../sync`, `GET .../sync-logs` | Giáo vụ/BGH. Excel M7, xác nhận theo token, nhật ký file/API |
| Công khai | `POST /public/admission/lookup`, `POST /public/admission/confirm`, `POST /public/admission/choices` | Mã tra cứu và CSRF. Trả trạng thái, hạn và chỉ tiêu, không trả nhận dạng |
| Nguyện vọng và phát mã | `PUT .../applications/{appId}/choices`, `PUT .../applications/{appId}/placement-constraints`, `POST .../lookup-notifications` | Giáo vụ/BGH |
| Xếp lớp | `POST .../placement/preview`, `GET, PUT .../placement`, `POST .../placement/approve` | Giáo vụ/BGH xem và sửa. BGH duyệt |
| Công bố | `POST .../complete`, `GET .../classes/export`, `GET /admission/my-classes` | Giáo vụ/BGH công bố và xuất Excel/HTML. GVCN xem lớp được giao |
| K1 | `GET /public/admission/news`, `POST /admission/news/sync` | Ai cũng đọc cache công khai. Giáo vụ/BGH yêu cầu cập nhật |
| Kết chuyển | `POST /rollover/preview`, `GET /rollover/runs`, `GET /rollover/runs/{id}` | Giáo vụ/BGH đọc, chạy thử, xem lịch sử |
| Xác nhận và hoàn tác | `POST /rollover/confirm`, `POST /rollover/runs/{id}/undo` | BGH thao tác theo phiên bản và hạn |
| Quyết định tốt nghiệp | `PUT /rollover/years/{sourceYearId}/graduation-decisions` | BGH ghi quyết định đã công nhận; M11 có thể dùng cùng quan hệ |

## Dữ liệu và kiểm thử

- `mvnw.cmd test -DliveIntegration=true` với `SERVER_PORT=-1` và `MAVEN_ARGS=-Dmaven.compiler.proc=full`. Lượt xác nhận cuối **340/340**, 0 lỗi, 0 bỏ qua. Một lượt trước lỗi tạm thời ở PortalNewsStoreIntegrationTest dòng 89, ngoài phạm vi M10. Ca đó đạt ở lượt xác nhận. [Tóm tắt kiểm thử](../evidence/CODEX-M10/maven-live.txt).
- TS-01..10 bao phủ Excel sai/đúng và token, mã tra cứu và deadline, năng lực tổ hợp/NV2, xếp lớp và chỉnh tay, lặp công bố, mời và xác minh liên kết PH, ghi danh, vai trò, cache K1 và tương đương file/API K2.
- KC-01..05 bao phủ chạy thử không ghi học vụ, sổ điểm/học bạ chưa chốt, lên lớp/ở lại/tốt nghiệp, sao hai học kỳ/phân công và quyền, đóng năm cũ, hoàn tác qua ảnh chụp, phụ thuộc mới, hạn và token cũ.
- K2 kiểm thử qua HTTP loopback với 180 hồ sơ. File mẫu và API cho cùng dữ liệu sau chuẩn hóa. Gọi API lần hai ghi nhận 180 trùng và không tạo thêm hồ sơ. Bật riêng cho demo bằng `ADMISSION_MOCK_ENABLED=true`.
- Đã nạp danh mục VNHSGE 17.054 câu bằng bộ nhập sẵn có rồi chạy hai lượt reset + seed với DB test riêng. Mỗi lượt đạt 18/18 DL cũ và 7/7 DL-M10. JSON kiểm tra hai lượt trùng byte. SHA-256 JSON DL cũ: 04c79afb3de409b8cba37289930c7e89f2b881e3642f87f88d067cfa3555ad4c. Checksum tổng dữ liệu M10: d1d5b3cefb174f2c01ce83d45099d5bb34e297132264817dec316c2edf33171f. [DL cũ lượt 1](../evidence/CODEX-M10/round1-verify-demo-school.json) · [DL cũ lượt 2](../evidence/CODEX-M10/round2-verify-demo-school.json) · [M10 lượt 1](../evidence/CODEX-M10/round1-verify_m10.json) · [M10 lượt 2](../evidence/CODEX-M10/round2-verify_m10.json).
- Bản chính vẫn lắng nghe tại 5173 (PID 15908), 8080 (PID 14568) với cùng PID khi bắt đầu kiểm tra. Năm học hiện hành trong DB seed có 144 sổ điểm OPEN. Toàn bộ thao tác ghi DB kiểm thử chỉ dùng thptphanvanhon_codex_test.

| Bảng hoặc dữ liệu | Số dòng seed |
|---|---:|
| Đợt tuyển sinh | 2 |
| Chỉ tiêu tổ hợp | 8 |
| Hồ sơ trúng tuyển 2026–2027 | 185 |
| Trong đó nhập học và gắn học sinh có sẵn | 168 |
| Trong đó không nhập học, có lý do | 17 |
| Lớp đã công bố | 4 lớp × 42 |
| Nhật ký nhập file mô phỏng | 1 |
| Tệp mẫu và nguồn Sở giả lập 2027–2028 | 180 dòng ở mỗi nguồn |
| Lịch sử kết chuyển mô phỏng | 2 |
| Bản tin công khai của K1 | 6 |

## Phạm vi thay đổi và tích hợp

- Backend trong `modules/admission` và `modules/rollover`, kèm hai lớp kiểm thử tương ứng.
- `V900__admission.sql` và `V901__year_rollover.sql` là số tạm. Claude đánh số nối tiếp sau các migration AGY-BE khi gộp. Trigger khóa năm chỉ có hiệu lực sau khi có bản ghi xác nhận đóng năm.
- Thay đổi dùng chung gồm ba POST công khai đã duyệt trong `SecurityConfig` và một chỗ nối trong `seed_demo_school.py`. GET tin công khai dùng allowlist GET sẵn có. Seed, reset và đối chiếu ở `seed_m10.sql`, `reset_m10.sql` và `verify_m10.sql`.
- Lịch sử 2024→2025→2026 là nhật ký mô phỏng. Năm hiện hành 2026–2027 vẫn có sổ điểm chưa khóa. Đợt thử 2027–2028 nằm trong năm riêng không hiện hành, có hai học kỳ và bốn tổ hợp. Reset từ chối đợt thử đã công bố có dữ liệu học vụ.
- K1 tự thu metadata công bố chung từ danh mục công khai đã chọn. Cache điểm chuẩn dẫn đến bảng công bố theo năm. Việc chuẩn hóa điểm NV1–NV3 theo từng trường từ PDF và nối kho tri thức AI còn để sau. Kiểm thử K1 dùng nguồn giả theo thư duyệt. Cổng gốc `hcm.edu.vn` và `ts10.hcm.edu.vn` trả thử thách trình duyệt khi kiểm tra công khai.
- K2 đã chạy với máy chủ giả lập. Kết nối tài khoản thật của Sở cần tài liệu và quyền riêng. Phân hệ tốt nghiệp/thẩm định kết quả vẫn thuộc M11. Trường hợp hoàn thành chương trình lớp 12 nhưng chưa được công nhận tốt nghiệp cần được xử lý trước kết chuyển.
- Quy tắc chênh sĩ số, cách xử lý hòa điểm, ngưỡng tuổi nhập Excel, checklist và quy trình phê duyệt là nghiệp vụ triển khai của trường, cần giáo vụ xác nhận khi nghiệm thu.

## Căn cứ

- Khung tuyển sinh THPT theo [Thông tư 30/2024/TT-BGDĐT](https://vanban.chinhphu.vn/?classid=1&docid=212363&pageid=27160&typegroupid=6) và [Kế hoạch tuyển sinh TP.HCM 2026–2027](https://f1.hcm.edu.vn/data/doc/2026/quanlychatluong/2026_3/30/20032026kehoachtuyensinhbanhanhkemkehoachsigned_303202611.pdf).
- Trần 45 HS theo khoản 3 Điều 16 Điều lệ ban hành kèm [Thông tư 32/2020/TT-BGDĐT](https://vanban.chinhphu.vn/?docid=201098&pageid=27160) trước đây và tiếp tục tại khoản 3 Điều 16 Điều lệ ban hành kèm [Thông tư 15/2026/TT-BGDĐT](https://vanban.chinhphu.vn/?classid=1&docid=217678&pageid=27160&typegroupid=6), có hiệu lực từ 10/05/2026.
- Chọn môn theo chương trình GDPT điều chỉnh tại [Thông tư 13/2022/TT-BGDĐT](https://vanban.chinhphu.vn/?docid=206343&pageid=27160). Dùng kết quả học vụ đã chốt theo Điều 12 [Thông tư 22/2021/TT-BGDĐT](https://vanban.chinhphu.vn/?docid=203926&pageid=27160). Tổng kết học tập và quyết định công nhận tốt nghiệp là hai nguồn dữ liệu khác nhau.
- Danh sách demo dùng danh tính mô phỏng. K1 giới hạn ở văn bản và tin công khai, không truy vấn theo SBD hoặc lấy điểm cá nhân. [Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15](https://vanban.chinhphu.vn/?classid=1&docid=214590&pageid=27160).
