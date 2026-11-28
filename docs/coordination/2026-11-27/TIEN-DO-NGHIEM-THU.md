# Tiến độ theo tiêu chí Kế hoạch 3 (Claude cập nhật sau mỗi lần gộp mốc)

Cập nhật: 2026-11-28 10:35 · Nguồn: báo cáo mốc trong `reports/`, test trên master, kiểm tra dữ liệu `thptphanvanhon_demo`.

Ký hiệu: ✅ đạt (đã kiểm trên master) · 🟡 một phần / đạt sơ bộ, còn phải kiểm khi nghiệm thu · 🔧 đang làm · ⬜ chưa bắt đầu.
Mọi mục chỉ thành **đạt chính thức** khi qua đợt nghiệm thu cuối (Kế hoạch 4), có ảnh minh chứng.

## Tích hợp trang chính + thư viện (TH)
| Mã | Trạng thái | Ghi chú: đã có gì / còn thiếu gì | Mốc |
|---|---|---|---|
| TH-01 | ✅ | 5173 hiện trang chính và `/thu-vien-so/` của bạn; chạy bằng một lệnh `native-demo.ps1` | CLAUDE-0a |
| TH-02 | ✅ | `docs/baseline/2026-11-27`: JSON API + ảnh | CLAUDE-0a |
| TH-03 | 🟡 | **Trang chính:** 9 API sang Java, khớp 35/35. **Thư viện:** API Java `/api/v1/library/*` đã gộp (AGY-BE-M4), đối chiếu Python ↔ Java 38/38; Claude thử đọc EPUB/SGK/PDF/bìa qua Java đạt. Giao diện React đã gọi API Java (AGY-M4, Claude xem network: mọi lời gọi `/api/v1/library/*` 200) | còn chuyển hẳn: CLAUDE-M5 |
| TH-04 | 🟡 | Trang chính khớp bản chuẩn; thư viện React đã chuyển — so ảnh từng trang ở AGY-M6 | AGY-M6 |
| TH-05 | 🟡 | Tin tự động đã chạy trong Java (CODEX-M2, đã sửa TLS báo Tuổi Trẻ); còn kiểm "10 chuyên mục có tin trong 10 phút" khi nghiệm thu | CODEX-M2 · đợt 6 |
| TH-06 | 🟡 | Một tài khoản dùng cho cả thư viện, mượn/đọc sách số: cần backend thư viện Java (V33) | đợt 4–5 |
| TH-07 | 🟡 | Vai trò `thu_thu` quản trị thư viện, bỏ tài khoản admin riêng của thư viện cũ | đợt 4–5 |
| TH-08 | 🟡 | Hỏi đáp Liên hệ + mã chống spam đã sang Java (V24); còn kiểm tay khi nghiệm thu | CODEX-M1/M2 |
| TH-09 | 🟡 | **Đã chuyển hẳn (CLAUDE-M5):** thư viện React tại `/thu-vien-so/*`, dữ liệu qua Java; còn ảnh minh chứng đủ trang (AGY-M6) | AGY-M6 |
| TH-10 | 🔧 | AGY-BE-M6 Phần D đang làm script kiểm gói source | AGY-BE-M6 |
| TH-11 | 🟡 | **Đã tắt Node 8800 + Python 5180 trên bản chính** (CLAUDE-M5); Claude kiểm: trang chính, thư viện, EPUB/SGK/PDF/bìa vẫn chạy; 0 file nội dung sách. Còn ảnh minh chứng (AGY-M6) | AGY-M6 |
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
| DT-01..06 | 🟡 | **Đã gộp** AGY-BE-M3 + AGY-M3 (backend 304/304, frontend 86/86). Claude tự kiểm trên dữ liệu thật: 18.144 ĐTBmhk + 9.072 ĐTBmcn tính lại **khớp 100%**, thi bù đúng, HS khác 403, học bạ 3 năm. **Còn sửa** (AGY-BE-M4 Phần H): chuyên đề học tập không phải môn riêng (tính 1 ĐĐGtx vào môn tương ứng, Điều 6.3 TT22), năm hiện tại phải đang học HK1. (Môn nhận xét giữ 02 lần ĐGtx/HK theo Điều 6.2.a — Claude đã nhầm khi nêu 4/3, AGY-BE đối chiếu văn bản gốc.) Giao diện mới thử dữ liệu mẫu → nối API thật ở AGY-M4 A | AGY-BE-M4 H, AGY-M4 A |
| DT-03 | ⬜ | Tính tay 5 HS mẫu trên Excel để đối chiếu: làm ở đợt 6, **cần thầy cô xác nhận ngưỡng** (lưu ý Thông tư 89/2026) | đợt 6 |

