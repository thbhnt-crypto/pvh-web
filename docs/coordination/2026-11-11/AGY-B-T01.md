# AGY-B — T01: Đối soát 144 chức năng và bằng chứng

Lệnh giao việc của người dùng ngày 11/11/2026: bắt đầu kế hoạch, chia việc không chồng chéo, worker tự test/xác minh và giao bằng chứng; làm xong thì dừng, người dùng sẽ gọi Codex nghiệm thu.

Bạn là profile B trong terminal hiện tại. Chỉ thực hiện T01 trong lượt này. Không mở thêm AGY/agent, không chạy daemon/automation hoặc CLI worker nền, không điều khiển GUI/chuột/bàn phím.

## Baseline và file ownership

- Project D:/đồ án chuyên ngành; baseline PVH-20261111-HANDOFF-01; snapshot 562 file/SHA256 tại D:/pvh-handoff-20261111/baseline và manifest.json ở thư mục cha.
- Source toàn bộ chỉ được ĐỌC. A độc quyền sửa nền backend/PG native trong lượt này. Khi đối soát trạng thái trước sửa, dùng snapshot để không đọc nhầm file A đang chỉnh.
- Chỉ được ghi các file có tiền tố B- trong docs/coordination/2026-11-11/. Không sửa frontend/backend/ai-service, migration, root config, README, tài liệu implementation cũ hoặc file A.
- Không git reset/clean/stash/commit/push; không cài dependency, bật service hoặc chạy Docker/Redis; không chạy build/test nặng trên máy chung. Không sửa source dù tìm thấy lỗi; ghi vào báo cáo.

## Công việc

1. Đọc kế hoạch 11/11, AGY-BACKLOG, FEATURE-MATRIX, TEST-PLAN, PROGRESS và M13-ACCEPTANCE. Ma trận cũ mô tả cả prototype; không suy trạng thái runtime mới từ cột Real/Mock cũ.
2. Lập B-FEATURE-TRACE.csv đúng 144 FEAT hàng duy nhất, UTF-8, có cột: feature_id, test_id, module, actor_scope, ui_route, api, service_schema, implementation_state, evidence_state, owner_ticket, gap, acceptance_evidence_needed.
3. Đối chiếu đủ 144 TC tương ứng. Tên/ordinal FEAT và TC có thể khác nhau về mô tả, phải khớp nội dung, không chỉ ghép hậu tố một cách máy móc.
4. implementation_state chỉ ghi PRESENT/PARTIAL/ABSENT/NEEDS_VERIFICATION; evidence_state ghi STATIC_ONLY/UNIT_MOCK/HISTORICAL_LIVE/PENDING phù hợp. Không gán ACCEPTED chỉ vì có route hoặc test source.
5. Với FEAT-M01-01/03/04/05 và M13-05/07, giữ ID gốc và ghi mapping sang native: PG/session JDBC/SQL nonce+queue/local files/native mail/proxy+launcher. Người dùng yêu cầu gỡ Docker và Redis khỏi runtime; không để ca nghiệm thu buộc chạy hai công cụ.
6. Kiểm tra cụ thể: xóa/ngừng theo dõi học sinh; category upsert/active và ảnh hưởng bài; DELETE bài đang là withdraw; lịch lớp/tuần; công cụ trợ lý cá nhân qua Java; seed thiếu vai trò; UI/caller nào còn phụ thuộc Redis/Docker; các tính năng prototype chính thiếu trên runtime mới.
7. Mỗi kết luận thiếu/sai phải có file, dòng/API/hành vi quan sát từ source hoặc test/log. Không suy thiếu chức năng chỉ vì không có đúng HTTP verb hoặc tên component.
8. Viết B-GAPS.md: phân loại lỗi đã chứng minh tĩnh và nghi vấn cần live; mức ưu tiên, cách sửa tối thiểu, ticket/owner đề xuất, nghiệm thu.

## Tự xác minh và bàn giao

- Tự chạy kiểm tra nhẹ cho artifact của mình: 144 FEAT duy nhất, 144 TC duy nhất, không thiếu/trùng ID, đúng số theo module 7/14/9/8/11/16/9/13/17/12/11/10/7, mọi dòng có ticket và tiêu chí bằng chứng.
- Lưu script kiểm tra hoặc câu lệnh có thể tái lập vào B-VALIDATE.py; chạy và lưu B-VALIDATE.log với exit code. Đây là kiểm tra ma trận, không gọi là E2E của sản phẩm.
- Ghi B-T01-REPORT.md và B-T01-FILES.json: file tạo, SHA256 sau khi kiểm tra, số kết quả, lệnh/exit code, phần chưa kiểm tra và rủi ro. Báo cáo tiêu đề TEST-PLAN ghi 96 trong khi thực tế 144; chưa chỉnh file cũ để giữ ownership.
- Không lấy fixture nghiên cứu làm dataset thật hoặc tự gán reviewed:true. Việc soạn dataset thuộc T32, chưa được giao trong lượt này.
- Chỉ đánh dấu READY_FOR_REVIEW hoặc BLOCKED. Làm xong dừng ở terminal hiện tại; không tự chuyển T09/T17/T32, không tích hợp phần của A.

Codex sẽ nghiệm thu bằng ma trận/diff/log/hash này, không chạy lặp lại các bài kiểm tra đã đủ bằng chứng khi nội dung không đổi.
