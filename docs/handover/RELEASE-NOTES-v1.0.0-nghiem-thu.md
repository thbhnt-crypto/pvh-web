# Release notes v1.0.0-nghiem-thu

Bản demo nghiệm thu hệ thống THPT Phan Văn Hớn. Dùng cùng commit đã chốt và ZIP dữ liệu có SHA-256 đi kèm.

## Phạm vi bàn giao

- KH1–KH6 gồm cổng trường, thư viện, hồ sơ học sinh, sổ điểm, thời khóa biểu, ngân hàng đề, trợ lý AI và các quy trình quản lý nhà trường.
- M13 và Flyway V50 bổ sung đăng nhập bằng mã học sinh hoặc số điện thoại phụ huynh, kích hoạt tài khoản, đăng ký phụ huynh, liên kết gia đình và bàn giao tài khoản cho GVCN.
- Dữ liệu hồ sơ, tài khoản và nghiệp vụ dùng để mô phỏng. Ngân hàng đề VNHSGE được nạp lại từ nguồn có revision và SHA-256 ghi trong gói.

## Tệp và cách cài

- pvh-data-bundle-YYYYMMDD-HHmm.zip và SHA256SUMS.txt.
- [Hướng dẫn cài đặt](HUONG-DAN-CAI-DAT.md), danh sách tài khoản demo và hướng dẫn sử dụng theo vai trò.
- [Biên bản nghiệm thu](../acceptance/2026-11-28/BIEN-BAN-NGHIEM-THU.md) và [báo cáo kỹ thuật](BAO-CAO-KY-THUAT.md).

## Xác nhận trước khi phát hành

Điền từ BAO-CAO-CUOI.md sau reseed cuối.

| Hạng mục | Kết quả của đợt chốt |
| --- | --- |
| SHA commit nguồn | Theo báo cáo cuối |
| ZIP và SHA-256 | Theo SHA256SUMS.txt |
| Restore DB riêng và fingerprint | Theo kết quả restore V50 |
| Tiêu chí DL và quét bí mật | Theo báo cáo kiểm thử cuối |

## Lệnh dành cho người tích hợp

Chỉ chạy khi người dùng đã duyệt phát hành lên kho riêng, commit đã có trên GitHub và các kết quả trên đã được xác nhận. Thay giá trị $pvhCommit bằng SHA của bản nghiệm thu. Chạy lệnh từ gốc checkout.

```powershell
$pvhDelivery = 'D:\Đồ án chuyên ngành\BAN-GIAO-YYYYMMDD'
$pvhZip = Join-Path $pvhDelivery 'pvh-data-bundle-YYYYMMDD-HHmm.zip'
$pvhCommit = '<SHA master đã chốt>'
gh release create v1.0.0-nghiem-thu $pvhZip (Join-Path $pvhDelivery 'SHA256SUMS.txt') --repo thbhnt-crypto/pvh-web --target $pvhCommit --title 'v1.0.0-nghiem-thu' --notes-file 'docs/handover/RELEASE-NOTES-v1.0.0-nghiem-thu.md'
```
