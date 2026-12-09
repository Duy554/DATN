import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { errorMessage } from '../../api/client.ts'
import { useCreateRental, useQuote, useSimulatePaid, useStations } from '../../api/queries.ts'
import { QrPayment } from '../../components/QrPayment.tsx'
import { vnd } from '../../utils/format.ts'

const DURATIONS = [30, 60, 90, 120, 180, 240]

function label(minutes: number) {
  if (minutes < 60) return `${minutes} phút`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h} giờ ${m}` : `${h} giờ`
}

export function BookPage() {
  const { stationId } = useParams()
  const navigate = useNavigate()
  const stations = useStations()
  const [minutes, setMinutes] = useState(90)
  const quote = useQuote(stationId, minutes)
  const create = useCreateRental()
  const paid = useSimulatePaid()

  const station = stations.data?.find((s) => s.id === stationId)
  const created = create.data

  if (created) {
    return (
      <div className="stack">
        <h2 className="user-h">Thanh toán phiên {created.rental.id}</h2>
        <p className="muted small">
          Ngăn {created.rental.stationId}/{created.rental.lockerNo} được giữ cho bạn. Chuyển khoản đúng số
          tiền và nội dung để hệ thống tự xác nhận.
        </p>
        <QrPayment amount={created.payment.amount} transferCode={created.payment.code} size={180} />
        <button
          type="button"
          className="btn btn-primary"
          disabled={paid.isPending}
          onClick={async () => {
            await paid.mutateAsync(created.payment.code)
            navigate(`/u/rentals/${created.rental.id}`)
          }}
        >
          Tôi đã chuyển khoản (mô phỏng)
        </button>
        {paid.error && <p className="note error">{errorMessage(paid.error)}</p>}
      </div>
    )
  }

  return (
    <div className="stack">
      <Link to="/u" className="link-btn">
        ← Chọn tủ khác
      </Link>
      <h2 className="user-h">Đặt tủ · {station ? `${station.id} ${station.name}` : stationId}</h2>
      <span className="muted small">Chọn thời lượng</span>
      <div className="slot-grid">
        {DURATIONS.map((d) => (
          <button
            key={d}
            type="button"
            className={d === minutes ? 'slot active' : 'slot'}
            onClick={() => setMinutes(d)}
          >
            {label(d)}
          </button>
        ))}
      </div>

      <div className="price-box">
        {quote.data ? (
          <>
            <div>
              <span>Đơn giá</span>
              <span>{vnd(quote.data.hourlyRate)}/giờ</span>
            </div>
            <div>
              <span>Thời lượng tính phí</span>
              <span>{quote.data.billableMinutes} phút</span>
            </div>
            <div>
              <span>Hệ số giá k</span>
              <span>{quote.data.k.toLocaleString('vi-VN')}</span>
            </div>
            <div className="total">
              <span>Tạm tính</span>
              <span>{vnd(quote.data.rentalFee)}</span>
            </div>
          </>
        ) : quote.error ? (
          <span className="text-bad">{errorMessage(quote.error)}</span>
        ) : (
          <span className="muted">Đang tính giá…</span>
        )}
      </div>
      <p className="muted small">
        Tối thiểu 20 phút. Ân hạn 10 phút; quá hạn tính theo phút, tối đa bằng 30 phút thuê.
      </p>
      <button
        type="button"
        className="btn btn-primary"
        disabled={!stationId || create.isPending}
        onClick={() => stationId && create.mutate({ stationId, minutes })}
      >
        {create.isPending ? 'Đang giữ ngăn…' : 'Đặt và lấy mã QR thanh toán'}
      </button>
      {create.error && <p className="note error">{errorMessage(create.error)}</p>}
    </div>
  )
}
