# Chốt bản web — 11/11/2026

> Báo cáo này giữ mốc11/11. Cập nhật chức năng Bài tập, cài thử riêng, chỉ mục yêu cầu và bàn giao12/11: [WEB-BAN-GIAO12/11](../../handover/WEB-BAN-GIAO-2026-11-12.md).

Người dùng chọn: **chốt chức năng web trước, để nghiên cứu chờ duyệt dữ liệu**. Không dừng mục tiêu bằng việc tự chấm phần nghiên cứu đạt. Ước tính đã trao đổi: khoảng60% toàn kế hoạch /80% chức năng web; đây là ước tính hạng mục, không phải điểm nghiệm thu đã ký.

## Kết quả tích hợp

- Tiếp nhận các sửa T12/T18/T19/T14/T15/T21/T22/T23/T24/T38; root hoàn thiện các chỉnh sửa còn dở của T11/T26 và giao diện quản trị.
- T11: API `/admin/users/grant-targets` chỉ người có ROLE_WRITE/admin; chỉ trả id/label tối thiểu. Không mở API hồ sơ học sinh cho admin kỹ thuật. Dept create gửi ID từ code, bỏ HEAD xóa leaderId; PATCH có validation và chống tự disable.
- V19 unique `(actor_id,request_id)` cho thi đua, nullable cho lịch sử. Khóa user actor trước lookup; retry cùng payload trả log cũ, khác payload409, không bắt unique violation rồi dùng lại transaction lỗi. Đã qua2 request thật đồng thời.
- T28: model Sentence Transformers [revision cố định](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2/tree/e8f8c211226b894fcb81acc59f3b34ba3efd5f42), SHA256 trọng số `eaa086f0ffee582aeb45b36e34cdd1fe2d6de2bef61f8a559a1bbc9bd955917b`. `app.encoder_setup` tải ngoài request, manifest/hash, kiểm inference offline; runtime local_files_only/trust_remote_code=false,1 thread.
- Lỗi tích hợp thật: HttpClient tự gửi h2c Upgrade làm Uvicorn không nhận đúng body và token bị từ chối vì binding mismatch. Chuyển client sang HTTP/1.1, giữ nguyên ràng buộc JWT/nonce. Sau sửa: Java enqueue202, worker thật tạo READY/vector384 cho HTML/PDF/DOCX đã duyệt.
- AI preload trong startup để request đầu không bị cold start vượt timeout; readiness báo503 nếu encoder không nạp được. Worker giải phóng encoder khi hàng đợi rỗng, giữ cache cho các job liên tiếp.
- POST `/public/ai/search` và `/ai/search` trả trích đoạn có quyền và link nguồn, revalidate trước trả, không gọi generate. Public POST được thêm đúng allowlist, vẫn giữ CSRF/rate limit. Giao diện ghi rõ trích đoạn và các chế độ cần LLM; chat reset khi đổi tài khoản; chọn nguồn đã công bố theo tên.
- Source DEMO qua API CMS/thư viện được người dùng demo có quyền duyệt, không phải corpus chính thức. Tài liệu lớp có rule CLASS và ROLE principal rõ ràng; người duyệt cũng phải có quyền đọc, không cấp quyền ngầm. Một nguồn PDF đã disable để kiểm thu hồi; link trả404 và không còn trong kết quả.
- Backup native đo thật DB+tệp local, restore clone riêng; login/tệp hash/điểm PH đạt. Config khóa bí mật được giữ riêng, không gói vào source.
- Chuẩn bị1.200+120 câu nháp độc lập fixture test, `reviewed:false` toàn bộ. Có CSV review và importer chặn bản chưa duyệt. Không chạy huấn luyện/benchmark khi chưa có duyệt thật.

## Bằng chứng và phạm vi

