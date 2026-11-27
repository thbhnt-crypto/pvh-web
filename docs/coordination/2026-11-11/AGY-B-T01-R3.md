# AGY-B — T01 R3: Bằng chứng phải đúng hành vi, không chỉ đúng tên method

Đọc C-REVIEW-03.md phần B. R2 chưa đạt nhưng đã giải quyết hợp lệ các lỗi tên FEAT/ref; giữ phần đã đúng. Chỉ sửa T01 R3 trong phiên B, chỉ B-* trong docs/coordination/2026-11-11/. Source READ ONLY theo snapshot accepted-T02-R1; A đang sửa T03 R1. Không T09, không worker mới, CUA/desktop/automation hoặc build/Maven/browser.

## Phần sửa có giới hạn rõ

1. Đọc thân từng method được gắn evidence, viết rõ nó assert ĐIỀU GÌ trong mapping_note hoặc gap; không chỉ kiểm tên method tồn tại.
2. UNIT_MOCK có thể là chứng cứ một phần, nhưng phải nêu phần còn chưa kiểm. Ví dụ globalAcademicManagerCanReadAndManage chỉ kiểm quyền read/manage, không kiểm workflow sửa điểm. Giữ evidence như hỗ trợ quyền nếu hữu ích, song gap phải ghi chưa test tạo/duyệt/đổi điểm; không gap=NONE.
3. homeroomRequiresActualAssignmentAndMatchingScope không chứng minh thời khóa biểu tuần; ghi lại trạng thái/khoảng trống thực của FEAT-M05-10. Không bỏ gap chỉ vì có một method cùng module.
4. Dataset 1.200+120 chưa được duyệt; test_research fixtures chỉ test thuật toán/schema/split, không được tính dataset thật. FEAT-M12-06 phải ghi phần pipeline đã có và phần dataset chưa có, PARTIAL/PENDING; gap và ownerT32 đúng.
5. test_percentile_includes_tail chỉ kiểm hàm percentile, không đo tải50user/5AI. FEAT-M13-03/04 ghi công cụ có, benchmark chưa chạy; PARTIAL/PENDING và ticketT37. Không tự chạy benchmark ở nhiệm vụ kiểm kê này.
6. FEAT-M13-05 chưa restore thật: báo cáo thiết kế không phải HISTORICAL_BUILD hoặc kết quả khôi phục. Ghi script có/diễn tập chưa có, PARTIAL/PENDING, T38. Tương tự packaging/launcher native M01-01/M13-07 còn thiếu ở T08/T39.
7. Rà toàn bộ 144 dòng theo cùng quy tắc để tránh chỉ vá các ví dụ. Đặc biệt dữ liệu/AI/model quality/release/tải/restore: mã pipeline tồn tại không bằng có artifact/dataset/checkpoint hoặc kết quả đo yêu cầu.
8. PRESENT chỉ dùng khi implementation đáp ứng chức năng mô tả, không suy “một file cùng module tồn tại”. Chưa test hết chức năng có thể implementation PRESENT nhưng evidence partial/PENDING và gap rõ; dữ liệu/hiện vật bắt buộc chưa có thì PARTIAL. Không dùng PRESENT để khẳng định % sản phẩm hoàn thành.
9. HISTORICAL_BUILD phải trỏ raw build/lint/typecheck log phù hợp. Tài liệu thiết kế và preflight exit1 không là build thành công. Thiếu log thì STATIC_ONLY/PENDING thay vì tìm một dòng tài liệu để lấp.
10. Không bịa mới, không thêm source test vào sản phẩm. Chưa xác minh được thì PENDING/NEEDS_VERIFICATION (cập nhật validator cho trạng thái này nếu dùng) và ghi việc còn thiếu. Người dùng muốn kiểm kê trung thực để lên việc, không cần bảng toàn màu xanh.

## Đồng bộ và tự kiểm

- Sinh thống kê báo cáo/B-GAPS/manifest trực tiếp từ CSV cuối; hiện R2 report và CSV đang lệch 131/136 UNIT_MOCK, 6/5 HISTORICAL_BUILD, 5/1 PENDING.
- B-GAPS phải gồm mọi gap/bằng chứng còn thiếu kể cả dataset/TKB/tải/restore, không chỉ4 dòng.
- Validator tiếp tục kiểm ID/name/ref/coverage/loại artifact; ghi giới hạn rằng không tự chứng minh ngữ nghĩa mọi assertion.
- Thêm kiểm tra hẹp cho các lỗi cụ thể: required dataset/benchmark/restore thiếu không được gap=NONE hoặc HISTORICAL_BUILD nhờ tài liệu; totals của report phải khớp CSV. Dùng metadata/chứng cứ minh bạch, không viết một framework lớn.
- Checklist theo module nêu ít nhất các phần đã có, phần có test đúng và phần chưa có bằng chứng; tránh câu “100% đúng ngữ nghĩa” chỉ từ validator.

Giữ artifacts R2 trước khi sửa. Bàn giao B-T01-R3-REPORT.md, B-T01-R3-FILES.json, B-VALIDATE-R3.log và ma trận/coverage/gaps/checklist. Hash sau xác minh. Có thể kiểm kê hoàn chỉnh với nhiều PENDING; điều không đạt là che khoảng trống bằng test không chứng minh hành vi.

Làm xong STOP ở READY_FOR_REVIEW hoặc BLOCKED, không tự chuyển ticket. Người dùng báo Codex nghiệm thu.
