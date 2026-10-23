// Facts taken from the product catalog "BSF_Catalog_V1.2" (user manual + warranty policy).
// Shared by the About, Warranty and Carbon pages so they stay consistent.

export const Cooperative = {
  name: 'Hợp tác xã Công nghệ nông nghiệp xanh và Tuần hoàn Đà Nẵng',
  shortName: 'HTX Nông nghiệp xanh & Tuần hoàn Đà Nẵng',
  address: '21 Nguyễn Đổng Chi, Phường Hòa Cường, Quận Hải Châu, Đà Nẵng',
  hotline: '0786153687',
  email: 'perla.lam1306@gmail.com',
};

export const Product = {
  name: 'Máy xử lý rác thải hữu cơ thông minh tại nguồn',
  specs: [
    { label: 'Dung tích rác tối đa', value: '65 – 68 lít' },
    { label: 'Năng suất xử lý rác', value: '4 – 5,5 kg/ngày' },
    { label: 'Nguồn cấp khuyến nghị', value: 'Adapter 12V DC 2,5A, jack 5.5' },
    { label: 'Công suất tiêu thụ', value: '5W – 20W' },
    { label: 'Truyền thông', value: 'Wi-Fi IEEE 802.11 b/g/n, 2.4GHz' },
    { label: 'Khung & vỏ', value: 'Khung thép V lỗ, vỏ hợp kim nhôm Composite nhựa' },
    { label: 'Kích thước khung ngoài', value: '100 × 55 × 95 cm' },
    { label: 'Kích thước khoang chứa', value: '70 × 45 × 35 cm' },
    { label: 'Nền tảng hỗ trợ', value: 'Website Dashboard' },
  ],
  features: [
    {
      title: 'Chuyển hóa sinh học nhanh & ít mùi',
      points: [
        'Giảm khối lượng rác hữu cơ sinh hoạt, ăn uống, phụ phẩm nhà bếp.',
        'Chuyển rác thải hữu cơ thành phân bón sinh học.',
      ],
    },
    {
      title: 'Điều hòa & giảm mùi hôi',
      points: [
        'Tự động kích hoạt quạt thông gió để giảm độ ẩm, giảm mùi.',
        'Than hoạt tính kết hợp vi sinh hạn chế mùi thoát ra.',
      ],
    },
    {
      title: 'Giám sát & quản lý thông minh',
      points: [
        'Một người dùng quản lý được nhiều thiết bị.',
        'Theo dõi khí thải, khối lượng rác theo thời gian thực trên Dashboard.',
        'Camera trong khoang chứa tự nhận diện độ đầy và giai đoạn phát triển của sâu.',
      ],
    },
    {
      title: 'Chuyển đổi số quản trị xanh (ESG)',
      points: [
        'Tự động tính và lưu khối lượng rác đã xử lý.',
        'Quy đổi lượng giảm phát thải khí nhà kính tương đương (CO₂e).',
        'Xuất báo cáo minh bạch các chỉ số ESG.',
      ],
    },
  ],
  // Daily throughput range from the spec sheet, used by the carbon estimate
  dailyKgMin: 4,
  dailyKgMax: 5.5,
};

export const WarrantyPolicy = {
  b2b: {
    audience: 'Nhà hàng, khách sạn, bếp ăn công nghiệp, doanh nghiệp dùng mô hình thuê bao/dịch vụ',
    points: [
      'Bảo hành toàn diện trọn đời trong suốt thời gian hiệu lực hợp đồng thuê bao/dịch vụ, cả phần cứng (bo mạch, nguồn) lẫn phần mềm (Cloud, Dashboard).',
      'Phản hồi sự cố trong 2 – 6 giờ kể từ khi hệ thống IoT cảnh báo hoặc khách hàng yêu cầu.',
      'Khắc phục tận nơi trong 24 giờ; lỗi bo mạch lõi hoặc hỏng kết cấu khoang ủ được đổi mới nguyên cụm ngay.',
      'Thay miễn phí 100% vật tư tiêu hao (module cảm biến khí MQ-4, cụm than hoạt tính) mỗi kỳ bảo dưỡng 3 tháng/lần.',
    ],
  },
  b2c: {
    audience: 'Hộ gia đình, cá nhân mua đứt thiết bị',
    items: [
      { group: 'Khối mạch điều khiển (vi điều khiển, relay, nguồn)', period: '12 tháng', handling: '1 đổi 1 trong 30 ngày đầu; sửa bo mạch chính, dây dẫn trong 11 tháng tiếp theo.' },
      { group: 'Linh kiện hao mòn (cảm biến MQ-4, cụm than hoạt tính)', period: '06 tháng', handling: 'Đổi mới miễn phí tối đa 2 lần; sau 6 tháng giảm 30% khi mua module thay nhanh.' },
      { group: 'Phần mềm & nền tảng (Web Dashboard, firmware OTA)', period: 'Trọn đời', handling: 'Nâng cấp thuật toán AI, vá lỗi, duy trì tài khoản giám sát miễn phí.' },
    ],
  },
  exclusions: [
    'Hư hỏng do rơi vỡ, va đập mạnh, thiên tai, hỏa hoạn, ngập nước hoặc côn trùng/động vật cắn dây điện bên ngoài khối ủ.',
    'Tự ý tháo nắp hộp điều khiển (rách tem niêm phong), tự sửa chữa hoặc thay đổi cấu trúc thiết bị.',
    'Cắm sai điện áp định mức; đổ hóa chất tẩy rửa mạnh, axit; bỏ rác vô cơ cứng (đá, kim loại, thủy tinh).',
    'Nạp rác vô cơ, rác cay, rác cứng (xương, hạt óc chó...) lâu ngày gây bít khung nuôi, ứ nước và chết sâu.',
  ],
  process: [
    { step: 'Gửi yêu cầu', detail: 'Báo cáo sự cố trên Web Dashboard hoặc gọi hotline CSKH của HTX.' },
    { step: 'Chẩn đoán từ xa', detail: 'Kỹ thuật HTX kiểm tra dữ liệu thiết bị để xác định sơ bộ nguyên nhân.' },
    { step: 'Xử lý', detail: 'Nội thành Đà Nẵng: kỹ thuật viên đến tận nơi trong 24h. B2C ngoại tỉnh: gửi module mới kèm video hướng dẫn, miễn phí vận chuyển.' },
  ],
};

export const UsageNotes = [
  'Đặt thùng trên nền khô ráo, bằng phẳng; không xịt rửa vào mạch điện, quạt thông gió.',
  'HTX ương ấu trùng đến 5 – 7 ngày tuổi (đường kính ~2 mm) trước khi nạp vào máy bàn giao.',
  'Sau 10 – 14 ngày nạp đúng khối lượng khuyến cáo, ấu trùng chuyển nâu sậm/đen và sẵn sàng thu hoạch.',
  'Chỉ nạp rác hữu cơ mềm (thức ăn thừa, rau củ quả); không nhồi quá 68 lít để tránh bít luồng khí và che camera AI.',
];
