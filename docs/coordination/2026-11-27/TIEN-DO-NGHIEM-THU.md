# Tiến độ theo tiêu chí Kế hoạch 3 (Claude cập nhật sau mỗi lần gộp mốc)

Cập nhật: 2026-11-28 03:50 · Nguồn: báo cáo mốc trong `reports/`, test trên master, kiểm tra dữ liệu `thptphanvanhon_demo`.

Ký hiệu: ✅ đạt (đã kiểm trên master) · 🟡 một phần / đạt sơ bộ, còn phải kiểm khi nghiệm thu · 🔧 đang làm · ⬜ chưa bắt đầu.
Mọi mục chỉ thành **đạt chính thức** khi qua đợt nghiệm thu cuối (Kế hoạch 4), có ảnh minh chứng.

## Tích hợp trang chính + thư viện (TH)
| Mã | Trạng thái | Ghi chú: đã có gì / còn thiếu gì | Mốc |
|---|---|---|---|
| TH-01 | ✅ | 5173 hiện trang chính và `/thu-vien-so/` của bạn; chạy bằng một lệnh `native-demo.ps1` | CLAUDE-0a |
| TH-02 | ✅ | `docs/baseline/2026-11-27`: JSON API + ảnh | CLAUDE-0a |
| TH-03 | 🟡 | **Trang chính:** 9 API đã sang Java, khớp 35/35. **Thư viện:** API vẫn chạy Python `/thu-vien-so/api/*`, **chưa chuyển** | CODEX-M1/M2 · đợt 4–5 |
| TH-04 | 🟡 | Ảnh trang chính sau khi chuyển khớp bản chuẩn; thư viện chưa chuyển nên chưa so | đợt 5 |
| TH-05 | 🟡 | Tin tự động đã chạy trong Java (CODEX-M2, đã sửa TLS báo Tuổi Trẻ); còn kiểm "10 chuyên mục có tin trong 10 phút" khi nghiệm thu | CODEX-M2 · đợt 6 |
| TH-06 | ⬜ | Một tài khoản dùng cho cả thư viện, mượn/đọc sách số: cần backend thư viện Java (V33) | đợt 4–5 |
| TH-07 | ⬜ | Vai trò `thu_thu` quản trị thư viện, bỏ tài khoản admin riêng của thư viện cũ | đợt 4–5 |
| TH-08 | 🟡 | Hỏi đáp Liên hệ + mã chống spam đã sang Java (V24); còn kiểm tay khi nghiệm thu | CODEX-M1/M2 |
| TH-09 | 🟡 | **Giao diện React đủ 24 trang tại `/thu-vien-moi/` (AGY-M1, đã gộp).** Còn: dữ liệu vẫn lấy từ Python; trang chính vẫn trỏ `/thu-vien-so/` cũ; chưa chuyển hẳn | AGY-M1 · đợt 5 |
| TH-10 | ⬜ | Kiểm gói source không chứa sqlite/.env/admin-access | đợt 6 |
| TH-11 | ⬜ | Tắt Node, tắt giao diện Python mà vẫn chạy đủ | đợt 5 (CLAUDE-M5) |
| TH-12 | ✅ | Trang chính hiện "Xin chào…" theo `/api/v1/auth/me` | AGY-M2 |

## Phân quyền (PQ)
| Mã | Trạng thái | Ghi chú | Mốc |
|---|---|---|---|
| PQ-01 | 🟡 | 14 vai trò (V25) + menu theo vai trò (AGY-M2); các menu mới (điểm/TKB/thư viện/tổ CM) thêm dần theo mốc | CODEX-M1, AGY-M2 · mọi mốc |
| PQ-02 | 🟡 | Hồ sơ đã chặn 403 (test tích hợp); điểm đang làm ở M3; dò 500 mã để đợt 6 | M2 · M3 · đợt 6 |
| PQ-03 | 🟡 | PH/GVCN/GVBM theo phạm vi ở hồ sơ; tổ trưởng chờ đợt 4 | M2 · đợt 4 |
| PQ-04 | 🟡 | Hồ sơ đã chặn admin kỹ thuật; điểm kiểm ở M3 | M2 · M3 |
| PQ-05 | 🟡 | Có trang 403/404; kiểm toàn bộ ở đợt 6 | đợt 6 |
| PQ-06 | 🟡 | Xem CCCD/chính sách ghi audit (CODEX-M2) | CODEX-M2 |

