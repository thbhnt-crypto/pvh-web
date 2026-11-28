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

Đối chiếu trực tiếp từ `docs/coordination/2026-11-27/reports/BAO-CAO-CUOI.md` sau 2 vòng reseed cuối V50/M13:

| Hạng mục | Kết quả của đợt chốt |
| --- | --- |
| SHA commit nguồn đóng gói dữ liệu | `154c879e07af7305d7d8a9aefd37a42b24fb3e76` (`master` sau chốt `6/6` `claude-qc`, Flyway `V1–V50`) |
| ZIP và SHA-256 | `pvh-data-bundle-20261128-2250.zip` (`2.923.915 bytes`) · SHA-256 `d0571d748469745a1c380d7d258ac3088f0c4f24eef7c489c813705527a5af5d` (khớp `SHA256SUMS.txt`) |
| Restore DB riêng và fingerprint | `thptphanvanhon_bundletest_demo` (tạo từ DB trắng, VNHSGE pin `04c845dccd5bf7b619e1e6b3ddae4d53c1264620`): **192/192 bảng fingerprint khớp 100%**, **56/56 DL đạt** (Codex & AGY kiểm chéo độc lập) |
| Tiêu chí DL, kiểm thử & quét bí mật | Seed 2 vòng `56/56` trùng 100% JSON · BE `383/383` · FE `182/182` · E2E KH5/KH6/M13 `54/54` · tải 50 VU `35.211/35.211` `2xx` (`0%` lỗi, `p95=21,26 ms`, `0` slow query) · `6/6 claude-qc` · Gitleaks `0` phát hiện · `.gitignore` `11/11` |

## Lệnh dành cho người tích hợp

Chỉ chạy khi người dùng đã duyệt phát hành lên kho riêng, commit `master` đã có trên GitHub và các kết quả trên đã được xác nhận. Chạy lệnh từ gốc checkout `D:\Đồ án chuyên ngành\pvh-web`:

```powershell
$pvhDelivery = 'D:\Đồ án chuyên ngành\BAN-GIAO-20261128'
$pvhZip = Join-Path $pvhDelivery 'pvh-data-bundle-20261128-2250.zip'
$pvhCommit = (git rev-parse HEAD)
git push origin master
gh release create v1.0.0-nghiem-thu $pvhZip (Join-Path $pvhDelivery 'SHA256SUMS.txt') --repo thbhnt-crypto/pvh-web --target $pvhCommit --title 'v1.0.0-nghiem-thu' --notes-file 'docs/handover/RELEASE-NOTES-v1.0.0-nghiem-thu.md'
```
