# M12 — Thực nghiệm định tuyến 8 ý định

## Trạng thái

Có pipeline và kiểm tra thuật toán, **chưa có bộ dữ liệu 1.200 + 120 OOD đã duyệt và chưa chạy thực nghiệm thật**. Không có F1, biểu đồ hay checkpoint benchmark giả. Các fixture trong tests chỉ kiểm tra logic, không được xuất vào data.

## Dữ liệu đầu vào

Hai JSON array: labeled và OOD. Mỗi sample có `id`, `groupId`, `text`, `reviewed:true`; labeled thêm `label` trong TUYEN_SINH/GIAO_VU/CHUYEN_CAN/CHUYEN_MON/THU_VIEN/VAN_PHONG/BAN_GIAM_HIEU/TAI_KHOAN. OOD bỏ label hoặc dùng OOD. Không dùng hồ sơ thật. Mỗi intent 30 nhóm × 5 diễn đạt; trùng văn bản hoặc ID bị từ chối.

```powershell
python -m app.research.trainer prepare --input data/labeled-reviewed.json --ood data/ood-reviewed.json --output data/frozen-v1
python -m app.research.trainer run --dataset data/frozen-v1 --output research-artifacts/run-v1
```

Chạy từ `ai-service/`, môi trường Python 3.12 đã cài requirements và encoder cục bộ. Thư mục output phải chưa tồn tại để không ghi đè kết quả. Đặt RESEARCH_ARTIFACT_DIR trỏ đúng thư mục có 21 manifest/checkpoint sau thực nghiệm.

## Thiết kế được thực thi

- MiniLM cố định 384 chiều/L2, max input 128 token; encoder không được fine tune. Model chỉ nạp từ cache cục bộ.
- Ba MLP 384→128→ReLU→8; AdamW lr .001, weight decay .01, betas .9/.999, epsilon 1e-8; minibatch 8, clip norm 1.
- Các head nhỏ sao chép cùng model và optimizer state đã học phase 0; head lớn 384→384→8 phải học phase 0 riêng do kích thước khác. Seed và dữ liệu giữ giống nhau.
- Phase 0: 240 mẫu/20 epoch. Phase 1/2: mỗi đợt 240 mẫu, một lượt, không mất mẫu. Thứ tự lưu stream-{seed}.json; nhóm nền lần lượt dùng 60/15/15 mẫu mỗi intent; nhóm mới dùng đủ 90.
- Nhịp 1/4/8 tính trên minibatch mới; mỗi lần đến nhịp thực hiện đúng một optimizer step trên mean loss của buffer, rồi xóa buffer. Pending buffer được giữ qua ranh giới phase và checkpoint, không tự flush thay đổi thuật toán.
- Replay reservoir 64, lấy 8 quá khứ có hoàn lại khi nonempty, loss .5 mới + .5 replay, một bước tối ưu; reservoir được seed bằng dữ liệu phase 0 rồi chỉ nhận train mới.
- Bảy cấu hình như DATA-AND-API mục 5.5; ba seed 42/43/44. Lưu weights, optimizer, counter, buffer, reservoir và RNG Python/NumPy/Torch. Load `weights_only=True`.
- Split 720/240/240 theo nguyên nhóm; OOD 60/60 cũng cách ly nhóm. Manifest SHA-256 kiểm tra dữ liệu frozen.
- Chọn ngưỡng bằng validation ID/OOD với balanced acceptance/rejection. Chọn phiên bản phục vụ bằng validation Macro-F1, tie theo thứ tự chạy cố định. Không dùng test chọn model/ngưỡng. Kích hoạt cần admin/BGH duyệt; rollback bản đã duyệt có audit.

## Kết quả sẽ đo

Accuracy, Macro-F1, confusion matrix sau từng phase, accuracy từng intent, average forgetting, số optimizer steps, số mẫu được tính loss, thời gian cập nhật, MLP latency p95/median, kích thước/hash checkpoint, tỷ lệ từ chối ID/OOD. MLP latency **chưa bao gồm encoder và mạng**; HTTP/CPU <50 ms phải đo riêng trước nghiệm thu. Mục tiêu F1≥.80 là mục tiêu cần đo, không sửa kết quả để đạt.

UI `/portal/nghien-cuu-ai` hiển thị chỉ báo cáo MEASURED, không có dữ liệu thì empty state. Phản hồi cần consent và người khác duyệt nhãn/groupId; export chỉ dữ liệu approved. Không tự tái huấn luyện. Chia nhóm lại và lập phiên bản dataset mới trước khi đưa feedback vào thực nghiệm.
