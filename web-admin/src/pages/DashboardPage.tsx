import { useDashboard } from '../api/queries.ts'
import { ErrorState, Loading } from '../components/PageState.tsx'
import { LockerModel3D } from '../components/model/LockerModel3D.tsx'
import { ago, clock, vnd } from '../utils/format.ts'

export function DashboardPage() {
  const { data, isLoading, error, dataUpdatedAt } = useDashboard()
  if (isLoading) return <Loading />
  if (error || !data) return <ErrorState error={error} />

  const fill = data.totalCount ? Math.round((data.rentedCount / data.totalCount) * 100) : 0

  return (
    <div className="page">
      <header className="page-head">
        <h1>Tổng quan</h1>
        <span className="muted">Cập nhật {clock(new Date(dataUpdatedAt).toISOString())}</span>
      </header>

      <div className="kpis">
        <div className="kpi">
          <span className="kpi-label">Ngăn đang thuê</span>
          <b className="kpi-value">
            {data.rentedCount}/{data.totalCount}
          </b>
          <div className="meter" aria-hidden="true">
            <span style={{ width: `${fill}%` }} />
          </div>
          <span className="kpi-sub">{fill}% lấp đầy</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Doanh thu hôm nay</span>
          <b className="kpi-value">{vnd(data.revenueToday)}</b>
          <span className="kpi-sub">{data.paidCount} giao dịch QR đã nhận tiền</span>
        </div>
        <div className={data.openAlerts > 0 ? 'kpi kpi-warn' : 'kpi'}>
          <span className="kpi-label">Cảnh báo mở</span>
          <b className="kpi-value">{data.openAlerts}</b>
          <span className="kpi-sub">{data.alerts[0]?.text ?? 'Không có cảnh báo'}</span>
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>
            Mô hình tủ {data.prototype.stationId} · {data.prototype.name}
          </h2>
          <span className={data.prototype.online ? 'pill p-ok' : 'pill p-bad'}>
            {data.prototype.online
              ? `Online · ${ago(data.prototype.lastHeartbeatAt)}`
              : 'Mất kết nối'}
          </span>
        </div>
        <LockerModel3D
          lockers={data.prototype.lockers}
          online={data.prototype.online}
          lastHeartbeatAt={data.prototype.lastHeartbeatAt}
        />
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Cảnh báo đang mở</h2>
        </div>
        {data.alerts.length === 0 ? (
          <p className="muted">Không có cảnh báo.</p>
        ) : (
          <ul className="alert-list">
            {data.alerts.map((alert) => (
              <li key={`${alert.at}-${alert.text}`} className={`alert alert-${alert.severity}`}>
                <span className="mono">{clock(alert.at)}</span>
                {alert.text}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
