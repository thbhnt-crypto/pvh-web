# Bàn giao bản web native — 12/11/2026

Theo lựa chọn của người dùng: ưu tiên chốt chức năng web; nghiên cứu chờ duyệt dữ liệu độc lập. Bản hiện tại dùng được để demo và tiếp nhận lỗi thực tế. Chưa đóng toàn bộ tiêu chí nghiệm thu của dự án.

## Mở bản đang chạy

- Web: http://127.0.0.1:5173 ; Mailpit: http://127.0.0.1:8025 .
- PostgreSQL17 + pgvector, Java21, React, Python, tệp local và Mailpit native. Session, counter, nonce và ingestion queue dùng PostgreSQL; runtime không cần Docker/Redis.
- Xem trạng thái: `powershell -File infra/scripts/native-demo.ps1 -Action Status`.
- Dừng: `powershell -File infra/scripts/native-demo.ps1 -Action Stop`. PostgreSQL và dữ liệu được giữ lại.
- Khởi động cùng AI local: `powershell -File infra/scripts/native-demo.ps1 -Action Start -SkipBuild -WithAI`. Chỉ dùng SkipBuild khi đã có JAR/dist; xem SETUP.md để cài từ source và chuẩn bị model.

Tài khoản DEMO, hướng dẫn theo vai trò và các sửa đổi nghiệp vụ trước đó: [bàn giao 11/11](WEB-BAN-GIAO-2026-11-11.md). `principal / Principal@123`, `gv_bomon / Teacher@123`, `student / Student@123`, `guardian / Guardian@123` dùng để xem bài tập/điểm tổng hợp. Không phải dữ liệu học sinh thật hoặc quy định chính thức.

## Phần chốt thêm

| Phần | Hành vi hiện tại |
| --- | --- |
| Lọc bài tập | Môn học, trạng thái bài nộp và còn hạn/quá hạn được áp dụng ở server trước phân trang và đếm tổng. Bài hủy không nằm trong bộ lọc hạn nộp. |
| Giao bài | API trả HTTP201 theo hợp đồng; danh sách người nhận được chụp tại thời điểm giao. |
| Theo dõi bài nộp | Giáo viên thấy đủ người nhận, gồm chưa nộp/đã nộp/đã chấm, bài làm, thời điểm và phản hồi. Thống kê tách đã giao/đã nộp/đã chấm. API roster không cấp cho HS/PH. |
| Hạn nộp | HS thấy đếm ngược theo giây và trạng thái hết hạn; máy chủ tiếp tục chặn bài quá hạn. |
| Thao tác tệp | CMS, thư viện, bài tập và các biểu mẫu liên quan đã có kiểm soát request đang tải/lưu; nguồn AI tải thêm từng trang100 bản. |
| AI | Tìm trích đoạn từ tài liệu local và tra cứu học tập cá nhân dùng được với LLM tắt. Ingestion HTML/PDF/DOCX, quyền lớp và thu hồi đã có bằng chứng HTTP thật ở mốc trước. |

Ở mốc chốt LMS trước R1 đã đối chiếu byte433 tệp backend/frontend source/config/assets của candidate với workspace trước khi đưa vào chạy. Các bản bổ sung R1/R2 bên dưới đối chiếu434 tệp vì có test dispatcher mới. Không thay DB hoặc uploads hiện hành. Fixture kiểm tra được tạo trong DB cài thử riêng; bản demo chính chỉ có bài tập tổng hợp được ghi rõ DEMO.

## Bổ sung thông báo và nhật ký — bản R1

- Khi một bài thuộc kênh `ANNOUNCEMENT` được xuất bản, phát sự kiện `ANNOUNCEMENT_PUBLISHED` trong cùng giao dịch; outbox hiện có gửi lời nhắc chung vào inbox và email của cán bộ/học sinh đang ACTIVE. Trước gửi kiểm lại trạng thái xuất bản, bản duyệt hiện tại, danh mục và thời điểm. Không gửi lại hàng loạt các thông báo lịch sử.
- Inbox mở đúng `/tin-tuc?article=<id>`. Bài thu hồi trả404; thông báo đã gửi chỉ giữ lời nhắc chung, không lưu bản nội dung cũ. Receipt và unique(event,recipient) giữ cơ chế chống gửi trùng hiện có. Email vẫn có ngữ nghĩa at-least-once như trước, không tuyên bố exactly-once SMTP.
- Nhật ký có nút **Chi tiết** để xem vai trò thực của tài khoản, IP kết nối và payload đã lưu. Thao tác sửa điểm được phê duyệt, điều chỉnh điểm danh, duyệt/từ chối đơn phép và thay quyền lưu dữ liệu trước/sau trong giao dịch nghiệp vụ.
- IP lấy từ kết nối đến ứng dụng, không tin tùy ý header forwarded; user agent giới hạn255 ký tự. Khi triển khai sau proxy, IP có thể là proxy. Bản ghi lịch sử thiếu IP/payload hiện đúng “Chưa ghi nhận”, không dựng dữ liệu ngược.
- BGH xem chi tiết nghiệp vụ; admin kỹ thuật thấy metadata nhưng payload học vụ bị ẩn tại API. Admin xem được payload đối tượng USER để quản trị quyền. HS/PH không được truy cập nhật ký toàn hệ thống. Payload được hiển thị bằng văn bản, không render HTML.

