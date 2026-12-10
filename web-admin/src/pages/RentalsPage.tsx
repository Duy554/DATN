import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useStaffRentals } from '../api/queries.ts'
import type { PaymentStatus, RentalStatus, StaffRental } from '../api/types.ts'
import { ErrorState, Loading } from '../components/PageState.tsx'
import { dateTime, remaining, vnd } from '../utils/format.ts'
import { useNow } from '../utils/useNow.ts'

const STATUS_LABEL: Record<RentalStatus, string> = {
  AWAITING_PAYMENT: 'Chờ thanh toán',
  RESERVED: 'Đã đặt, chưa gửi đồ',
  ACTIVE: 'Đang gửi đồ',
  COMPLETED: 'Đã trả tủ',
}
const STATUS_PILL: Record<RentalStatus, string> = {
  AWAITING_PAYMENT: 'p-warn',
  RESERVED: 'p-acc',
  ACTIVE: 'p-ok',
  COMPLETED: 'p-idle',
}
const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  PENDING: 'Chờ chuyển khoản',
  PAID: 'Đã nhận tiền',
  REFUNDED: 'Đã hoàn tiền',
}

type Filter = 'OPEN' | 'OVERDUE' | 'ALL' | RentalStatus

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'OPEN', label: 'Đang mở' },
  { value: 'OVERDUE', label: 'Quá hạn' },
  { value: 'AWAITING_PAYMENT', label: STATUS_LABEL.AWAITING_PAYMENT },
  { value: 'COMPLETED', label: STATUS_LABEL.COMPLETED },
  { value: 'ALL', label: 'Tất cả' },
]

/** Phiên còn giữ ngăn mà đã qua giờ kết thúc */
function isOverdue(r: StaffRental, now: number) {
  return r.status !== 'COMPLETED' && new Date(r.endsAt).getTime() < now
}

function matches(r: StaffRental, q: string) {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  return [r.renter, r.id, r.transferCode, `${r.stationId}/${r.lockerNo}`].some((v) =>
    v.toLowerCase().includes(needle),
  )
}

function byFilter(r: StaffRental, filter: Filter, now: number) {
  if (filter === 'ALL') return true
  if (filter === 'OPEN') return r.status !== 'COMPLETED'
  if (filter === 'OVERDUE') return isOverdue(r, now)
  return r.status === filter
}

function statusPill(r: StaffRental, now: number) {
  return isOverdue(r, now)
    ? { cls: 'p-bad', label: 'Quá hạn' }
    : { cls: STATUS_PILL[r.status], label: STATUS_LABEL[r.status] }
}

/**
 * Tra cứu phiên thuê (STAFF, ADMIN): hỗ trợ khách theo tài khoản, mã phiên, mã chuyển khoản
 * hoặc ngăn tủ. Cấp PIN ngoại tuyến / mở khẩn cấp vẫn thực hiện ở màn Giám sát.
 */
