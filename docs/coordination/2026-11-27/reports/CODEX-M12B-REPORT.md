# CODEX-M12B — Đánh giá GV, tư vấn tâm lý, CLB và báo cáo Sở

Trạng thái DONE, chờ Claude kiểm tra và tích hợp. Nhánh `codex/work`, commit `0d91467`.
Hợp đồng đã gửi lúc 18:22:43 ngày 28/11/2026 và Claude duyệt lúc 18:23:29. Migration V47/V48 theo thư chốt lúc 18:39. [Hợp đồng API](../contracts/VAN-HANH-B-API.md) · [Phiếu giao việc](../tasks/CODEX-M12B.md).

## Đã làm

| Phân hệ | Hành vi chính | Phạm vi dữ liệu |
|---|---|---|
| Đánh giá GV và BDTX | GV tự gửi phiếu, HT chốt theo tiêu chí; giữ phiên bản; ghi chương trình và tiết BDTX | GV đọc và ghi bản thân. HT quản lý toàn trường. Phiếu HT chờ cấp có thẩm quyền |
| Tư vấn tâm lý | Đặt, hủy lịch; kiểm trùng HS/người tư vấn; người phụ trách lưu hồ sơ và hoàn tất | HS thấy lịch cá nhân; GVCN thấy lịch của lớp. Hồ sơ chỉ người được phân công và HT, mỗi lượt đọc được audit |
| Câu lạc bộ | Tạo, chỉnh, đăng ký/rời, lập buổi và điểm danh theo danh sách tham gia tại buổi | Người phụ trách đúng CLB, BGH/Đoàn quản lý. GVCN chỉ xem tên CLB của học sinh lớp mình |
| Thống kê Sở | Bốn biểu tính từ dữ liệu, xuất XLSX, khóa snapshot | BGH/giáo vụ xem. BGH khóa kỳ. Xuất kỳ khóa ghi ngày chốt và giữ số liệu của snapshot |

Dữ liệu tư vấn không được đưa vào truy vấn AI hoặc hàng đợi thông báo. Test dùng nội dung đánh dấu riêng, gọi AI theo tài khoản HS và đối chiếu thông báo để kiểm phần dữ liệu này không bị trả về. Audit hồ sơ chỉ có người đọc, ID tài nguyên và trạng thái.

Mọi danh sách dùng `data.items`, `data.summary`, `meta.page/size/totalItems/totalPages`, page từ 1 và size tối đa 100. Mã trạng thái đi cùng nhãn tiếng Việt. Các thao tác cần kiểm phiên bản trả `STALE_VERSION` khi dữ liệu đã đổi.

## Endpoint

Tiền tố `/api/v1`, giữ cơ chế phiên và CSRF hiện có.

| Nhóm | Đường dẫn |
|---|---|
| Đánh giá và BDTX | GET `/staff-evaluations`; GET `/staff-evaluations/years/{yearId}/teachers/{teacherId}`; PUT `.../self-review`, `.../principal-review`; POST `.../training` |
| Tư vấn | GET, POST `/counseling/appointments`; GET `/counseling/counselors`; GET `.../appointments/{id}`; GET, PUT `.../appointments/{id}/record`; POST `.../appointments/{id}/cancel` |
| CLB | GET, POST `/clubs`; GET, PUT `/clubs/{id}`; PUT `.../membership`; POST `.../meetings`; GET, PUT `.../meetings/{meetingId}/attendance`; GET `/clubs/classes/{classId}/memberships` |
| Thống kê | GET, POST `/sdo-reports/periods`; GET `.../periods/{id}`; POST `.../periods/{id}/lock`; GET `.../periods/{id}/export.xlsx` |

## Kiểm thử và dữ liệu

- Maven live trên DB test mới tạo đạt 365/365, 0 lỗi và 0 bỏ qua. [Tóm tắt kiểm thử](../evidence/CODEX-M12B/maven-live.txt).
- 12 ca mới bao phủ DG-01..03, TV2-01..03, CLB-01..03, BC-01..03. Có ca sai quyền và phạm vi, quyền cấp trên với phiếu HT, đủ tiêu chí, BDTX trùng, lịch tư vấn trùng, audit không lưu nội dung, AI/thông báo, giới hạn thành viên, điểm danh nguyên lô và snapshot XLSX.
- Hai lượt reset/nạp có SHA-256 JSON trùng nhau cho DL gốc, M10, M11 và M12B. Tổng 47/47 kiểm tra đạt. Checksum dữ liệu M12B là 0304100487f50bc0cacf7fd110b145bf6c854a28fb1b9f29a695c908c4fac85c. [Lượt 1](../evidence/CODEX-M12B/m12b-seed1-verify_m12b.json) · [Lượt 2](../evidence/CODEX-M12B/m12b-seed2-verify_m12b.json) · [Verify CLI](../evidence/CODEX-M12B/verify-cli.json).
- Kiểm tra riêng `EXPLAIN (ANALYZE, BUFFERS)` của hàm tổng hợp bốn biểu trên dữ liệu demo đầy đủ ghi nhận 35.583 ms. Đây là số đo của truy vấn này trên DB riêng. [Minh chứng truy vấn](../evidence/CODEX-M12B/report-query-preflight.txt).
- HTTP khi bàn giao: 5173 (200), 8080 (200). Các thao tác test và seed chỉ dùng DB riêng thptphanvanhon_codex_test.

