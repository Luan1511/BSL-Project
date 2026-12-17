export interface BinData {
  id: string;
  name: string;
  location: string;
  zone: string;
  lat: number | null;
  lng: number | null;
  status: 'normal' | 'warning' | 'critical' | 'inactive' | 'near_full' | 'full' | 'overload';
  fill: number;
  weight: number;
  ammonia: number;
  lastUpdate: string;
  // Số đo thật mới nhất (không bắt buộc, mock data không có)
  methane?: number | null;
  hasWeight?: boolean;
  gasText?: string;
}

export const MockData = {
  bins: [
    {
      id: 'BIN-001',
      name: 'Khu Vực A - Đường Chính',
      location: 'Đường Chính',
      zone: 'Khu A',
      lat: 16.068,
      lng: 108.225,
      status: 'normal',
      fill: 45,
      temp: 28.5,
      co2: 245,
      ammonia: 0.3,
      humidity: 55,
      lastUpdate: '2 phút trước',
    },
    {
      id: 'BIN-002',
      name: 'Khu Vực B - Chợ Trung Tâm',
      location: 'Chợ Trung Tâm',
      zone: 'Khu B',
      lat: 16.077,
      lng: 108.235,
      status: 'warning',
      fill: 78,
      temp: 31.2,
      co2: 412,
      ammonia: 0.8,
      humidity: 65,
      lastUpdate: '1 phút trước',
    },
    {
      id: 'BIN-003',
      name: 'Khu Vực C - Cảng',
      location: 'Bến Cảng',
      zone: 'Khu C',
      lat: 16.048,
      lng: 108.245,
      status: 'normal',
      fill: 32,
      temp: 26.8,
      co2: 198,
      ammonia: 0.2,
      humidity: 70,
      lastUpdate: '5 phút trước',
    },
    {
      id: 'BIN-004',
      name: 'Khu Vực D - Công Nghiệp',
      location: 'Khu Công Nghiệp',
      zone: 'Khu D',
      lat: 16.055,
      lng: 108.215,
      status: 'critical',
      fill: 95,
      temp: 34.1,
      co2: 612,
      ammonia: 2.1,
      humidity: 80,
      lastUpdate: 'Vừa xong',
    },
    {
      id: 'BIN-005',
      name: 'Khu Vực E - Bãi Biển',
      location: 'Khu Bãi Biển',
      zone: 'Khu E',
      lat: 16.072,
      lng: 108.243,
      status: 'normal',
      fill: 61,
      temp: 29.3,
      co2: 310,
      ammonia: 0.4,
      humidity: 72,
      lastUpdate: '3 phút trước',
    },
    {
      id: 'BIN-006',
      name: 'Khu Vực F - Quận Kinh Doanh',
      location: 'Quận Kinh Doanh',
      zone: 'Khu F',
      lat: 16.060,
      lng: 108.220,
      status: 'warning',
      fill: 88,
      temp: 32.1,
      co2: 480,
      ammonia: 1.1,
      humidity: 60,
      lastUpdate: '4 phút trước',
    },
      {
      id: 'BIN-007',
      name: 'Khu Vực G - Khu Dân Cư',
      location: 'Khu Dân Cư',
      zone: 'Khu G',
      lat: 16.050,
      lng: 108.230,
      status: 'inactive',
      fill: 15,
      weight: 7.5,
      ammonia: 0.1,
      lastUpdate: 'Ngừng hoạt động',
    },
  ] as BinData[],

  chartData: [
    { time: '00:00', temp: 26, co2: 180, ammonia: 0.3 },
    { time: '04:00', temp: 27, co2: 210, ammonia: 0.4 },
    { time: '08:00', temp: 29, co2: 280, ammonia: 0.8 },
    { time: '12:00', temp: 31, co2: 380, ammonia: 1.5 },
    { time: '16:00', temp: 30, co2: 350, ammonia: 2.1 },
    { time: '20:00', temp: 28, co2: 290, ammonia: 1.2 },
    { time: '24:00', temp: 26, co2: 200, ammonia: 0.5 },
  ]
};
