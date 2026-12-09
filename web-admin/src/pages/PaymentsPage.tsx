import { useState } from 'react'
import { errorMessage } from '../api/client.ts'
import { useConfirmPayment, usePayments } from '../api/queries.ts'
import type { PaymentStatus } from '../api/types.ts'
import { ErrorState, Loading } from '../components/PageState.tsx'
import { QrPayment } from '../components/QrPayment.tsx'
import { dateTime, vnd } from '../utils/format.ts'

const STATUS_LABEL: Record<PaymentStatus, string> = {
  PENDING: 'Chờ chuyển khoản',
  PAID: 'Đã nhận tiền',
  REFUNDED: 'Đã hoàn tiền',
}
const STATUS_PILL: Record<PaymentStatus, string> = {
  PENDING: 'p-warn',
  PAID: 'p-ok',
  REFUNDED: 'p-idle',
}

type Filter = 'ALL' | PaymentStatus

export function PaymentsPage() {
  const payments = usePayments()
  const confirm = useConfirmPayment()
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('ALL')

  if (payments.isLoading) return <Loading />
  if (payments.error || !payments.data) return <ErrorState error={payments.error} />

  const all = payments.data
  const rows = filter === 'ALL' ? all : all.filter((p) => p.status === filter)
  const current = all.find((p) => p.code === selectedCode) ?? all.find((p) => p.status === 'PENDING')
  const paidTotal = all.filter((p) => p.status === 'PAID').reduce((sum, p) => sum + p.amount, 0)
  const pendingTotal = all.filter((p) => p.status === 'PENDING').reduce((sum, p) => sum + p.amount, 0)

  return (
    <div className="page">
      <header className="page-head">
        <h1>Thanh toán</h1>
        <span className="muted">Thanh toán mô phỏng qua mã VietQR, đúng phạm vi đề tài</span>
      </header>

      <div className="pay-layout">
        <section className="card">
          <div className="card-head">
            <h2>Mã QR chuyển khoản</h2>
            {current && (
              <span className={`pill ${STATUS_PILL[current.status]}`}>{STATUS_LABEL[current.status]}</span>
            )}
          </div>
          {current ? (
            <>
              <p className="muted small">
                Phiên {current.rentalId} · ngăn {current.stationId}/{current.lockerNo} · người thuê{' '}
                {current.renter}
              </p>
              <QrPayment amount={current.amount} transferCode={current.code} />
              {current.status === 'PENDING' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={confirm.isPending}
                  onClick={() => confirm.mutate(current.code)}
                >
                  Xác nhận đã nhận tiền (mô phỏng)
                </button>
              )}
              {confirm.error && <p className="note error">{errorMessage(confirm.error)}</p>}
            </>
          ) : (
            <p className="muted">Không có khoản nào chờ thanh toán. Chọn một dòng trong nhật ký để xem lại mã.</p>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Nhật ký giao dịch</h2>
            <div className="chips">
              {(['ALL', 'PENDING', 'PAID', 'REFUNDED'] as Filter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={filter === f ? 'chip active' : 'chip'}
                  onClick={() => setFilter(f)}
                >
                  {f === 'ALL' ? 'Tất cả' : STATUS_LABEL[f]}
                </button>
              ))}
            </div>
          </div>
          <div className="totals">
            <span>
              Đã nhận: <b>{vnd(paidTotal)}</b>
            </span>
            <span>
              Chờ chuyển khoản: <b>{vnd(pendingTotal)}</b>
            </span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Thời điểm</th>
                  <th>Mã CK</th>
                  <th>Phiên / ngăn</th>
                  <th>Người thuê</th>
                  <th className="num">Số tiền</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr
                    key={p.code}
                    className={current?.code === p.code ? 'row-selected' : undefined}
                    onClick={() => setSelectedCode(p.code)}
                  >
                    <td className="mono">{dateTime(p.paidAt ?? p.createdAt)}</td>
                    <td className="mono">{p.code}</td>
                    <td>
                      {p.rentalId} · {p.stationId}/{p.lockerNo}
                    </td>
                    <td>{p.renter}</td>
                    <td className="num">{vnd(p.amount)}</td>
                    <td>
                      <span className={`pill ${STATUS_PILL[p.status]}`}>{STATUS_LABEL[p.status]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