Kiểm tra hẹp trên DB cài thử: thông báo được duyệt thật đến53 người nhận khác nhau, số chưa đọc giảm đúng và không đọc hộ tài khoản khác; quét tiếp không nhân đôi. Một sự kiện SQL đến muộn cho bài đã thu hồi được dùng làm fixture rõ ràng và không tạo thông báo. Sửa điểm qua người đề xuất/người duyệt khác nhau, duyệt đơn, điều chỉnh điểm danh và đổi quyền đều lưu JSON trước/sau khớp SQL; API/UI giữ phân quyền payload.

| Bằng chứng R1 trong `docs/coordination/2026-11-12/` | Phạm vi |
| --- | --- |
| `C-delivery-audit-backend.log` |29 test hẹp audit/content/dispatcher/report/user/attendance/grade đạt,0 fail/error/skip. Lượt này trước bổ sung payload duyệt đơn cuối. |
| `C-delivery-audit-package-final.log` | Package cuối sau bổ sung duyệt đơn đạt; skip tests theo yêu cầu kiểm tra ngắn. |
| `C-delivery-audit-frontend.log` | TypeScript/bundle +1 ca kiểm điều hướng có nhiều assert đạt; còn warning chunk lớn. |
| `C-delivery-audit-http-R1.log` | Java/PostgreSQL thật cho thông báo/inbox/receipt/thu hồi và4 loại nhật ký; JSON/API khớp DB, quyền đúng. |
| `C-delivery-audit-ui.log` | Edge headless/API thật: modal BGH, admin ẩn dữ liệu học vụ nhưng hiện đổi quyền, inbox mở bài công khai/thu hồi. |
| `C-delivery-audit-code-match.log` |434 source/config/assets khớp candidate; lần này lấy danh sách hiện hành, gồm test dispatcher mới. |
| `C-delivery-audit-main-start.log`, `C-delivery-audit-main-status.log` | Bản R1 đưa vào runtime chính; trạng thái và hash/dist được xác nhận sau đưa vào chạy. |

Giữ log lỗi của script R0: parser kiểm tra đã xác nhận HTTP403 nhưng đọc nhầm envelope lỗi không có `data`; sửa script rồi chạy R1. Lượt khởi động isolated R1 bắt đầu khi JAR đang được đóng gói nên thất bại; build hoàn tất rồi R2 khởi động đạt. Đây không phải một full regression mới; dữ liệu kiểm tra R1 nằm ở DB cài thử riêng.

## Bổ sung báo cáo và bố cục điện thoại — bản R2

- Phổ điểm lọc theo học kỳ/lớp/môn/loại kiểm tra. Số cột, số điểm đã nhập, số điểm công bố, trung bình và biểu đồ tỷ lệ cùng dùng bộ lọc. Bốn khoảng điểm cố định `0–<5`, `5–<6.5`, `6.5–<8`, `8–10`; điểm nháp không tham gia phổ điểm hoặc trung bình công bố. Trung bình là trung bình cộng điểm thành phần, không phải trung bình môn/học bạ.
- Điểm0 vẫn hiển thị0; chưa có điểm công bố hiển thị rõ thiếu dữ liệu. Biểu đồ dùng tỷ lệ của tổng số điểm công bố theo bộ lọc, không thay số thiếu bằng0 để tạo kết quả.
- Có ô chọn ngày trong tuần cho báo cáo lịch dạy. API chuẩn hóa về Thứ Hai00:00 đến trước Thứ Hai kế tiếp theo giờ Việt Nam. Tổng hợp các lịch `TEACHING` theo thời điểm bắt đầu, số buổi và số phút đã lên lịch. Không suy ra giáo viên đã thực dạy hoặc thiếu/thừa định mức khi chưa có dữ liệu đó.
- Sửa header nội bộ khi hẹp: menu riêng trên điện thoại, tên tài khoản được rút gọn, link cổng công khai nằm trong menu tài khoản; không còn logo/sidebar chồng chữ hoặc header tràn ngang. Bộ lọc nhóm điểm xuống dòng khi màn hình nhỏ. Thanh tỷ lệ và phần trăm tách dòng để đọc được trên điện thoại.

