# AGY-BE-M7 — MỐC LỚN: nhập/xuất Excel cho nghiệp vụ trường + bảng tính tay DT-03

Bên làm: **AGY-BE** · `agents/agy-be` · nhánh `agy-be/work` · **`git merge master` trước**.
Người dùng yêu cầu bổ sung ngay (28/11, 13:05). **Hạn báo cáo: 14:30.** Hợp đồng gửi trước **13:25**.

## Ủy quyền
- Được thêm **`org.apache.poi:poi-ooxml`** (phiên bản ổn định mới nhất tương thích Java 21) vào `pom.xml` — hoặc dùng bộ đọc/ghi OOXML thuần JDK đã có nếu đủ. Ghi rõ lựa chọn trong báo cáo.
- Module mới `modules/transfer` (hoặc đặt trong module nghiệp vụ tương ứng). Không sửa migration cũ; cần bảng mới → V36 (ủy quyền). Không sửa frontend.

## Phần A — Hợp đồng `contracts/IMPORT-EXPORT-API.md` (trước 13:25, nhắn AGY + Claude)
Mỗi API: đường dẫn, quyền (đúng phạm vi như API gốc), tham số, tên file tải về (tiếng Việt không dấu + ngày), cấu trúc cột, cách báo lỗi khi nhập.

## Phần B — Sổ điểm
1. **Xuất sổ điểm lớp–môn–học kỳ ra Excel** (.xlsx): đầu trang tên trường, năm học, học kỳ, lớp, môn, GV; cột STT, mã HS, họ tên, TX1..TXn (+ CĐ nếu có), GK (L1/L2), CK (L1/L2), ĐTBmhk; dòng vắng ghi "V (P)"/"V (K)"; môn nhận xét ghi Đ/CĐ. Chỉ GV được phân công, GVCN lớp, giáo vụ, BGH.
2. **Tải file mẫu + nhập điểm từ Excel** (đúng mẫu xuất ở trên): **xem trước bắt buộc** (trả từng dòng: hợp lệ / lỗi kèm lý do — điểm ngoài 0–10, quá 1 chữ số thập phân… theo đúng quy tắc nhập trên giao diện, thi bù khi L1 không vắng có phép, HS không thuộc lớp, sổ đã khóa), sau đó **xác nhận nhập** toàn bộ hoặc không gì cả; giữ `version` (đổi giữa lúc xem trước và xác nhận → 409); ghi audit; sổ đã khóa → chặn (phải qua yêu cầu sửa điểm).
3. **Xuất bảng tổng kết lớp** (HK/cả năm): ĐTB từng môn, mức học tập, rèn luyện, danh hiệu, số buổi nghỉ, lên lớp/rèn luyện hè/kiểm tra lại — theo mẫu tổng kết thường dùng ở trường; GVCN lớp, giáo vụ, BGH.

## Phần C — Thời khóa biểu
**Xuất TKB phiên bản đã công bố** ra Excel: (a) **theo lớp** — mỗi lớp một sheet, lưới Thứ 2–7 × tiết sáng/chiều, ô ghi môn + GV + phòng; (b) **theo giáo viên** — mỗi GV một sheet hoặc bảng tổng hợp; (c) bản **tổng hợp toàn trường** (1 sheet, lớp × tiết) để in dán bảng. Bản nháp chỉ giáo vụ/BGH xuất được.

## Phần D — Thư viện
1. **Tải file mẫu + nhập danh mục sách giấy từ Excel** (tên, tác giả, NXB, năm, ISBN, thể loại SGK/tham khảo/văn học, môn, khối, vị trí kệ, số bản): xem trước + xác nhận; trùng ISBN/tên → cộng thêm bản sách hoặc báo trùng (ghi rõ quy tắc); tự sinh mã vạch bản sách không trùng.
2. **Xuất danh sách quá hạn** (HS/GV, lớp, mã thẻ, sách, mã vạch, ngày mượn, hạn trả, số ngày trễ) và **thống kê thư viện** (đầu sách, bản theo tình trạng, lượt mượn theo tháng/lớp, sách mượn nhiều nhất). Thủ thư, BGH.

## Phần E — Bảng tính tay DT-03 (Excel có công thức)
Script `infra/scripts/acceptance/dt03_tinh_tay.(py|java)` sinh `docs/acceptance/2026-11-28/DT-03-TINH-TAY-5-HS.xlsx` từ **dữ liệu thật trên bản chính** cho **5 HS mẫu** chọn có chủ đích: (1) có thi bù GK, (2) vắng không phép CK không bù, (3) có môn nhận xét Chưa đạt, (4) được điều chỉnh mức theo Điều 9 khoản 3, (5) HS Xuất sắc. Mỗi HS một sheet: điểm thành phần từng môn → **công thức Excel** tính ĐTBmhk (=ROUND(...,1)), ĐTBmcn, mức học tập, danh hiệu theo ngưỡng TT22 (ngưỡng đặt ở sheet "Quy tắc" để thầy cô sửa được); cột "Hệ thống" lấy giá trị hệ thống đã lưu; cột "Khớp?" = công thức so sánh. Sheet "Tổng hợp" đếm số ô khớp/lệch + chỗ ký "Thầy/cô kiểm tra". **Không** điền chữ ký hay tên người duyệt.

## Phần F — Kiểm tra + báo cáo
- Test tích hợp cho mọi API: quyền (sai phạm vi → 403), file sai định dạng/thiếu cột/dòng lỗi → báo đúng dòng, nhập toàn bộ hoặc không gì, khứ hồi **xuất → nhập lại cùng file không đổi dữ liệu**, sổ khóa chặn nhập.
- `mvnw test -DliveIntegration=true` qua toàn bộ; mở thử từng file xuất bằng thư viện đọc xlsx trong test (không chỉ kiểm HTTP 200).
- Không ghi vào bản chính 8080 trừ khi chạy Phần E (chỉ đọc). `reports/AGY-BE-M7-REPORT.md`, nhắn `--agy-be--claude--xong-agy-be-m7`.
