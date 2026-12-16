# Lứa nuôi, ảnh mỗi ngày và dự báo thu hoạch

## Giao diện vận hành

Trong **Điều khiển thùng → Lứa đang nuôi**, đặt sâu vào thùng rồi nhập **kg sâu ban đầu** và **tuổi sau nở**. Bấm **Bắt đầu lứa** trước khi nạp rác. BSL dùng giờ máy chủ, đặt tên **Lứa số 1**, **Lứa số 2** theo từng thùng và tự làm mới nhật ký. Mỗi ngày có một dòng, gồm cả ngày thiếu ảnh hoặc số cân. **Kết thúc lứa** chốt hồ sơ và mở trang **Lịch sử nuôi**. Có thể truy cập lại trang này từ thanh điều hướng.

## Nhận ảnh và giữ hồ sơ

- Thùng quyết định khi nào chụp. BSL tiếp nhận tối đa một ảnh hợp lệ cho mỗi thùng mỗi ngày UTC+7 qua `POST /devices/{id}/images/upload` (multipart) hoặc `POST /devices/{id}/images` sau khi tải object lên MinIO. Ngày chụp được ưu tiên nếu thiết bị gửi `captured_at` có timezone. Nếu chỉ có giờ nhận, báo cáo ghi rõ nguồn thời gian.
- Chọn `capture_event_id` duy nhất mỗi lần chụp và gửi lại cùng mã khi retry. Với metadata, `object_key` phải thuộc `devices/<UUID thùng>/`. BSL lưu bản sao riêng cho ngày đã nhận, để firmware có thể dùng lại tên tệp. Có thể gửi JPEG, PNG hoặc WebP tối đa 16 MiB.
- Ảnh đã nhận lại cùng ngày trả về cùng ID. Ảnh khác cùng ngày trả 409 `camera_day_full`, kể cả khi vừa đổi lứa. Ảnh đến trễ có giờ chụp được xét theo khoảng `[loaded_at, ended_at)`. Ngày đổi lứa, ảnh thiếu giờ chụp chỉ hiện ở lịch sử thiết bị nếu không xác định được lứa. Dữ liệu ảnh trước migration được giữ nguyên và ảnh đến sớm nhất mỗi ngày giữ chỗ của ngày đó.
- **Xem thông tin** có kết quả AI, tuổi và dự báo tại mốc ảnh. Ảnh mới vẫn được xử lý khi chưa xác định được lứa. Cả nhật ký và ảnh dùng quyền của thùng. Khi kết thúc, BSL lưu báo cáo cân và dự báo theo ngày để dữ liệu thô hết hạn cũng không làm mất hồ sơ. Ảnh đến trễ hoặc công việc AI còn chờ có thể bổ sung kết quả ảnh vào lứa cũ.

## Hiệu chuẩn cân cho thùng thử

Cân đo tổng khối lượng trong thùng. Firmware gửi trường `weight` qua telemetry và có thể gửi `time` theo ISO 8601 có timezone. Đo hệ số đổi kg, trọng lượng bì và mức nhiễu bằng quả cân chuẩn. Nếu firmware gửi gram thì hệ số đổi sang kg là 0,001. Sau khi tạo lứa, cho cân đủ thời gian ổn định trước lần nạp đầu. Duy trì lấy mẫu đủ để mỗi mặt cân ổn định có ít nhất ba mẫu trải trên 10 giây. BSL chỉ tính bước tăng giữa hai mức ổn định. Đoạn mất mẫu dài hoặc bước giảm đột ngột làm giảm độ phủ của báo cáo.

Quản trị viên cấu hình hồ sơ theo thùng bằng `PUT /devices/{id}/rearing-scale`. Hồ sơ áp dụng cho lứa kế tiếp và được chốt riêng trong mỗi lứa. Giá trị dưới đây chỉ là mẫu API, cần thay bằng kết quả đo của thùng thử.

```json
{
  "version": "scale-pilot-v1",
  "kg_per_unit": 1,
  "tare_kg": 1,
  "noise_kg": 0.025,
  "minimum_step_kg": 0.1,
  "max_gap_seconds": 120
}
```

Khi chưa hiệu chuẩn, dashboard hiện **Chưa đủ dữ liệu**. Sau khi có hồ sơ cân, hệ thống tính rác nạp trong ngày và lũy kế. Bước tăng được gán theo thời điểm bắt đầu mặt cân mới, và chỉ xuất hiện sau khi mặt cân đó ổn định. Các phần đo được trong đoạn có hụt dữ liệu được ghi **Dữ liệu một phần**.

## Hiệu chuẩn dự báo

- `best.pt` hiện nhận **ấu trùng** và **tiền nhộng**, dùng YOLO 640, confidence 0.262, IoU 0.7. Nhãn `0` và `1` được ánh xạ theo `metrics.json`. Precision tiền nhộng 40%, recall 4,2% trên 6 ảnh test. Bản này chạy lịch theo tuổi với model hiện tại. Nhộng/kén và kiểm tra tăng kích thước cần ảnh gán nhãn theo lứa và chuẩn kích thước trong khung hình.
- Sau khi kiểm chứng ở các lứa độc lập, có thể cấp `vision_validation` cùng hồ sơ thùng, với mã phiên bản, cấu hình, SHA256, số lứa kiểm thử, tài liệu đối chiếu, precision/recall từ 0,8 và sai số ngày tối đa 2. Bộ dự báo chỉ hiệu chỉnh sớm lịch làm thức ăn và thu tự bò khi hai ngày riêng biệt có ảnh đủ chất lượng và tín hiệu từ đúng model. Cửa sổ gốc luôn được giữ.
- Nhóm thử nghiệm cân riêng sâu, rác chưa ăn và phần dư, đo độ ẩm, đối chiếu mẫu không có sâu để hiệu chuẩn tỷ lệ chuyển đổi. Cấu hình `mass_calibration` chứa các kịch bản hệ số đã đối chiếu trên lứa độc lập và sai số từng chỉ số. Mô hình bảo toàn chất khô, dùng số cân theo mốc thời gian và hiển thị dải ước tính cho chỉ số có sai số tương đối đủ ngưỡng. Dự báo sản lượng dùng kịch bản không nạp thêm rác từ thời điểm xem. Không đặt hệ số sản xuất mặc định cho thùng chưa có dữ liệu thử.

## Chạy local

Sao lưu PostgreSQL trước khi nâng cấp. DB cũ khởi tạo bằng SQL cần xác nhận mốc Alembic trước khi dùng `upgrade head`. Chạy backend, frontend và worker bằng hai file Compose, giữ `best.pt` trong volume chỉ đọc. Bản local dùng `http://127.0.0.1:3001`.

```powershell
docker compose -f docker-compose.yaml -f docker-compose.harvest.yaml run --rm --no-deps backend alembic upgrade head
docker compose -f docker-compose.yaml -f docker-compose.harvest.yaml up -d --build
```

Kiểm thử tích hợp yêu cầu DB thử đã migrate và `REARING_INTEGRATION=1`. Kiểm thử mô hình thật dùng `backend/tests/harvest_model_smoke.py` với model ở `/models/best.pt` và ảnh thử tại `/samples/1.jpg`.
