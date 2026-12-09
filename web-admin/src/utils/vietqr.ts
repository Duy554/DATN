/**
 * Sinh nội dung mã VietQR (chuẩn EMVCo, NAPAS) có sẵn số tiền và nội dung chuyển khoản.
 * App ngân hàng quét mã sẽ tự điền tài khoản nhận, số tiền và nội dung.
 */

function tlv(id: string, value: string): string {
  return `${id}${value.length.toString().padStart(2, '0')}${value}`
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) theo yêu cầu của EMVCo */
export function crc16(input: string): string {
  let crc = 0xffff
  for (const byte of new TextEncoder().encode(input)) {
    crc ^= byte << 8
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

/** Nội dung chuyển khoản: chỉ chữ in hoa không dấu, số và khoảng trắng, tối đa 25 ký tự */
export function sanitizeTransferContent(content: string): string {
  return content
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .slice(0, 25)
}

export interface VietQrInput {
  /** Mã BIN ngân hàng (6 số), ví dụ 970436 */
  bin: string
  account: string
  amount: number
  content: string
}

export function vietQrPayload({ bin, account, amount, content }: VietQrInput): string {
  const beneficiary = tlv('00', bin) + tlv('01', account)
  const merchant = tlv('00', 'A000000727') + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA')
  const body =
    tlv('00', '01') +
    tlv('01', '12') + // QR động, dùng một lần cho một khoản thanh toán
    tlv('38', merchant) +
    tlv('53', '704') + // VND
    tlv('54', String(Math.round(amount))) +
    tlv('58', 'VN') +
    tlv('62', tlv('08', sanitizeTransferContent(content)))
  const withCrcTag = `${body}6304`
  return withCrcTag + crc16(withCrcTag)
}