| Bằng chứng R2 trong `docs/coordination/2026-11-12/` | Phạm vi |
| --- | --- |
| `C-report-filters-backend.log` | Package Java +3 test báo cáo/phân quyền hiện có đạt. |
| `C-report-filters-final-frontend.log` | TypeScript + bundle cuối sau chỉnh responsive/biểu đồ đạt; vẫn có warning chunk lớn. |
| `C-report-filters-http.log` | Dữ liệu thật trong DB riêng:4 cột minh họa, các biên5/6.5/8; đối chiếu kết quả với các row thô bằng tính toán độc lập. Kiểm điểm nháp,0/null, alias và quyền; biên tuần VN2 buổi/90phút, tuần sau1/45 đạt. |
| `C-report-filters-final-ui.log` | Bộ lọc thật, số lượng/thanh tỷ lệ/trung bình,0/null và chọn tuần đạt trên bundle cuối. |
| `C-report-mobile-final-ui.log` |320/390/768/1280px không tràn ngang trang báo cáo; nút tài khoản có thể dùng, drawer mở/chuyển/đóng và link cổng công khai truy cập được. |
| `C-report-filters-code-match.log`, `C-report-filters-main-start.log`, `C-report-filters-main-status.log` |434 tệp source/config/assets và JAR/dist đối chiếu candidate trước khi đưa vào chạy; kiểm health sau đó. |

Các log UI R0–R3 giữ lại lỗi locator của script với dropdown ảo hóa/animation và lớp phủ text của AntD; R4 đã đạt trước sửa responsive. Kiểm tra màn hình320px phát hiện lỗi tràn335px thật ở nhóm bộ lọc; đã sửa wrap và chạy lại đạt. Không gộp những lần này thành full suite; không chạy lại Java/Python toàn hệ thống hoặc đo tải. Các fixture điểm/lịch R2 nằm trong DB cài thử, không nhập vào dữ liệu demo chính. Video10 màn hình là mốc đầu12/11, chưa quay lại các màn hình báo cáo R2.

## Minh chứng phúc khảo và thông báo coi thi — bản R3

- V20 chỉ thêm `score_change_requests.evidence_file_id` nullable, khóa ngoại và index; không sửa V1–V19. Đề xuất cũ không có minh chứng vẫn đọc/xử lý được. Đề xuất mới có thể đính kèm một PDF/PNG/JPEG đã tải qua kho tệp local.
- Máy chủ yêu cầu minh chứng private do chính người đề xuất tải lên. Quyền tải của chủ tệp được giữ như kho tệp hiện có; BGH/giáo vụ chỉ có thêm quyền tải khi tệp đã được gắn với đề xuất. Admin kỹ thuật, HS/PH và GV không liên quan không tải được minh chứng của người khác. Tệp gắn với đề xuất được giữ sau phê duyệt để tra cứu.
- Biểu mẫu hiển thị tên tệp, có Bỏ tệp; chặn gửi/đóng khi upload hoặc gửi đang xử lý. Danh sách đề xuất và màn duyệt có link tải minh chứng; người đề xuất và người duyệt vẫn tách nhau theo quy tắc cũ. Bỏ tệp khỏi form không xóa blob đã tải.
- Lưu lịch coi thi phát `PROCTORING_ASSIGNED` cùng giao dịch, chứa version đã lưu. Dispatcher kiểm lại version, người phụ trách ACTIVE và vai trò; chỉ gửi người đang được phân công. Sự kiện phiên bản cũ đến muộn được ghi receipt mà không gửi sai người cũ. Không hồi gửi lịch sử `SCHEDULE_SAVED` cũ.
- Thông báo mở `/portal/so-diem?tab=proctoring&date=YYYY-MM-DD`, chọn đúng tab và tuần theo giờ VN; F5 giữ được. Query tab/ngày không hợp lệ dùng mặc định hợp lệ, không làm hỏng trang. Phân quyền API vẫn quyết định lịch/tệp nào đọc được; thông báo cũ chỉ chứa lời nhắc chung.

| Bằng chứng R3 trong `docs/coordination/2026-11-12/` | Phạm vi |
| --- | --- |
| `C-evidence-proctoring-backend.log` | Package +9 test hẹp minh chứng/dispatcher/công thức điểm,0 fail/error/skip. |
| `C-evidence-proctoring-final-frontend.log` | TypeScript + bundle cuối đạt; warning chunk lớn còn giữ. |
| `C-evidence-proctoring-isolated-start.log`, `C-evidence-proctoring-http.log` | V20 trên DB riêng; upload thật/owner/ACL/hash và duyệt điểm đạt; tạo/sửa phân công gửi đúng người, nhận sự kiện cũ được kiểm bằng fixture SQL rõ ràng. |
| `C-evidence-proctoring-ui.log` | UI thật tải PDF/gửi→người khác tải/duyệt; giữ request upload rồi cho chạy tiếp thật để kiểm khóa modal; inbox coi thi mở đúng tuần sau F5, ngày sai được xử lý. |
| `C-evidence-proctoring-code-match.log` |436 tệp source/config/assets khớp candidate, gồm V20 và test minh chứng mới. |
| `C-evidence-proctoring-main-start.log`, `C-evidence-proctoring-main-status.log`, `C-v20-main-preservation.log` | Đưa JAR/dist đã kiểm vào main, áp dụng V20, kiểm health và cột mới; ghi số đề xuất cũ tại thời điểm cập nhật mà không in nội dung hồ sơ. |