| Bảng / dữ liệu seed | Số dòng |
|---|---:|
| Phiếu giáo viên 2025–2026 đã chốt | 42 |
| Phiếu tự đánh giá HT chờ cấp trên | 1 |
| BDTX 2025–2026 và 2026–2027 | 252, gồm 126 mỗi năm |
| Lịch tư vấn | 30, gồm 24 đã tư vấn và 6 đã đặt |
| Hồ sơ tư vấn mô phỏng | 24 |
| CLB | 8 |
| Lượt thành viên đang tham gia | 250 |
| Buổi CLB và dòng điểm danh | 16 buổi, 500 dòng |
| Kỳ báo cáo | 2, gồm đầu năm 2026–2027 mở và cuối năm 2025–2026 khóa |

Tài khoản tư vấn trong seed là `demo_school_staff_0001`, có thêm vai trò `tu_van_tam_ly`. Phân công CLB dùng các tài khoản `demo_school_staff_0001` đến `demo_school_staff_0008`.

## Căn cứ và cách áp dụng

- Đánh giá lịch sử 2025–2026 dùng 5 tiêu chuẩn và 15 tiêu chí, cách xếp mức tại khoản 2 Điều 10 TT20/2018, theo chuyển tiếp khoản 2 Điều 20 TT30/2026. Từ năm 2026–2027, phiếu là bản rà soát nội bộ được nhóm theo đạo đức, đào tạo, nhiệm vụ và năng lực tại các Điều 5 và 13–15 TT30/2026, có nhóm bổ sung theo hạng. Hệ thống ghi nhãn nội bộ. Việc xác định hạng nghề nghiệp thuộc quy trình có thẩm quyền. [TT20/2018](https://congbao.chinhphu.vn/tai-ve-van-ban-so-20-2018-tt-bgddt-27411-24002?format=pdf) · [TT30/2026](https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/4/30-bgddt.pdf).
- Chỉ báo BDTX 120 tiết/năm theo khoản 2 Mục IV Chương trình tại TT17/2019. Quy chế quản lý theo TT19/2019 được sửa bởi TT17/2022. Tổng tiết dùng theo dõi tiến độ, công nhận hoàn thành BDTX còn cần kết quả và xác nhận theo quy chế. [TT17/2019](https://congbao.chinhphu.vn/tai-ve-van-ban-so-17-2019-tt-bgddt-29961-28574?format=pdf) · [Quy chế hợp nhất](https://moet.gov.vn/content/vanban/Lists/VBPQ/Attachments/1474/hnvb-quy-che-192019---172022-ttbgddt.pdf).
- Công tác tư vấn tham chiếu TT18/2025. Phạm vi quyền và audit theo thư duyệt của Claude. Các lịch, hồ sơ và nội dung seed đều mô phỏng. [TT18/2025](https://vanban.chinhphu.vn/?docid=215348&pageid=27160&typegroupid=6).
- Bốn biểu báo cáo tổng hợp nội bộ để đối chiếu, tham chiếu hệ thống chỉ tiêu TT03/2024 và chế độ báo cáo TT25/2024. Mỗi biểu có nguồn và ngày số liệu. Các lớp `DEMO-12A1/12A2` được loại vì là lớp fixture gốc. Phòng đọc từ `rooms`, thiết bị đọc trực tiếp `facility_assets` của M9. Giá trị lịch sử CSVC cần đối chiếu biên bản kiểm kê khi áp dụng thực tế. [TT03/2024](https://vanban.chinhphu.vn/?docid=209939&pageid=27160) · [TT25/2024](https://chinhphu.vn/?docid=212539&pageid=27160).

## Giới hạn bản gọn và tích hợp

- Tiêu chí được đóng gói trong code, không có màn hình cấu hình. Luồng GV tự đánh giá và HT chốt dùng ghi chú để lưu ý kiến tổ/minh chứng.
- Chỉ lưu tên minh chứng BDTX. Hoạt động CLB và quy trình trường tổ chức cần giáo viên xác nhận khi nghiệm thu.
- File Excel là bốn biểu đối chiếu nội bộ, cần xác nhận mẫu cụ thể khi chuyển qua hệ thống của Sở.
- Code mới nằm trong `modules/staffeval,counseling,clubs,sdoreports`; migration V47/V48. Seed, reset, verify ở ba file M12B. Điểm dùng chung duy nhất là danh sách seed/reset/verify trong `seed_demo_school.py`, đã giữ phần M9/M10/M11.

Nâng cấp thử schema từ V35 tới bộ migration hiện tại của M12B đã qua, giữ nguyên tám dòng đại diện ở các bảng cũ. Lượt thử có V1–V45 và V47–V48. Phiên bản tích hợp với V46 của Phần A sẽ được đối chiếu lại ở NT-6. [Minh chứng nâng cấp](../evidence/CODEX-M12B/v35-upgrade-smoke.txt).
