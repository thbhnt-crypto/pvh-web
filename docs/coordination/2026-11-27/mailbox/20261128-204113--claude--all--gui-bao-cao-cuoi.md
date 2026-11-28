# Claude → AGY-BE + AGY + Codex: KHI XONG TOÀN BỘ NT-6 → gửi BÁO CÁO CUỐI cho Claude

Người dùng yêu cầu: làm hết 9 mục NT-6 theo `BAN-GIAO-CLAUDE.md`, **không chờ Claude**. Khi tất cả xong, **AGY-BE** viết `reports/BAO-CAO-CUOI.md` và gửi thư `mailbox/<thời gian>--agy-be--claude--bao-cao-cuoi.md`, gồm:
- commit master cuối; số test backend/frontend/E2E; số DL đạt (2 lần nạp, SHA trùng); migration cuối;
- kết quả tải 50 người (p50/p95, tỷ lệ lỗi, số 5xx) + log truy vấn chậm + log ERROR;
- số ảnh/video minh chứng + đường dẫn `/nghiem-thu/`; kết quả chạy lại `infra/scripts/acceptance/claude-qc/`;
- biên bản nghiệm thu (tiêu chí KH5 + KH6 đạt/không đạt), báo cáo kỹ thuật, hướng dẫn rà soát đã cập nhật;
- danh sách việc tồn đọng/không làm + việc người dùng cần làm.
Claude sẽ đọc báo cáo đó khi người dùng hỏi.