Mọi fixture phúc khảo/phân công R3 nằm ở DB/tệp cài thử riêng. Không chạy lại full suite/load hoặc quay lại video; đây là hai luồng mới được kiểm tra có trọng tâm. Migration mới sẽ được DB test/restore cũ nhận khi chạy Flyway lần tiếp theo; không tự đánh dấu những DB chưa mở là đã migrate.

## Hồ sơ công vụ BGH và định mức lịch dạy — bản R4

- V21 tạo hồ sơ công vụ riêng. BGH vào **Hồ sơ tài khoản → Hồ sơ công vụ BGH**, nhập tên hiển thị/chức danh/email công vụ/điện thoại công vụ/lịch tiếp, rồi chọn hiển thị hoặc ẩn. Trang Giới thiệu lấy danh sách đang công bố từ API có `no-store`; tài khoản mất vai trò BGH toàn cục hoặc không ACTIVE không được đưa ra công khai.
- API công khai chỉ trả5 trường công vụ, không trả ID tài khoản, version, email riêng hoặc số điện thoại tài khoản. Không tự lấy email/phone trong users làm dữ liệu công khai. Dữ liệu form có kiểm tra độ dài/email/phone, dùng version chống ghi đè; văn bản hiển thị bằng React text. Tên dài xuống dòng trên điện thoại. Nội dung giới thiệu tĩnh được ghi rõ là DEMO cần nhà trường xác nhận.
- V22 tạo cấu hình mục tiêu số tiết/tuần và số phút quy đổi một tiết theo GV/năm học. BGH/giáo vụ đặt hoặc bỏ cấu hình tại báo cáo **Lịch dạy theo tuần**; bảng hiện tổ/phòng ban, số buổi/phút đã lên lịch, tiết quy đổi, mục tiêu, chênh lệch và trạng thái. Các giá trị này mô tả lịch dự kiến; không thay xác nhận thực dạy hay kết luận pháp định.
- Chưa cấu hình giữ `UNCONFIGURED` và null cho tiết quy đổi/chênh lệch, không bị kết luận thiếu tiết. Không seed định mức45phút hay mục tiêu tuần mặc định. Đơn vị và mục tiêu do người quản lý nhập. So sánh dùng phút với mục tiêu×phút/tiết; hiển thị quy đổi3 chữ số để biên thiếu1 phút không bị làm tròn thành đủ.
- Bỏ cấu hình xóa giá trị nhưng tăng/giữ version trong cùng dòng, để request cũ không ghi đè sau khi bỏ rồi đặt lại. Cấu hình tách theo năm học, không lan sang năm khác. Chọn tuần ngoài năm báo cáo có thông báo lỗi rõ; có nút tải lại để xử lý dữ liệu vừa thay đổi.

| Bằng chứng R4 trong `docs/coordination/2026-11-12/` | Phạm vi |
| --- | --- |
| `C-leadership-workload-backend.log` | Package +7 test hẹp public profile/workload/report,0 fail/error/skip. |
| `C-leadership-public-final-build.log` | TypeScript + bundle cuối sau chỉnh public card/nhãn DEMO đạt; warning chunk lớn còn giữ. |
| `C-leadership-workload-http.log` | V21/V22 DB riêng; draft/publish/clear/hide, DTO public/role revoke/version; cấu hình đủ/thiếu/vượt, null, validation, quyền, năm khác, stale sau bỏ/tạo lại và SQL khớp. |
| `C-leadership-workload-ui.log` | Form BGH→guest About→ẩn, tên/liên hệ/markup text; đặt1→vượt, bỏ→chưa cài, đặt2→đủ; trang320/390px không tràn ngang. |
| `C-leadership-public-final-ui.log` | Card công khai cuối có tên dài xuống dòng và nhãn giới thiệu DEMO ở320px. |
| `C-leadership-workload-code-match.log` |446 tệp source/config/assets khớp candidate. |
| `C-leadership-workload-main-start.log`, `C-leadership-workload-main-status.log` | Đưa JAR/dist đã kiểm vào main; V21/V22, hash20 migration cũ và guest endpoint/health được xác minh. |

Fixture hồ sơ công vụ, định mức và năm học thêm chỉ nằm ở DB cài thử. Main không được tự điền hồ sơ hoặc định mức giả. Các snapshot/DB test/restore cũ chưa chạy lại sẽ nhận V21/V22 khi mở Flyway lần tới. Đây là kiểm tra hai luồng chức năng, không thay full regression hoặc đo tải.

## CSV500 và Quiz40 — bản R5