## Thời khóa biểu (TKB) — đợt 3
| Mã | Trạng thái | Ghi chú | Mốc |
|---|---|---|---|
| TKB-01..05 | 🟡 | **Đã gộp.** Claude kiểm: 2 bản công bố 0 trùng GV/lớp/phòng, đủ tiết mỗi lớp-môn, xếp tự động 0,53 giây (AGY-BE đo); HS xem TKB của tôi 29 tiết. Còn: e2e giao diện trên API thật (AGY-M4 A) | AGY-M4 A |

## Tổ chuyên môn (TCM), Thư viện + thẻ (TV), Ngân hàng đề (NHD)
| Nhóm | Trạng thái | Ghi chú | Mốc |
|---|---|---|---|
| TCM-01..04 | 🟡 | Backend đã gộp: 8 tổ đủ tổ trưởng/tổ phó, 0 GV 2 tổ, luồng duyệt + từ chối/gửi lại, tổ trưởng chỉ tổ mình (Claude kiểm 403). Giao diện đã gộp (AGY-M4), e2e trên 8080 đạt | nghiệm thu đợt 6 |
| TV-01..06 | 🟡 | Backend đã gộp: 190/219/8, 300 đầu sách/1.000 bản, 562 thẻ, mượn/trả/quá hạn/late_days; HS không xuất sách tại quầy (403). Giao diện đã gộp (AGY-M4), e2e trên 8080 đạt | nghiệm thu đợt 6 |
| NHD-01..06 | 🟡 | **Backend đã gộp** (AGY-BE-M5): 17.054 câu VNHSGE khớp nguồn từng môn (ghi nguồn + trích dẫn arXiv:2305.12199), ảnh không chép vào hệ thống; Claude kiểm chấm MCQ 24.864/24.864 đúng, tổng điểm 1.512/1.512 lượt khớp, 0 HS làm đề lớp khác, 0 điểm ôn tập trong sổ. Giao diện: AGY-M5 | AGY-M5 |

## Dữ liệu (DL)
| Mã | Trạng thái | Ghi chú |
|---|---|---|
| DL-01..06, DL-12, DL-13 | ✅ | Đã kiểm trên `thptphanvanhon_demo` (504 HS, 12 lớp, 52 cán bộ, 252 PH) |
| DL-07..09 | ✅ | Đã nạp vào bản chính, verify đạt; Claude kiểm độc lập TX/kết quả/TKB khớp |
| DL-10..11 | ✅ | Bản chính: verify đạt; Claude kiểm độc lập 0 bản trùng lượt, 0 người 2 thẻ, late_days 311/311 khớp |

## Tóm tắt
- **Khóa sổ 10:35 — xem biên bản `docs/acceptance/2026-11-28/BIEN-BAN-NGHIEM-THU.md`: 60/61 ĐẠT, 1 CẦN THẦY CÔ (DT-03).** Các dòng 🟡 bên trên là lịch sử trong quá trình làm; trạng thái chính thức theo biên bản.
- **Thư viện:** giao diện React, dữ liệu qua Java, chuyển hẳn sang `/thu-vien-so/*` (tắt Node + Python) và sách giấy/thẻ/mượn trả **đều đã xong** (28/11); còn ảnh minh chứng đợt 6.

## Dữ liệu bản chính (V35, 07:30)
DL-01..18 đạt: 504 HS đang học, 336 đã tốt nghiệp, 52 cán bộ, 252 PH, 142.477 dòng điểm, 696 tiết TKB, 300 đầu sách/1.000 bản, 562 thẻ, 420 lượt mượn giấy, 600 lượt mượn số, 17.054 câu VNHSGE, 32 đề GV, 1.512 lượt làm bài.

## Lỗi phát hiện và đã sửa
- **2026-11-28 04:05, cầu thư viện chặn POST qua 5173** (`d3b2e89`): từ lúc tích hợp, chat, đăng ký/đăng nhập, mượn sách và lưu vị trí đọc của `/thu-vien-so/` bị 403 khi mở qua 127.0.0.1:5173; các API GET vẫn chạy bình thường. Kiểm tra parity trước đó chỉ phủ GET nên không bắt được. Đã sửa và thử lại. **Đợt nghiệm thu phải thử cả thao tác POST** (chat, đăng ký, đăng nhập, mượn, lưu vị trí) qua 5173, không chỉ GET.

## Số liệu thư viện số hiện có (đếm qua 5173 lúc 2026-11-28 03:40) — chuyển sang Java (V33) phải khớp
| Nguồn | API | Số mục |
|---|---|---|
| Sách mở GDL (EPUB, có cuốn kèm âm thanh) | `/library/catalog` | **190** |
| SGK, bộ thống nhất | `/textbooks/catalog?grade=10/11/12` | 47 + 46 + 46 = **139** |
| SGK, các bộ khác | `…&collection=khac` | 26 + 27 + 27 = **80** |
| Học liệu OpenStax (PDF) | `/resources/catalog` | **8** |
| **Tổng** | | **417 đầu sách/tài liệu** (chưa tính tin tức thư viện) |
Ghi chú: số "190" ở `/api/status` chỉ đếm sách mở GDL; SGK lấy theo trang từ taphuan.nxbgd.vn khi đọc.