export function RentalsPage() {
  const rentals = useStaffRentals()
  const { rentalId } = useParams()
  const navigate = useNavigate()
  const now = useNow(30_000)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('OPEN')

  if (rentals.isLoading) return <Loading />
  if (rentals.error || !rentals.data) return <ErrorState error={rentals.error} />

  const all = rentals.data
  const rows = all.filter((r) => matches(r, query) && byFilter(r, filter, now))
  const selected = all.find((r) => r.id === rentalId)
  const overdueCount = all.filter((r) => isOverdue(r, now)).length
  const selectedPill = selected && statusPill(selected, now)

  return (
    <div className="page">
      <header className="page-head">
        <h1>Tra cứu phiên thuê</h1>
        <span className="muted">Hỗ trợ khách: tìm phiên, kiểm tra thanh toán và hạn trả tủ</span>
      </header>

      <div className="filters">
        <label htmlFor="rental-q">
          Tìm kiếm
          <input
            id="rental-q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tài khoản, R-1099, SLK1099, TU-01/A3…"
          />
        </label>
        <div className="chips" role="group" aria-label="Lọc theo trạng thái">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={filter === f.value ? 'chip active' : 'chip'}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
              {f.value === 'OVERDUE' && overdueCount > 0 && ` (${overdueCount})`}
            </button>
          ))}
        </div>
      </div>

      <div className="pay-layout">
        <section className="card" aria-live="polite">
          <div className="card-head">
            <h2>{selected ? `Phiên ${selected.id}` : 'Chi tiết phiên'}</h2>
            {selectedPill && <span className={`pill ${selectedPill.cls}`}>{selectedPill.label}</span>}
          </div>
          {selected ? (
            <RentalDetail rental={selected} now={now} />
          ) : (
            <p className="muted">Chọn một phiên trong danh sách để xem chi tiết và thao tác hỗ trợ.</p>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Danh sách phiên</h2>
            <span className="muted small">{rows.length} phiên</span>
          </div>
          {rows.length === 0 ? (
            <p className="muted">Không có phiên nào khớp điều kiện tìm kiếm.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Mã phiên</th>
                    <th>Người thuê</th>
                    <th>Ngăn</th>
                    <th>Kết thúc</th>
                    <th className="num">Số tiền</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const pill = statusPill(r, now)
                    return (
                      <tr
                        key={r.id}
                        className={r.id === rentalId ? 'row-selected' : undefined}
                        onClick={() => navigate(`/rentals/${r.id}`)}
                      >
                        <td className="mono">{r.id}</td>
                        <td>{r.renter}</td>
                        <td className="mono">
                          {r.stationId}/{r.lockerNo}
                        </td>
                        <td className="mono">
                          {dateTime(r.endsAt)}
                          {r.status !== 'COMPLETED' && (
                            <small className="muted"> · {remaining(r.endsAt, now)}</small>
                          )}
                        </td>
                        <td className="num">{vnd(r.amount)}</td>
                        <td>
                          <span className={`pill ${pill.cls}`}>{pill.label}</span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function RentalDetail({ rental: r, now }: { rental: StaffRental; now: number }) {
  const open = r.status !== 'COMPLETED'
  return (
    <>
      <dl className="kv">
        <dt>Người thuê</dt>
        <dd>{r.renter}</dd>
        <dt>Ngăn tủ</dt>
        <dd className="mono">
          {r.stationId}/{r.lockerNo}
        </dd>
        <dt>Bắt đầu</dt>
        <dd className="mono">{dateTime(r.startsAt)}</dd>
        <dt>Kết thúc</dt>
        <dd className="mono">
          {dateTime(r.endsAt)}
          {open && ` (${remaining(r.endsAt, now)})`}
        </dd>
        <dt>Thời lượng</dt>
        <dd>{r.minutes} phút</dd>
        <dt>Số tiền</dt>
        <dd>{vnd(r.amount)}</dd>
        <dt>Mã chuyển khoản</dt>
        <dd className="mono">{r.transferCode}</dd>
        <dt>Thanh toán</dt>
        <dd>{PAYMENT_LABEL[r.paymentStatus]}</dd>
      </dl>

      {r.status === 'AWAITING_PAYMENT' && (
        <p className="note warn">Khách chưa thanh toán nên chưa mở được ngăn. Đối soát ở màn Thanh toán.</p>
      )}
      {isOverdue(r, now) && (
        <p className="note error">Phiên đã quá hạn. Áp dụng phụ phí theo chính sách trước khi cho lấy đồ.</p>
      )}

      <div className="actions">
        {open && (
          <Link className="btn btn-primary" to={`/monitor/${r.stationId}`}>
            Xem ngăn {r.lockerNo} trên Giám sát
          </Link>
        )}
        <Link className="btn" to="/payments">
          Xem thanh toán
        </Link>
      </div>
      {open && (
        <p className="muted small">
          Cần cấp PIN ngoại tuyến hoặc mở khẩn cấp: chọn ngăn {r.lockerNo} trên màn Giám sát sau khi đã xác minh
          danh tính khách.
        </p>
      )}
    </>
  )
}