- CSV trên DB cài thử `pvh_package_demo_20261111`: lỗi ngày/trùng mã/email/CCCD gần cuối tệp trả lỗi từng dòng, không ghi một phần. Tệp hợp lệ500 dòng UTF-8/BOM/dấu phẩy/ngoặc kép/xuống dòng qua validate không ghi, apply tạo đúng500 users/students/enrollments. Tổng trước58/41/41, sau558/541/541; lớp CSV riêng có500 người, không ghép vào lớp Quiz40. Nhập lại không tạo trùng. Toàn bộ500 dòng export khớp SQL, tên bắt đầu bằng dấu `=` được thêm dấu nháy đơn để chống công thức bảng tính.
- Quiz dùng40 tài khoản đăng nhập thật, join cùng một phòng đồng thời không retry/mất người.5 câu với40 câu trả lời đồng thời mỗi lượt lưu200 dòng duy nhất,150 đáp án đúng theo mẫu biết trước; bảng kết quả của40 người khớp điểm kỳ vọng. Tham gia lại không tăng sĩ số; người ngoài lớp, đọc phòng trước khi join, đáp án lặp/sai lựa chọn/sai câu và trả lời sau hạn10 giây thật bị chặn. Trước kết thúc không trả lời giải/chỉ số đáp án đúng cho HS; sau kết thúc thấy đủ5 lời giải.
- CSV có trạng thái đang nhập, spinner và khóa đóng/Escape/bấm nền/thay lớp/thay tệp/gửi lặp khi request đang chạy. UI kiểm validate thật, giữ request apply rồi hủy có chủ ý để kiểm pending và phục hồi lỗi; không dùng lượt UI này làm bằng chứng nhập500 thật.
- Lượt HTTP đầu thiếu `notes` bắt buộc trong script; R1 sửa script và đi hết luồng. Lượt UI đầu chặn nhầm query trong khi API gửi multipart nên tạo1 hồ sơ DEMO ở DB riêng. Đã giữ lịch sử và chuyển hồ sơ đó sang `DROPPED` bằng API, đưa sĩ số lớp Quiz về40; xem log fixture. Lượt UI kế tiếp vướng tên nút có icon loading; R2 sửa locator và đạt. Main không nhận các fixture này.
- Không đổi backend/migration; backend source/JAR giữ nguyên bản R4 đã kiểm. Frontend build mới và446 source/config/assets khớp candidate trước khi đưa dist vào main; không phải khởi động lại backend.
- Script đã dùng được giữ tại `infra/scripts/accept-csv500-quiz40.py` để đọc/tái hiện khi cần, không tự chạy trong launcher. Chạy từ thư mục dự án với Python env có httpx/psycopg, đã nạp env của DB cài thử và mở dịch vụ cài thử5174. Script từ chối DB khác `pvh_package_demo_20261111`, dùng40 tài khoản DEMO và tạo lớp CSV riêng; không chạy lại trên main hoặc dùng như phép đo tải. Bản lưu thêm bước tạo thư mục kết quả `.runtime` nếu chưa có; logic kiểm tra giữ như lượt HTTP R1.

| Bằng chứng R5 trong `docs/coordination/2026-11-12/` | Phạm vi |
| --- | --- |
| `C-csv500-quiz40-http-R1.log`, `C-csv500-quiz40-result.json` | HTTP/SQL thật trên DB riêng;500 dòng và40 tài khoản, số lượng trước/sau; không đo p95 hay công suất tải. |
| `C-csv-import-frontend.log`, `C-csv-import-ui-R2.log` | TypeScript/bundle và UI pending/error/close đạt; request apply giữ/hủy có chủ ý. |
| `C-csv-import-ui-fixture.log` | Ghi rõ tác dụng phụ của harness UI lượt đầu và sửa trạng thái hồ sơ DEMO qua API; giữ lịch sử, không xóa dữ liệu. |
| `C-csv-import-code-match.log`, `C-csv-import-promotion.log`, `C-csv-import-main-check.log` | Đối chiếu source/JAR/dist, đưa frontend mới vào main và kiểm health. |
| `C-csv500-quiz40-isolated-stop.log` | Dừng dịch vụ cài thử sau kiểm tra; DB/tệp giữ riêng. |

## Tổng quan Ban giám hiệu — bản R6

- Bàn làm việc BGH có bộ chọn năm/học kỳ, tỷ lệ có mặt và các lượt chưa ghi nhận, nhóm điểm học sinh và danh sách nội dung cần duyệt. Tỷ lệ chuyên cần chỉ dùng các lượt ghi nhận trong ngày bắt đầu/kết thúc học kỳ; không cộng ô trống thành vắng. Chưa có lượt ghi nhận giữ null và hiện lời giải thích.
- Nhóm điểm tái dùng cùng SQL/công thức mô phỏng của báo cáo học sinh: trung bình môn có trọng số từ điểm đã công bố, làm tròn rồi tính trung bình các môn. Học sinh đang học nhưng chưa có điểm có nhóm riêng; điểm0 vẫn là điểm. Đây không phải xếp loại học bạ chính thức. GET `/principal/summary?termId=…` chỉ cho BGH global; các vai trò khác và principal scope lớp bị từ chối trước khi truy vấn số liệu.
- Danh sách chờ duyệt là toàn bộ nội dung `IN_REVIEW` trên toàn trường, không lọc giả theo học kỳ. Có tổng số và10 nội dung cập nhật trước; lối xem tất cả mở CMS lọc chờ BGH. Mỗi dòng mở form đúng bài, hiển thị tiêu đề/tóm tắt/nội dung trước quyết định. F5 giữ bài đang mở; đóng hoặc xử lý xong xóa tham số article. ID sai có thông báo lỗi, quyền đọc bài tiếp tục do API kiểm tra. Sau xử lý cache tổng quan được làm mới.
- Sửa tiêu đề dài của bảng vai trò cũ trên bàn làm việc để xuống dòng; bảng cuộn bên trong thay vì làm tràn trang. Trang tổng quan ở320/390px đã kiểm sau khi chờ responsive layout ổn định.

