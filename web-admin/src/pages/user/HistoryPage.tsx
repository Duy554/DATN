import { Link } from 'react-router'
import { useMyRentals } from '../../api/queries.ts'
import type { RentalStatus } from '../../api/types.ts'
import { ErrorState, Loading } from '../../components/PageState.tsx'
import { dateTime, vnd } from '../../utils/format.ts'

const STATUS_LABEL: Record<RentalStatus, string> = {
  AWAITING_PAYMENT: 'Chờ chuyển khoản',
  RESERVED: 'Đã đặt',
  ACTIVE: 'Đang gửi đồ',
  COMPLETED: 'Đã trả tủ',
}

export function HistoryPage() {
  const rentals = useMyRentals()
  if (rentals.isLoading) return <Loading />
  if (rentals.error || !rentals.data) return <ErrorState error={rentals.error} />

  return (
    <div className="stack">
      <h2 className="user-h">Lịch sử thuê và thanh toán</h2>
      {rentals.data.length === 0 && <p className="muted">Bạn chưa thuê tủ lần nào.</p>}
      {rentals.data.map((r) => (
        <Link key={r.id} to={`/u/rentals/${r.id}`} className="history-row">
          <div>
            <b>
              {r.id} · {r.stationId}/{r.lockerNo}
            </b>
            <small>
              {dateTime(r.startsAt)} · {r.minutes} phút · CK {r.transferCode}
            </small>
          </div>
          <div className="history-right">
            <b>{vnd(r.amount)}</b>
            <small>{STATUS_LABEL[r.status]}</small>
          </div>
        </Link>
      ))}
    </div>
  )
}
