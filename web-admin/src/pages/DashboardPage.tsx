import { useEffect, useState } from 'react'
import { useDashboard } from '../api/queries.ts'
import { ErrorState, Loading } from '../components/PageState.tsx'
import { LockerModel3D } from '../components/model/LockerModel3D.tsx'
import { ago, clock, vnd } from '../utils/format.ts'

/** Tổng quan vừa một màn hình: 3 thẻ số liệu + mô hình 3D chiếm phần còn lại. */
export function DashboardPage() {
  const { data, isLoading, error, dataUpdatedAt } = useDashboard()
  const [alertsOpen, setAlertsOpen] = useState(false)

  useEffect(() => {
    if (!alertsOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setAlertsOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [alertsOpen])

  if (isLoading) return <Loading />
  if (error || !data) return <ErrorState error={error} />

  const fill = data.totalCount ? Math.round((data.rentedCount / data.totalCount) * 100) : 0

  return (
    <div className="page page-fit">
      <header className="page-head">
        <h1>Tổng quan</h1>
        <span className="muted small">Cập nhật {clock(new Date(dataUpdatedAt).toISOString())}</span>
      </header>

      <div className="kpis kpis-compact">
        <div className="kpi">
          <span className="kpi-label">Ngăn đang thuê</span>
          <div className="kpi-line">
            <b className="kpi-value">
              {data.rentedCount}/{data.totalCount}
            </b>
            <span className="kpi-sub">{fill}% lấp đầy</span>
          </div>
          <div className="meter" aria-hidden="true">
            <span style={{ width: `${fill}%` }} />
          </div>
        </div>
        <div className="kpi">
          <span className="kpi-label">Doanh thu hôm nay</span>
          <div className="kpi-line">
            <b className="kpi-value">{vnd(data.revenueToday)}</b>
            <span className="kpi-sub">{data.paidCount} giao dịch QR</span>
          </div>
        </div>
        <div className={data.openAlerts > 0 ? 'kpi kpi-warn kpi-pop' : 'kpi kpi-pop'}>
          <button
            type="button"
            className="kpi-button"
            onClick={() => setAlertsOpen((o) => !o)}
            aria-expanded={alertsOpen}
            disabled={data.alerts.length === 0}
          >
            <span className="kpi-label">Cảnh báo mở</span>
            <div className="kpi-line">
              <b className="kpi-value">{data.openAlerts}</b>
              <span className="kpi-sub">
                {data.alerts.length === 0 ? 'Không có cảnh báo' : alertsOpen ? 'Ẩn danh sách' : 'Xem danh sách ▾'}
              </span>
            </div>
          </button>
          {alertsOpen && data.alerts.length > 0 && (
            <ul className="alert-pop" role="list">
              {data.alerts.map((alert) => (
                <li key={`${alert.at}-${alert.text}`} className={`alert alert-${alert.severity}`}>
                  <span className="mono">{clock(alert.at)}</span>
                  {alert.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <section className="card model-card">
        <div className="card-head">
          <h2>
            Mô hình tủ {data.prototype.stationId} · {data.prototype.name}
          </h2>
          <span className={data.prototype.online ? 'pill p-ok' : 'pill p-bad'}>
            {data.prototype.online ? `Online · ${ago(data.prototype.lastHeartbeatAt)}` : 'Mất kết nối'}
          </span>
        </div>
        <LockerModel3D
          lockers={data.prototype.lockers}
          online={data.prototype.online}
          lastHeartbeatAt={data.prototype.lastHeartbeatAt}
        />
      </section>
    </div>
  )
}