| Bằng chứng R6 trong `docs/coordination/2026-11-12/` | Phạm vi |
| --- | --- |
| `C-principal-overview-backend.log` |4 test báo cáo, gồm chặn các role/scope ngoài BGH global trước truy vấn; package đạt,0 fail/error/skip. |
| `C-principal-overview-final-frontend.log` | TypeScript/bundle cuối đạt sau khi thống nhất cách đóng link cho modal media; không đổi thêm backend. |
| `C-principal-overview-http-R1.log` |5 HS thử có điểm8/6,5/5/0/8, điểm nháp9,9 bị loại; nhóm2/1/1/1/0, kỳ khác5 chưa có điểm; chuyên cần50/100/null, báo cáo cũ cùng kết quả; ACL, queue12 và10 ID cũ nhất khớp SQL. |
| `C-principal-overview-ui-R3.log` | API thật, không mock: chọn năm/kỳ/rỗng, tỷ lệ/nhóm đúng;320/390px, mở đúng nội dung→F5→yêu cầu sửa, queue12→11; link sai được báo, không chạy script từ nội dung. |
| `C-principal-overview-code-match.log`, `C-principal-overview-main-start.log`, `C-principal-overview-main-status.log` |447 source/config/assets khớp candidate; đưa JAR/dist vào main, kiểm dịch vụ và endpoint chỉ đọc. |

Fixture chỉ ở DB cài thử riêng, năm/lớp không current. Các buổi điểm danh tương lai01/12/2026 và05/01/2027 là dữ liệu DEMO để nằm sau ngày ghi danh mới, không phải điểm danh thực tế. Lượt HTTP đầu bị quy tắc đúng của server chặn công bố khi mới nhập4/5 HS; đã sửa fixture đủ5. Lượt UI đầu tìm được lỗi tiêu đề tràn; các lượt sau chỉnh phép chờ responsive và locator trong modal, log cuối R3 đạt. Không rerun CSV500/Quiz40 hoặc full suite. Không thêm migration hay seed dữ liệu tổng quan vào main.

## Hẹn trả hồ sơ và tìm tin — bản R7

- V23 thêm hai cột ngày hẹn nullable cho hồ sơ và từng phản hồi. Cán bộ đặt/đổi/bỏ ngày hẹn ở form xử lý; version tiếp tục chặn ghi đè. Ngày hẹn mới không trước hôm nay theo giờ Việt Nam/ngày gửi; vẫn giữ được ngày hẹn cũ đã qua để xử lý hồ sơ tồn. Form khóa khi lưu, không đóng/thay dữ liệu giữa request.
- Người giữ mã tra cứu thấy cán bộ hiện hành, ngày hẹn hiện hành và lịch sử trạng thái/phản hồi/ngày hẹn. DTO public chỉ xuất các trường này cùng mã/thủ tục/ngày gửi; không trả tên/liên hệ người nộp, ID user/hồ sơ/tệp hoặc hash. Các ghi chú xử lý đã được gắn nhãn cho người nhập rằng người giữ mã sẽ thấy. Timeline không công bố mã cán bộ nội bộ. Lịch sử có mốc gửi, không giả mốc phê duyệt cũ chưa tồn tại.
- Tin công khai tô sáng từ khóa literal trong tiêu đề/tóm tắt bằng React text. Các ký tự ngoặc vuông và HTML không thành regex/markup thực thi. Tìm kiếm/danh mục/trang/bài mở lưu trong URL để F5/Back khôi phục; đóng chi tiết bỏ tham số article.3 khối tin trên trang chủ chỉ mở1 modal chi tiết, kể cả khối Văn hóa. Bộ lọc riêng từng khối có tiền tố URL riêng.
- Grid công khai co theo chiều rộng nhỏ; rút gọn nhãn nút đính kèm/tuyển sinh và tách giới hạn tệp thành dòng hướng dẫn; tra cứu xuống dòng trên điện thoại. Đã kiểm320px cho tin, thủ tục (cả kết quả có timeline) và tuyển sinh.

