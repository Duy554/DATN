import { useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { BANK } from '../config.ts'
import { vnd } from '../utils/format.ts'
import { sanitizeTransferContent, vietQrPayload } from '../utils/vietqr.ts'

interface Props {
  amount: number
  transferCode: string
  size?: number
}

/** Mã VietQR có sẵn số tiền và nội dung chuyển khoản, kèm thông tin để chuyển tay. */
export function QrPayment({ amount, transferCode, size = 200 }: Props) {
  const content = sanitizeTransferContent(transferCode)
  const payload = useMemo(
    () => vietQrPayload({ bin: BANK.bin, account: BANK.account, amount, content }),
    [amount, content],
  )
  const [copied, setCopied] = useState<string | null>(null)

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(label)
    } catch {
      setCopied(null)
    }
  }

  return (
    <div className="qr-pay">
      <div className="qr-box">
        <QRCodeSVG value={payload} size={size} level="M" marginSize={2} title="Mã VietQR thanh toán" />
        <span className="qr-caption">Quét bằng app ngân hàng</span>
      </div>
      <dl className="kv qr-kv">
        <dt>Ngân hàng</dt>
        <dd>{BANK.bankName}</dd>
        <dt>Số tài khoản</dt>
        <dd className="mono">
          {BANK.account}
          <button type="button" className="link-btn" onClick={() => void copy('account', BANK.account)}>
            {copied === 'account' ? 'Đã chép' : 'Chép'}
          </button>
        </dd>
        <dt>Chủ tài khoản</dt>
        <dd>{BANK.accountName}</dd>
        <dt>Số tiền</dt>
        <dd className="amount">{vnd(amount)}</dd>
        <dt>Nội dung CK</dt>
        <dd className="mono transfer-code">
          {content}
          <button type="button" className="link-btn" onClick={() => void copy('code', content)}>
            {copied === 'code' ? 'Đã chép' : 'Chép'}
          </button>
        </dd>
      </dl>
      {BANK.isDemo && (
        <p className="note warn">
          Tài khoản demo, không chuyển tiền thật. Đặt VITE_BANK_ACCOUNT để dùng tài khoản của nhóm.
        </p>
      )}
    </div>
  )
}
