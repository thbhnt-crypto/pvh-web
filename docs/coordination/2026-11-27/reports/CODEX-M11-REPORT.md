# CODEX-M11 — Kiểm tra lại, rèn luyện hè và xét tốt nghiệp THPT

Backend và seed trên `codex/work` tại `eb76268`. Hợp đồng được gửi lúc 17:44:54 ngày 28/11/2026. [Hợp đồng API](../contracts/KTL-TOTNGHIEP-API.md) · [Phạm vi được giao](../tasks/CODEX-M11.md).

Trạng thái: DONE, chờ Claude kiểm tra độc lập và tích hợp.

## Nghiệp vụ đã bàn giao

- **Kiểm tra lại và rèn luyện hè.** Danh sách sinh từ tổng kết đã khóa. Giáo vụ xếp lịch từng môn. GVCN ghi kết quả rèn luyện và xác nhận từ gia đình. GV bộ môn nhập điểm theo phân công. BGH chạy thử và chốt kết quả sau hè. Điểm hoặc nhận xét đánh giá lại thay kết quả năm của môn tương ứng. Bản trước/sau, lý do và revision mới được lưu cùng học bạ. Hook duy nhất trong `Tt22GradingService.recomputeStudentAggregates` giữ kết quả năm đã xét lại khi ký học bạ.
- **Đăng ký thi và tốt nghiệp.** HS lớp 12 đăng ký Toán, Ngữ văn và đúng hai môn tự chọn khác nhau. Giáo vụ kiểm hồ sơ, điều kiện học vụ và xuất danh sách XLSX. Sau kỳ thi, điểm mô phỏng được đối chiếu với học bạ và quy tắc xét tốt nghiệp. BGH ghi nhận quyết định đã phê duyệt, cùng quan hệ `year_rollover_graduations` mà M10 đọc. Endpoint M10 giữ nguyên hợp đồng và chặn thay thế một quyết định M11 đã chốt. HTML in dành cho người đã được công nhận và có nhãn mô phỏng.
- **Reset M10.** Xác định phạm vi bằng đợt `M10-2027`, năm mô phỏng và các liên kết giữa hồ sơ, lớp, tài khoản. Gỡ tài khoản, ghi danh, lựa chọn môn, token, phiên và thư của đợt trước khi seed mở lại đợt. Thư mới gắn ID hàng đợi vào đợt ngay trong giao dịch. Với thư từng được tạo trước migration, reset đối chiếu địa chỉ có miền mô phỏng, loại thư và cửa sổ gửi của chính đợt. Thư ngoài phạm vi được giữ.

## Bảng endpoint

Đường dẫn dùng tiền tố `/api/v1`. Các thao tác ghi yêu cầu CSRF. Phân quyền áp dụng cả vai trò và phạm vi hồ sơ.

| Nhóm | Đường dẫn | Thao tác |
|---|---|---|
| Hồ sơ hè | `GET /retest/years/{yearId}/cases`, `POST .../cases/generate`, `GET .../cases/{studentId}` | Sinh danh sách từ tổng kết khóa, xem trong phạm vi |
| Lịch và kết quả hè | `GET .../schedule`, `PUT .../cases/{studentId}/subjects/{subjectId}/schedule`, `PUT .../subjects/{subjectId}/result`, `PUT .../cases/{studentId}/summer-training` | Giáo vụ xếp lịch, GV theo phân công nhập kết quả |
| Xét lại | `POST .../cases/{studentId}/review-preview`, `POST .../finalize`, `GET .../revisions` | Chạy thử, BGH xác nhận, đọc lịch sử revisions |
| Kỳ thi và danh sách | `GET, POST /graduation/exams`, `POST .../exams/{id}/candidates/generate`, `GET .../exams/{id}/candidates`, `GET .../exams/{id}/candidates/{studentId}` | Tạo kỳ thi và lấy hồ sơ theo phạm vi |
| Tra cứu kỳ thi của HS | `GET /graduation/my-registrations` | HS đọc riêng các kỳ thi và đăng ký của mình |
| Đăng ký, xác nhận | `PUT .../exams/{id}/candidates/{studentId}/registration`, `POST .../verify`, `GET .../exams/{id}/export.xlsx` | Chọn môn, kiểm hồ sơ, xuất danh sách đủ điều kiện |
| Điểm và quyết định | `PUT .../exams/{id}/candidates/{studentId}/result`, `POST .../exams/{id}/decisions`, `GET .../certificate.html` | Nhập điểm, ghi nhận quyết định, in mẫu minh họa |

## Dữ liệu demo và nghiệm thu