| Bằng chứng R7 trong `docs/coordination/2026-11-12/` | Phạm vi |
| --- | --- |
| `C-public-workflows-backend.log` |6 test AdministrativeService,0 fail/error/skip; package đạt. |
| `C-public-workflows-frontend-tests.log`, `C-public-workflows-final-build.log` |4 test tìm tin đạt, gồm literal brackets/HTML text; TypeScript/bundle cuối đạt. JSDOM có cảnh báo pseudo-element và bundle còn warning kích thước như trước. |
| `C-public-workflows-http.log` | Submit→phân công→hẹn→đổi→bỏ, snapshot lịch sử, stale409/past400 không ghi; whitelist public/no-store/no-referrer; ARTICLE/CULTURE nháp ẩn, duyệt và tìm thật. |
| `C-public-workflows-ui-R4.log` | Search literal3 match→F5→chi tiết→đóng; CULTURE trên trang chủ chỉ1 modal; ngày hẹn đã lưu ở lượt UI R3 và F5/lookup/timeline5 mốc ở R4;320px đạt. R4 không ghi lại fixture đã có ngày hẹn để tránh lặp lịch sử. |
| `C-public-workflows-main-preservation.log`, `C-public-workflows-code-match.log`, `C-public-workflows-main-status.log` | Đếm/hash dữ liệu hồ sơ cũ trước/sau, V1–V22 so với gói R6; V23,448 source/JAR/dist và health main. |

Chỉ tạo hồ sơ/bài tin DEMO R7 trên DB cài thử. Main có1 hồ sơ/2 dòng lịch sử trước cập nhật, count/hash khớp sau V23; không suy thành thử nghiệm migration khối lượng lớn. Không đưa mã tra cứu vào log/gói; file fixture có mã nằm trong `.runtime` bị loại khỏi gói. Dịch vụ đã dừng sau lần máy tắt chưa hoàn tất; PostgreSQL phục hồi thành công, launcher cài thử đầu mắc lúc nhận output của pg_ctl, đã dừng đúng shell được xác minh và chạy lại khi PG nhận kết nối. Lượt UI đầu sau đó sửa kỳ vọng3 lần tô sáng (tiêu đề chính +2 tóm tắt), tìm được lỗi nút tràn rồi sửa; lượt R3 đã lưu ngày hẹn thật nhưng locator note kỳ vọng sai, R4 kiểm lại không ghi lặp và đạt. Đây là kiểm tra luồng có thay đổi, không full regression.

Theo yêu cầu làm nhanh: chốt bản R7 và bàn giao các phần còn mở bên dưới; không tiếp tục mở thêm đợt rà soát tự chọn. Nghiên cứu vẫn chờ duyệt dữ liệu.

## Sửa launcher sau R7

Lỗi đã gặp ở lượt khởi động R7: PostgreSQL sẵn sàng nhưng shell nhận đầu ra vẫn chưa trả về. `native-demo.ps1` và `pg-native-start.ps1` nay dùng chung `Start-NativePostgres` trong `native-env.ps1`: console riêng ẩn, chỉ đợi pg_ctl tối đa65 giây (server timeout60 giây), lấy exit code và báo lỗi khi không khởi động được. Không dùng chờ cả cây process có PostgreSQL chạy lâu dài. Không đổi Java/frontend/migration hoặc DB main.

`C-postgres-launch-check-R2.log` xác minh cold-start bằng cả Windows PowerShell5.1 và PowerShell7 với output được caller capture, lệnh trả về khi PG còn sống, SELECT1 đạt; gọi lại không mở server thứ hai, cluster tạm dừng sạch. Thử đường dẫn không tồn tại trả lỗi. Kiểm tra dùng cluster riêng trên55439 và đường dẫn có dấu cách; main55432/web không bị dừng. Lượt đầu initdb lỗi đường dẫn có dấu; lượt R1 thử redirect output vẫn tái hiện treo, đã dừng đúng cluster tạm rồi sửa thành console ẩn riêng; R2 đạt. Giữ các log trước để phân biệt cách chưa đạt với bản cuối.

`C-postgres-launch-main-status.log` ghi trạng thái/health và đối chiếu448 source ứng dụng cùng JAR/dist của R7; không chạy lại build/full regression hoặc cold-start DB main. Gói source mới chứa bản sửa launcher, gói R7 gốc vẫn giữ nguyên. Bản sửa này không tăng phần trăm nghiệm thu chức năng.

## Bằng chứng và giới hạn

Các đường dẫn log dưới đây nằm trong `docs/coordination/`.

