/** Linh kiện của cụm tủ 3 ngăn theo Chương 2 (thiết kế RevD2). */
export type PartKind =
  | 'body'
  | 'door'
  | 'lock'
  | 'switch'
  | 'loadcell'
  | 'oled'
  | 'keypad'
  | 'pcf'
  | 'board'
  | 'esp32'
  | 'relay'
  | 'tca'
  | 'rtc'
  | 'buck'
  | 'buzzer'
  | 'bus'

export interface PartInfo {
  name: string
  role: string
  iface: string
  count: string
  /** Nằm bên trong thân tủ: khi chọn sẽ bật chế độ nhìn xuyên */
  internal?: boolean
  /** Mỗi ngăn có một cái riêng (A1, A2, A3) */
  perLocker?: boolean
}

export const PARTS: Record<PartKind, PartInfo> = {
  body: {
    name: 'Thân tủ 3 ngăn',
    role: 'Khung tủ bằng tấm foam, chia 3 ngăn A1 – A3 (mô hình mẫu mục 2.4).',
    iface: '—',
    count: '1',
  },
  door: {
    name: 'Cửa ngăn tủ',
    role: 'Cửa bản lề trái. Trạng thái cửa chỉ được xác nhận qua micro-switch.',
    iface: 'Cơ khí',
    count: '3',
    perLocker: true,
  },
  lock: {
    name: 'Khóa điện từ solenoid 12 V',
    role: 'Chốt cửa ngăn, nhả khi relay cấp nguồn. Không tự mở khi mất mạng hoặc khởi động lại.',
    iface: 'Relay SRD-05VDC-SL-C ← GPIO ESP32',
    count: '3',
    internal: true,
    perLocker: true,
  },
  switch: {
    name: 'Công tắc hành trình (micro-switch)',
    role: 'Báo cửa OPEN / CLOSED về ESP32; nghiệp vụ chỉ cập nhật khi có tín hiệu này.',
    iface: 'GPIO đầu vào, có lọc nhiễu',
    count: '3',
    internal: true,
    perLocker: true,
  },
  loadcell: {
    name: 'Load Cell + HX711',
    role: 'Phát hiện đồ trong ngăn. Đang kiểm chứng, chưa dùng làm bằng chứng ngăn trống.',
    iface: 'HX711: DOUT / PD_SCK, ADC 24 bit',
    count: '3',
    internal: true,
    perLocker: true,
  },
  oled: {
    name: 'Màn hình OLED SSD1306 0,96"',
    role: 'Hiển thị hướng dẫn, mã QR và trạng thái ngăn ngay tại tủ.',
    iface: 'I²C qua TCA9548A, mỗi ngăn một kênh',
    count: '3',
    perLocker: true,
  },
  keypad: {
    name: 'Bàn phím ma trận 4×4',
    role: 'Nhập mã PIN ngoại tuyến khi tủ mất kết nối mạng.',
    iface: 'Cáp dẹt → PCF8574',
    count: '3',
    perLocker: true,
  },
  pcf: {
    name: 'Module PCF8574',
    role: 'Mở rộng 8 chân I/O qua I²C để quét bàn phím, tiết kiệm GPIO của ESP32.',
    iface: 'Bus I²C chung',
    count: '3',
    perLocker: true,
  },
  board: {
    name: 'Bo mạch điều khiển (PCB RevD2)',
    role: 'Bo chính gom ESP32, relay, RTC, phân kênh I²C và nguồn trên một mạch in.',
    iface: 'Nguồn 12 V vào, terminal ra khóa',
    count: '1',
  },
  esp32: {
    name: 'ESP32 DevKit V1 (30 chân, USB-C)',
    role: 'Bộ điều khiển trung tâm của cụm 3 ngăn: Wi-Fi, MQTT, điều khiển khóa, đọc cảm biến.',
    iface: 'Wi-Fi 2,4 GHz · MQTT QoS 1',
    count: '1',
  },
  relay: {
    name: 'Relay SRD-05VDC-SL-C',
    role: 'Đóng cắt nguồn 12 V cho khóa solenoid, mỗi ngăn một kênh.',
    iface: 'Cuộn 5 VDC, tiếp điểm SPDT',
    count: '3',
    perLocker: true,
  },
  tca: {
    name: 'Bộ phân kênh I²C TCA9548A',
    role: 'Cho ESP32 truy cập riêng 3 màn hình OLED trùng địa chỉ I²C.',
    iface: 'I²C chung → 8 kênh',
    count: '1',
  },
  rtc: {
    name: 'Đồng hồ thời gian thực DS3231',
    role: 'Giữ giờ khi mất mạng để kiểm tra mã PIN TOTP ngoại tuyến (bước 120 giây).',
    iface: 'I²C chung · pin dự phòng',
    count: '1',
  },
  buck: {
    name: 'Mạch hạ áp LM2596',
    role: 'Hạ 12 V xuống 5 V cho ESP32 và cuộn relay.',
    iface: 'Nguồn DC-DC',
    count: '1',
  },
  buzzer: {
    name: 'Còi báo (buzzer)',
    role: 'Báo nhập đúng / sai và cảnh báo cửa mở quá lâu.',
    iface: 'GPIO',
    count: '1',
  },
  bus: {
    name: 'Dây bus I²C (SDA / SCL)',
    role: 'Nối các module PCF8574 ở mặt trước về bo điều khiển trên nóc tủ.',
    iface: 'SDA · SCL · 5 V · GND',
    count: '1 tuyến',
  },
}

/** Gợi ý thao tác thử cho từng linh kiện */
export const TRY_IT: Record<PartKind, string> = {
  body: 'Bấm vào từng bộ phận của tủ để thử.',
  door: 'Bấm lần nữa vào cửa để mở khóa / đóng cửa. Thử "cạy cửa" để thấy cảnh báo Nhầm lẫn.',
  lock: 'Cấp điện 1,5 giây để thấy chốt rút vào rồi bật ra lại.',
  switch: 'Mở / đóng cửa để thấy cần gạt bị ép và trạng thái OPEN / CLOSED.',
  loadcell: 'Mở cửa, đặt đồ vào ngăn để HX711 đọc khối lượng.',
  oled: 'Bấm lần nữa vào màn để đổi giữa trạng thái và mã QR.',
  keypad: 'Bấm trực tiếp phím trên mô hình hoặc bàn phím bên dưới. # xác nhận, * xóa.',
  pcf: 'Bấm phím trên bàn phím để thấy PCF8574 đọc hàng / cột qua I²C.',
  board: 'Chọn từng linh kiện trên bo để thử.',
  esp32: 'Ngắt Wi-Fi hoặc khởi động lại để xem tủ phản ứng thế nào.',
  relay: 'Bấm lần nữa vào relay để đóng mạch khóa 1,5 giây.',
  tca: 'Chọn kênh để chỉ một màn OLED nhận dữ liệu.',
  rtc: 'Thử ngắt nguồn 12 V: đồng hồ vẫn chạy nhờ pin.',
  buck: 'Xem điện áp vào / ra và dòng tăng khi relay hoạt động.',
  buzzer: 'Phát tiếng bíp xác nhận hoặc báo lỗi.',
  bus: 'Quét bus để liệt kê địa chỉ các module I²C.',
}

/** Thứ tự hiển thị trong danh sách linh kiện */
export const PART_ORDER: PartKind[] = [
  'esp32',
  'board',
  'relay',
  'lock',
  'switch',
  'oled',
  'tca',
  'keypad',
  'pcf',
  'rtc',
  'loadcell',
  'buck',
  'buzzer',
  'bus',
  'door',
  'body',
]
