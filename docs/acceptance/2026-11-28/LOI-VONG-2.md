# Lỗi vòng 2 — kiểm tra sâu đến 13:00 (28/11/2026)

Mẫu: **Mã** · bước tái hiện · mong đợi (căn cứ) · mức độ · trạng thái sửa + commit.

## AGY

## AGY-BE

## Claude

- **CL-V2-01 — Mã thô tiếng Anh lọt ra giao diện** (Claude quét 8 vai trò × 21 trang, 11:50). Mong đợi: người dùng trường học chỉ thấy tiếng Việt. Trang/mã: Báo cáo (`UNEXCUSED_ABSENCE`, `EXCUSED_ABSENCE`, `PROFILE_SENSITIVE_READ`, `STAFF_PROFILE`, `AUTH_LOGIN`); Nội dung (`TIN_TUC`, `THONG_BAO`, `TUYEN_SINH`, `HOAT_DONG`); Tổ chuyên môn (`AM_NHAC`, `MI_THUAT`, `THE_DUC`, `VAN_PHONG`); Học vụ + trang chủ/hồ sơ GV (`CHUYEN_DE`, `CONG_NGHE`, `THE_DUC`, `HDTN_HN`); Hồ sơ hành chính (`XIN_CAP_BAN_SAO`); Trợ lý AI (`SCHOOL_POLICY`, `PUBLIC_NOTICE`). Mức: nên sửa trước 12:30. Giao: AGY.
- **CL-V2-02 — Chọn mặc định ngoài phạm vi gây 403 khi vừa vào trang.** GV `demo_school_staff_0001`: `/portal/hoc-ba` tự gọi học bạ HS #6345 (không thuộc lớp mình) → 403; `/portal/so-diem?tab=conduct` tự chọn lớp 225 → 403. Mong đợi: GVCN mở trang thấy ngay lớp chủ nhiệm/HS lớp mình; GVBM thấy lớp-môn được phân công; danh sách chọn chỉ gồm lớp/HS trong phạm vi. Mức: nên sửa trước 12:30. Giao: AGY (cần API danh sách lớp/HS theo phạm vi → hỏi AGY-BE nếu thiếu).
- **CL-V2-03 — So sánh với trường thật:** website thptphanvanhon.hcm.edu.vn không công bố cơ cấu tổ chức (trang "Cơ cấu tổ chức" ghi "Đơn vị chưa cập nhật"), tổ hợp môn, thời khóa biểu, ban giám hiệu (trang trống); PDF kế hoạch quý IV bị máy chủ chặn (403). Không có số liệu công khai để đối chiếu → cấu trúc dữ liệu đối chiếu theo văn bản quy định (TT22, TT32/2020, CT 2018). Ghi vào biên bản: **cần thầy cô cung cấp** danh sách tổ, số lớp/khối, tổ hợp môn, khung giờ để khớp đúng trường.
- **Đã kiểm, không lỗi:** 0 lỗi 5xx, 0 trang trắng/vỡ trên 8 vai trò × 21 trang; 401/403 trong console đều là chặn quyền đúng; log backend 0 ERROR.