| Bằng chứng | Kết quả và phạm vi |
| --- | --- |
| `2026-11-12/C-learning-final-backend.log` | Java package +7 test LearningService,0 fail/error/skip; gồm snapshot người nhận và chặn truy cập roster. |
| `2026-11-12/C-learning-final-frontend.log` | TypeScript + bundle đạt; còn cảnh báo chunk lớn. |
| `2026-11-12/C-learning-final-http.log` | HTTP/PostgreSQL thật: tạo201;40 người nhận,1 đã chấm/39 chưa nộp; ACL roster; lọc trước phân trang, tổng đúng và chặn nộp quá hạn. |
| `2026-11-12/C-learning-final-ui.log` | Edge headless với API thật: đếm ngược chạy, lọc quá hạn, thống kê40/1/1 và trang4 của danh sách người nhận. |
| `2026-11-12/C-learning-final-code-match.log` |433 tệp source/config/assets khớp candidate trước khi đưa vào bản chạy. |
| `2026-11-12/C-web-final-status-R1.log` |5 dịch vụ chính chạy; web200, Java UP, AI ready; JAR và107 tệp dist khớp candidate; cổng cài thử không còn listener. Probe TCP lượt trước timeout nên đổi sang kiểm listener của hệ điều hành. |
| `2026-11-11/C-package-fresh-install.log`, `C-package-install-smoke.log` | Gói11/11 giải nén vào thư mục mới, cài dependencies/build, Flyway V1–V19 trên DB mới; login/CSRF/upload/download/hồ sơ có ghi thật; AI503 nhưng nghiệp vụ vẫn chạy. |
| `2026-11-11/C-native-backup-resume-R1.log`, `C-native-restore-resume.log`, `C-native-restore-workflow-R1.log` | Backup/restore DB+tệp vào đích mới, so metadata/hash và login/tải tệp/điểm PH; snapshot trước các fixture AI/LMS mới. |
| `2026-11-12/C-demo-video-slideshow-R2.log` | Video30 giây gồm10 ảnh chụp giao diện thật bằng tài khoản DEMO. FFmpeg rút gọn thiếu image2/PNG decoder; dùng JPEG qua image2pipe, giữ log lỗi các lượt trước. |

Cài thử dùng prerequisite native đã cài trên máy và cache Maven/npm; không phải cài trên hệ điều hành trắng. Sau đó candidate được cập nhật phần Bài tập và build/kiểm tra hẹp như các log12/11; không gọi đó là một lần cài sạch mới của toàn bộ gói cuối. Dịch vụ cài thử8082/5174/8026/1026 đã dừng; DB/tệp cài thử giữ riêng.

[Chỉ mục hiện hành](../coordination/2026-11-12/C-CURRENT-REQUIREMENTS.csv) giữ đủ144 FEAT và144 TC, kiểm đường dẫn API/source/schema và ghi các thay thế native. Đây là chỉ mục tham chiếu; không suy144 dòng thành144 ca đạt. Tiêu đề96 trong TEST-PLAN đã sửa thành144.

## Video và gói source

- [Video giới thiệu10 màn hình](DEMO-WEB-2026-11-12.webm), [mốc từng màn hình](DEMO-WEB-2026-11-12.chapters.json). Đây là slideshow ảnh chụp từ ứng dụng thật với dữ liệu đã chuẩn bị; không phải video thực hiện liên tục toàn bộ workflow hoặc nghiệm thu E2E.
- Gói hiện hành R7 kèm sửa launcher: `D:/pvh-handoff-20261111/web-rc-20261112-r7-launcher/pvh-web-source.zip`; `manifest.json` cùng thư mục ghi SHA256 ZIP và từng source. Các gói trước được giữ nguyên.
- Gói không kèm `.env` thật, DB/uploads, dependency runtime hoặc model đã tải. Script `infra/scripts/package-web-source.py` kiểm CRC, hash và so nội dung source với workspace.

## Phần còn mở

Các khoảng trống đối chiếu trực tiếp với TC nằm tại [C-WEB-REMAINING](../coordination/2026-11-12/C-WEB-REMAINING.md). R3/R4 đã xử lý minh chứng sửa điểm, inbox coi thi, hồ sơ công vụ BGH và cấu hình định mức lịch dạy; R5 bổ sung CSV500/Quiz40, R6 thêm tổng quan BGH còn thiếu. Dữ liệu công vụ/định mức thực tế cần nhà trường nhập/xác nhận; chưa có bằng chứng toàn bộ144 yêu cầu hoàn tất.

- Nghiên cứu:1.200+120 câu mới là bản nháp,0 reviewed. Chưa huấn luyện,21 run, RAG240, phát hành checkpoint hoặc công bố chỉ số chất lượng. Tiếp tục sau khi có bộ dữ liệu được duyệt.
- LLM sinh câu trả lời/tóm tắt/soạn nháp còn cần provider được cấu hình và cho phép; LLM trả phí hiện tắt. Không lấy kết quả tìm trích đoạn thay cho chất lượng sinh câu trả lời.
- Theo yêu cầu kiểm tra ngắn: chưa full regression trên source cuối, benchmark tải, toàn bộ đa vai trò/mobile hoặc CI remote. CSV500/Quiz40 đã kiểm chức năng trên DB riêng ở R5; không cộng các lượt test hẹp thành full suite xanh.
- Lịch tiếp dân là nội dung DEMO tĩnh cần nhà trường xác nhận; lịch chuyên môn theo sự kiện có ngày; API điểm chưa hỗ trợ xóa điểm đã lưu và UI đã cảnh báo.

Ước tính quản lý sau R7: khoảng90% phần web /70% toàn kế hoạch. Không phải tỷ lệ ticket đã ký nghiệm thu. Tài liệu này chốt một bản web để dùng/demo; chưa đánh dấu toàn dự án hoàn tất. Các mốc85%/65% trong báo cáo lịch sử giữ theo thời điểm cũ.
