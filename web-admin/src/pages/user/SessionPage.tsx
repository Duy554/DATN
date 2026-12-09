import { Link, useParams } from 'react-router'
import { QRCodeSVG } from 'qrcode.react'
import { errorMessage } from '../../api/client.ts'
import { useRental, useRentalAction, useSimulatePaid } from '../../api/queries.ts'
import { ErrorState, Loading } from '../../components/PageState.tsx'
import { QrPayment } from '../../components/QrPayment.tsx'
import { countdown, vnd } from '../../utils/format.ts'
import { useNow } from '../../utils/useNow.ts'

export function SessionPage() {
  const { rentalId } = useParams()
  const rental = useRental(rentalId)
  const action = useRentalAction(rentalId ?? '')
  const paid = useSimulatePaid()
  const now = useNow()

  if (rental.isLoading) return <Loading />
  if (rental.error || !rental.data) return <ErrorState error={rental.error} />
  const r = rental.data

  if (r.status === 'AWAITING_PAYMENT') {
    return (
      <div className="stack">
        <h2 className="user-h">Phiên {r.id} · chờ chuyển khoản</h2>
        <QrPayment amount={r.amount} transferCode={r.transferCode} size={180} />
        <button
          type="button"
          className="btn btn-primary"
          disabled={paid.isPending}
          onClick={() => paid.mutate(r.transferCode)}
        >
          Tôi đã chuyển khoản (mô phỏng)
        </button>
      </div>
    )
  }

  if (r.status === 'COMPLETED') {
    return (
      <div className="stack">
        <h2 className="user-h">Phiên {r.id} đã kết thúc</h2>
        <p>
          Ngăn {r.stationId}/{r.lockerNo} đã được trả. Tổng thanh toán {vnd(r.amount)}.
        </p>
        <Link to="/u" className="btn btn-primary">
          Đặt tủ mới
        </Link>
      </div>
    )
  }

  return (
    <div className="stack center-text">
      <h2 className="user-h">
        Phiên {r.id} · ngăn {r.stationId}/{r.lockerNo}
      </h2>
      <div className="qr-box qr-open">
        <QRCodeSVG value={r.qrToken} size={170} marginSize={2} title="Mã QR mở tủ" />
      </div>
      <span className="muted small">Đưa mã vào camera tại tủ. Mã đổi sau mỗi 60 giây.</span>
      <div className="countdown">{countdown(r.endsAt, now)}</div>
      <span className="muted small">thời gian còn lại</span>
      <button
        type="button"
        className="btn btn-primary"
        disabled={action.isPending}
        onClick={() => action.mutate('open')}
      >
        {r.status === 'RESERVED' ? 'Mở ngăn để gửi đồ' : 'Mở ngăn lấy đồ'}
      </button>
      <button
        type="button"
        className="btn"
        disabled={action.isPending || r.status !== 'ACTIVE'}
        onClick={() => action.mutate('return')}
      >
        Trả tủ
      </button>
      {action.data && (
        <p className="note">
          Đã gửi lệnh tới tủ (cmdId <span className="mono">{action.data.cmdId.slice(0, 8)}</span>).
        </p>
      )}
      {action.error && <p className="note error">{errorMessage(action.error)}</p>}
    </div>
  )
}
