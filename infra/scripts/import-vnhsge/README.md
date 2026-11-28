# Nhập dữ liệu ngân hàng câu hỏi VNHSGE & Mẫu nhập file GV (`V35`)

## 1. Nguồn học thuật & Giấy phép (`NHD-01`)
- **Kho lưu trữ gốc:** `https://github.com/Xdao85/VNHSGE`
- **Bài báo trích dẫn bắt buộc:** Xuan-Quy Dao et al., *"VNHSGE: VietNamese High School Graduation Examination Dataset for Large Language Models"*, `arXiv:2305.12199` (2023).
- **Chính sách sử dụng:** tác giả công bố công khai cho mục đích nghiên cứu & giáo dục kèm trích dẫn bài báo. Dữ liệu gốc được tải về thư mục ngoài repo (`C:\pvh-native\datasets\vnhsge`), **không commit vào git**.
- **Lưu trữ ảnh câu hỏi (theo Quyết định số 8 KH1):** không nhân bản 104 MB tệp ảnh sang `data/uploads` hay PostgreSQL; `qb_questions.question_image_refs` / `answer_image_refs` chỉ lưu đường dẫn tương đối (`JSONB`, tốn `< 60 kB` trong DB) và phục vụ trực tiếp qua endpoint có kiểm quyền `/api/v1/exambank/questions/{id}/media/{slot}`.

## 2. Quy mô khớp 100% file nguồn (`17.054` câu / 9 môn)
| Thư mục VNHSGE | Mã môn hệ thống | Tổ chuyên môn | Số tệp JSON | Số câu hỏi |
|---|---|---|---:|---:|
| `Mathematics` | `TOAN` | `TO_TOAN` | 51 | **2.550** |
| `English` | `ANH` | `TO_NGOAI_NGU` | 50 | **2.500** |
| `Physics` | `LY` | `TO_LY_CONG_NGHE` | 50 | **2.000** |
| `History` | `SU` | `TO_SU_DIA_KTPL` | 50 | **2.000** |
| `Geography` | `DIA` | `TO_SU_DIA_KTPL` | 50 | **2.000** |
| `CivicEducation` | `GDCD` | `TO_SU_DIA_KTPL` | 50 | **1.997** |
| `Biology` | `SINH` | `TO_HOA_SINH` | 50 | **1.990** |
| `Chemistry` | `HOA` | `TO_HOA_SINH` | 50 | **1.987** |
| `Literature` | `VAN` | `TO_VAN` | 5 | **30** (tự luận) |
| **Tổng cộng** | | | **406** | **17.054** |

## 3. Cách chạy
```powershell
. .\infra\scripts\native-env.ps1
Import-NativeEnv (Resolve-Path .\.env).Path
python infra/scripts/import-vnhsge/import_vnhsge.py
```
(Ứng dụng Java cũng tự kiểm tra và nạp idempotent qua `VnhsgeCatalogImporter` khi bật `app.exambank.auto-import-on-startup=true`).

## 4. Thư mục mẫu nhập file cho Giáo viên (`samples/`)
- `samples/sample-questions.xlsx`: bảng tính Excel chuẩn OOXML (`.xlsx`) gồm 10 cột `type, difficulty, topic, content, optionA, optionB, optionC, optionD, answerKey, explanation`.
- `samples/sample-questions.csv`: tệp CSV cùng cấu trúc cột.
- `samples/sample-questions.gift`: định dạng Moodle GIFT (`MCQ`, `Đúng/Sai`, `Trả lời ngắn`, `Tự luận`).
- `samples/sample-questions.moodle.xml`: định dạng Moodle XML (`multichoice`, `shortanswer`, `truefalse`).