| Nội dung | Kết quả |
|---|---|
| Khóa kiểm tra lại đúng diện | 24 HS, gồm 13 năm 2024–2025 và 11 năm 2025–2026 |
| Rèn luyện hè minh họa | 2 HS năm 2025–2026, tổng kết gốc vẫn là kết quả cuối |
| Khóa thi 2026 | 168 hồ sơ mô phỏng có điểm và quyết định, với 168 đối chiếu lớp 10 trước năm seed |
| Khóa thi 2027 | 168 HS, gồm 24 chưa đăng ký, 108 đã đăng ký và 36 đã xác nhận hồ sơ |
| Test tích hợp | 352/352, 0 lỗi, 0 bỏ qua. KTL-01–04 và TN-01–05 đều đạt. [Maven live](../evidence/CODEX-M11/maven-live.txt). |
| Seed và checksum | Hai lượt cùng checksum. 20/20 DL gốc, 7/7 DL-M10, 8/8 DL-M11. SHA-256 M11 18a554e4f4b9990fb46dd405d2f95f9735a66eaf8a10fe034578ef5db08c4eb1. [Lượt 1](../evidence/CODEX-M11/m11-seed1-verify_m11.json) · [Lượt 2](../evidence/CODEX-M11/m11-seed2-verify_m11.json) · [Verify CLI](../evidence/CODEX-M11/m11-verify-cli.json). |
| Reset đợt đã hoàn tất | Đã nạp 180 hồ sơ, công bố 4 HS vào 4 lớp, theo dõi 184 thư. Reset dọn đợt thử và các thư liên quan, mở lại đợt và giữ đủ 168 hồ sơ lịch sử. [Minh chứng](../evidence/CODEX-M11/m10-complete-reset.txt). |
| Bản chính | Mã HTTP khi bàn giao: 5173 (200), 8080 (200). Toàn bộ thao tác test, seed và reset dùng DB riêng của Codex. |

## Căn cứ và giới hạn

- Điều 12–14 Thông tư 22/2021 là căn cứ cho hoàn thành chương trình, rèn luyện hè và đánh giá lại môn học. Điều 18–19 của TT89/2026 cập nhật Điều 13–14 từ 01/12/2026. Quyết định dùng tổng kết và dữ liệu điểm đã có, ghi rõ phần minh họa của khóa cũ. [TT22/2021](https://vanban.chinhphu.vn/?docid=203926&pageid=27160) · [TT89/2026](https://chinhphu.vn/?docid=220070&pageid=27160&typegroupid=6).
- Các Điều 3, 19–20, 44–45 và 47 là căn cứ môn thi, điều kiện, đăng ký và quyết định công nhận. Điểm học bạ theo trọng số 1:2:3, điều kiện thông thường có điểm từng môn trên 1 và điểm xét từ 5. Ngoại ngữ có thể khác môn Ngoại ngữ đang học. Kỳ demo cấu hình một hướng Công nghệ phù hợp lớp học. [VBHN 02/VBHN-BGDĐT](https://xdcs.cdnchinhphu.vn/446259493575335936/2026/4/19/quy-che-vbhn-quy-che-thi-tnthpt-1c6bd-17765781650682026291880.pdf).
- HTML in là mẫu mô phỏng. Khoản 2 Điều 11 quy định mẫu thực tế thuộc Giám đốc Sở GDĐT. XLSX dùng đối chiếu hồ sơ trong demo, chưa xác nhận định dạng tải lên cổng Sở. Đặc cách, miễn hoặc bảo lưu điểm, thí sinh tự do và chuyển dữ liệu trực tiếp sang Sở nằm ngoài luồng thi mô phỏng này. [TT10/2026](https://vqa.moet.gov.vn/uploads/news/2026_03/10_2026_tt_bgddt.signed.pdf).
- Học sinh lớp 12 đã hoàn thành chương trình mà quyết định tốt nghiệp âm tính vẫn được ghi đúng trạng thái tại M11. M10 giữ hồ sơ đó để xử lý trước khi kết chuyển thay vì ghi nhận tốt nghiệp.
- M11 dùng migration tên tạm `V902__retest_summer.sql` và `V903__graduation_exam.sql`, seed/reset/verify riêng. Worktree lấy nền master có V38/V39 của M10 trước khi kiểm thử M11. Claude đánh số tiếp theo khi gộp.

Các ca seed lịch sử có cả điểm kiểm tra lại dưới 5 và điểm đạt. Kết quả xét cuối khớp lịch sử đã lên lớp hoặc tốt nghiệp. Ca xét lại phải ở lại được chạy trong fixture KTL.
Khi kiểm việc đồng bộ với M10, bổ sung chặn hoàn tác nếu thông tin năm đích đổi. Test KC-04 kiểm thay đổi tên năm và dữ liệu phụ thuộc. Snapshot từ phiên bản trước vẫn được kiểm tên, trạng thái hiện hành và dấu sửa đổi.
