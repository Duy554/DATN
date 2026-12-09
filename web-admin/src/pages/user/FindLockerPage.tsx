import { Link } from 'react-router'
import { useMyRentals, useStations } from '../../api/queries.ts'
import { ErrorState, Loading } from '../../components/PageState.tsx'
import { remaining, vnd } from '../../utils/format.ts'

export function FindLockerPage() {
  const stations = useStations()
  const mine = useMyRentals()

  if (stations.isLoading) return <Loading />
  if (stations.error || !stations.data) return <ErrorState error={stations.error} />

  const active = (mine.data ?? []).filter((r) => r.status !== 'COMPLETED')

  return (
    <div className="stack">
      {active.map((r) => (
        <Link key={r.id} to={`/u/rentals/${r.id}`} className="active-rental">
          <b>
            Phiên {r.id} · ngăn {r.stationId}/{r.lockerNo}
          </b>
          <span>
            {r.status === 'AWAITING_PAYMENT' ? 'Chờ chuyển khoản' : remaining(r.endsAt)} · bấm để mở
          </span>
        </Link>
      ))}

      <h2 className="user-h">Tủ gần bạn</h2>
      <div className="mini-map" aria-hidden="true">
        {stations.data.map((s, i) => (
          <span
            key={s.id}
            className={s.online ? 'map-pin' : 'map-pin off'}
            style={{ left: `${22 + i * 38}%`, top: `${30 + (i % 2) * 28}%` }}
          />
        ))}
      </div>

      {stations.data.map((s) => (
        <div key={s.id} className="station-row">
          <div>
            <b>
              {s.id} · {s.name}
            </b>
            <small>
              {s.distanceM ? `${s.distanceM} m · ` : ''}
              {vnd(s.hourlyRate)}/giờ
            </small>
          </div>
          {s.online && s.freeCount > 0 ? (
            <Link to={`/u/book/${s.id}`} className="btn btn-primary btn-sm">
              Đặt · {s.freeCount} trống
            </Link>
          ) : (
            <span className="pill p-idle">{s.online ? 'Hết ngăn' : 'Offline'}</span>
          )}
        </div>
      ))}
    </div>
  )
}