## Lưu ý khi cài trên máy khác
- Bộ dữ liệu VNHSGE để **ngoài repo** (`EXAMBANK_VNHSGE_DIR`, mặc định `C:/pvh-native/datasets/vnhsge`): máy mới phải tải từ github.com/Xdao85/VNHSGE theo `infra/scripts/import-vnhsge/README.md` — đưa vào hướng dẫn cài đặt ở đợt 6.

## Cần thầy cô xác nhận trước nghiệm thu
1. Ngưỡng xếp loại học tập/rèn luyện, danh hiệu theo TT22 và thay đổi nếu có của Thông tư 89/2026.
2. Bảng tính tay 5 HS mẫu (DT-03).
3. Cột ĐĐGtx của **cụm chuyên đề học tập** đặt ở học kỳ nào (mặc định cả HK1 và HK2; đổi được trong `grading_rules`).

## KH5 + KH6 + M13 + NT-6 (cập nhật chốt 100% 28/11 22:50 — AGY-BE điều phối & tích hợp)
| Mốc | Nội dung | Giao diện (AGY) | Backend/dữ liệu (AGY-BE / Codex) | QC độc lập | Trạng thái |
|---|---|---|---|---|---|
| M7 | Nhập/xuất Excel + DT-03 | ✅ 111/111 | ✅ 322/322 | ✅ khứ hồi `4f241dce`, chặn `409`, nạp lại `56/56` | **XONG** |
| MAI | Trợ lý AI 3 tầng + Gemini | ✅ 115/115 | ✅ 383/383 (MAI-R2 + Tầng 1 M8–M12 + chặn tư vấn) | ✅ `ai_qc.py` 36/36 + 10 câu M8–M12 đạt | **XONG** |
| M8 | Sổ đầu bài + báo giảng; kỳ thi tập trung | ✅ E2E 9/9 | ✅ gộp V36–V37 | ✅ `m8m10_qc.py` 33 mục đạt | **XONG** |
| M9 | Y tế; khoản thu; CSVC; thông báo đa kênh | ✅ E2E 13/13 | ✅ gộp V40–V43 + sửa `/fees/me` | ✅ `m9m11_qc.py` 28 mục đạt | **XONG** |
| M10 | Tuyển sinh lớp 10 + xếp lớp (K1, K2), kết chuyển năm | ✅ E2E 7/7 | ✅ gộp V38–V39 (Codex) | ✅ `m8m10_qc.py` đạt | **XONG** |
| M11 | Kiểm tra lại/rèn luyện hè; tốt nghiệp + đăng ký thi | ✅ E2E 7/7 | ✅ gộp V44–V45 (Codex) | ✅ `m9m11_qc.py` đạt | **XONG** |
| M12 gọn A | Thi đua, văn thư, nghỉ phép → dạy thay, họp PH | ✅ E2E 8/8 | ✅ gộp V49 | ✅ `m12_qc.py` 22 mục đạt | **XONG** |
| M12 gọn B | Đánh giá GV + BDTX, tư vấn, CLB, báo cáo Sở | ✅ E2E 8/8 | ✅ gộp V47–V48 (Codex) | ✅ `m12_qc.py` 22 mục đạt | **XONG** |
| **M13** | **Tài khoản HS/PH thực tế (`V50`): Mã HS/SĐT/bí danh, kích hoạt 1 lần, OTP chờ GVCN, Excel 17 cột & bàn giao 0 mật khẩu, Cổng Con tôi** | ✅ `182/182` Vitest · `4/4` E2E (`15` ảnh `1440`/`390`) | ✅ `V50`, `383/383` live BE, seed 2 vòng `56/56`, vá `handover-export` (`d942987`) | ✅ Kiểm chéo 2 chiều AGY ↔ AGY-BE + `claude-qc` bí danh cũ `6/6` | **XONG 100%** |
| **NT-6 & Bàn giao** | **622 ảnh + 17 video `/nghiem-thu/`, kiểm thử CSDL V49/V50, tải 50 VU × 5 phút, `6/6 claude-qc`, gói ZIP V50 + restore, tài liệu & PDF** | ✅ Phần A (`622` ảnh + `17` video + `HUONG-DAN-SU-DUNG.md` + kiểm chéo cài đặt) | ✅ Phần B (`35.211` req `0%` lỗi `p95=21,26ms` `0` slow query) + Codex gói ZIP/Gitleaks/cài đặt | ✅ `6/6 claude-qc`, 2 vòng seed `56/56` trùng 100% JSON, Gitleaks `0` phát hiện | **XONG 100%** |