| Bằng chứng | Kết quả |
| --- | --- |
| C-resume-backend-build-R1.log | package +29 test hẹp,0 fail/error/skip |
| C-resume-ai-build.log | package +5 test AI,0 fail/error/skip |
| C-resume-final-package.log | package cuối sau HTTP/allowlist, skip test theo yêu cầu; BUILD SUCCESS |
| C-resume-web-final-build.log | TypeScript + bundle UI cuối đạt |
| C-resume-frontend-lint.log | exit0 trước picker cuối; warning effect/purity, không claim lint sạch warning |
| C-resume-python-focused.log |8 pass trước preload cuối; không phải full Python source cuối |
| C-encoder-prepare.log / C-encoder-inference.log | tải pinned/hash và inference384 thật offline đạt |
| C-resume-functional-smoke-R1.log | quản trị/thi đua/hồ sơ đạt; dừng tại tài liệu lớp vì người duyệt thiếu quyền, đã sửa fixture rule rõ ràng |
| C-resume-ingestion-smoke-final.log | HTML/PDF/DOCX đã duyệt→queue SQL→encoder thật→READY/vector384 đạt |
| C-resume-search-smoke-R2.log | Java/Python/nonce, guest/class ACL và thu hồi nguồn đạt |
| C-native-backup-resume-R1.log / C-native-restore-resume.log / C-native-restore-workflow-R1.log | DB/root riêng, row counts/metadata/tệp/hash/login/điểm đạt; report clone accepted=true |
| C-research-candidates.log / C-research-review-guard.log |1.320 câu nháp,0 reviewed; importer từ chối CSV chưa duyệt, không tạo output reviewed |
| C-resume-native-start-ready.log + manifest .runtime | bản web/AI/mail đang chạy native; LLM tắt |

Full174 Java/48 frontend/29 Python là bằng chứng lịch sử trước đợt này, không cộng với các test hẹp để thành full run mới. Không chạy lại full regression, benchmark tải, Quiz40/CSV500, CI remote, video hoặc môi trường sạch. Các log R0/R1 lỗi vẫn giữ để đối chiếu; lỗi wrapper204/null không phải lỗi nghiệp vụ, lỗi h2c và thiếu public-search allowlist đã sửa thật.

Hạn chế chức năng hiện tại: API điểm chưa có xóa điểm đã lưu, UI chặn thao tác xóa trắng; lịch là sự kiện có ngày, không suy ra lịch lặp. RAG sinh câu trả lời và định tuyến nghiên cứu còn phụ thuộc provider/dữ liệu được duyệt. Không công bố F1, độ chính xác RAG hoặc latency chưa đo.

## Bổ sung gói web và thao tác tệp

- Chặn chạy song song action cùng biểu mẫu và chặn đóng modal khi upload/lưu đang xử lý trong CMS/thư viện/bài tập; giáo án và đơn phép kiểm pending trước submit, khóa form khi lưu. Tránh phản hồi upload cũ gắn tệp vào biểu mẫu khác hoặc mất thay đổi trong lúc request đang chạy.
- Source picker tải tiếp từng trang100 bản, giữ các trang đã tải. Không tự gọi tất cả trang hoặc im lặng bỏ nguồn sau100 bản.
- Một thao tác sửa tệp hàng loạt lỗi đã làm thay ký tự trong2 file UI. Đã khôi phục bản đầy đủ từ tool evidence trước đó, đối chiếu phần khác biệt và chỉ áp lại các thay đổi định danh. Bundle đang chạy chưa bị thay bằng source lỗi; build sau phục hồi đạt. Không thay backend/DB hoặc baseline để xử lý lỗi này.
- `C-web-polish-build.log`: TypeScript + bundle đạt. `C-web-polish-ui.log`: ca thư viện giữ upload/không submit/không đóng đạt; sau đó locator CMS thất bại. `C-web-polish-ui-R1.log`: CMS tương ứng và source page1→page2 đạt. Upload được chặn rồi abort; phân trang là fixture UI, không gán thành nghiệm thu live hay full suite mới.
- Gói runtime source: `D:/pvh-handoff-20261111/web-rc-20261111/pvh-web-source.zip`, script `infra/scripts/package-web-source.py`. Manifest trong/ngoài ZIP ghi SHA256, số tệp, loại candidate và các gate chưa đạt. Script tự kiểm CRC/hash từng entry với source hiện hành và loại .env thật/DB/uploads/dependencies/model. Đây là xác minh gói source; chưa chạy cold install từ gói trên máy sạch.