## Hồ sơ (HS)
| Mã | Trạng thái | Ghi chú | Mốc |
|---|---|---|---|
| HS-01 | 🟡 | API (CODEX-M2) + giao diện (AGY-M2) đủ các nhóm; tab điểm sẽ nối khi M3 gộp | M2 · M3 |
| HS-02 | 🟡 | Hồ sơ cán bộ đủ nhóm (API + giao diện) | M2 |
| HS-03 | 🟡 | Có lịch sử lớp; "điểm cũ giữ nguyên khi chuyển lớp" phải kiểm sau M3 | M2 · M3 |

## Điểm TT22 + học bạ (DT) — đợt 3
| Mã | Trạng thái | Ghi chú | Mốc |
|---|---|---|---|
| DT-01..06 | 🔧 | Backend: AGY-BE-M3 đã commit B–E (03:35), đang chạy test và viết báo cáo. Giao diện: AGY-M3 đã có code A–D, chưa commit. Học bạ có đủ cột TX/GK/CK (hợp đồng bổ sung 28/11) | AGY-BE-M3, AGY-M3 |
| DT-03 | ⬜ | Tính tay 5 HS mẫu trên Excel để đối chiếu: làm ở đợt 6, **cần thầy cô xác nhận ngưỡng** (lưu ý Thông tư 89/2026) | đợt 6 |

## Thời khóa biểu (TKB) — đợt 3
| Mã | Trạng thái | Ghi chú | Mốc |
|---|---|---|---|
| TKB-01..05 | 🔧 | Backend: xếp tự động 12 lớp, chỉnh tay, khóa tiết, duyệt rồi công bố (AGY-BE-M3 phần D đã commit). Giao diện AGY-M3 đang làm | AGY-BE-M3, AGY-M3 |

## Tổ chuyên môn (TCM), Thư viện + thẻ (TV), Ngân hàng đề (NHD)
| Nhóm | Trạng thái | Ghi chú | Mốc |
|---|---|---|---|
| TCM-01..04 | ⬜ | V31–V32 + giao diện | đợt 4 |
| TV-01..06 | ⬜ | V33–V34: sách số chuyển từ Python sang Java, sách giấy, bản sách, thẻ, mượn/trả, quá hạn + giao diện | đợt 4–5 |
| NHD-01..06 | ⬜ | V35 + nhập VNHSGE + làm bài/chấm | đợt 5 |

## Dữ liệu (DL)
| Mã | Trạng thái | Ghi chú |
|---|---|---|
| DL-01..06, DL-12, DL-13 | ✅ | Đã kiểm trên `thptphanvanhon_demo` (504 HS, 12 lớp, 52 cán bộ, 252 PH) |
| DL-07..09 | 🔧 | Chờ seed 3 năm của AGY-BE-M3 (phần E đã commit) |
| DL-10..11 | ⬜ | Chờ mượn sách (đợt 4–5) |

## Tóm tắt
- ✅ 11 mục · 🟡 14 mục · 🔧 đợt 3 (DT, TKB, DL-07..09) · ⬜ TCM, TV, NHD, TH-06/07/10/11, DT-03, DL-10/11.
- **Thư viện:** giao diện React **đã xong**; **chưa xong** phần dữ liệu chuyển sang Java, chuyển hẳn khỏi `/thu-vien-so/`, và mượn sách giấy/thẻ.

## Lỗi phát hiện và đã sửa
- **2026-11-28 04:05, cầu thư viện chặn POST qua 5173** (`d3b2e89`): từ lúc tích hợp, chat, đăng ký/đăng nhập, mượn sách và lưu vị trí đọc của `/thu-vien-so/` bị 403 khi mở qua 127.0.0.1:5173; các API GET vẫn chạy bình thường. Kiểm tra parity trước đó chỉ phủ GET nên không bắt được. Đã sửa và thử lại. **Đợt nghiệm thu phải thử cả thao tác POST** (chat, đăng ký, đăng nhập, mượn, lưu vị trí) qua 5173, không chỉ GET.

## Số liệu thư viện số hiện có (đếm qua 5173 lúc 2026-11-28 04:15) — chuyển sang Java (V33) phải khớp
| Nguồn | API | Số mục |
|---|---|---|
| Sách mở GDL (EPUB, có cuốn kèm âm thanh) | `/library/catalog` | **190** |
| SGK, bộ thống nhất | `/textbooks/catalog?grade=10/11/12` | 47 + 46 + 46 = **139** |
| SGK, các bộ khác | `…&collection=khac` | 26 + 27 + 27 = **80** |
| Học liệu OpenStax (PDF) | `/resources/catalog` | **8** |
| **Tổng** | | **417 đầu sách/tài liệu** (chưa tính tin tức thư viện) |
Ghi chú: số "190" ở `/api/status` chỉ đếm sách mở GDL; SGK lấy theo trang từ taphuan.nxbgd.vn khi đọc.
