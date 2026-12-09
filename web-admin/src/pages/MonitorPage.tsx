import { useCallback, useState, type FormEvent } from 'react'
import { NavLink, useParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { errorMessage } from '../api/client.ts'
import { useEmergencyOpen, useLockers, useOfflinePin, useStations } from '../api/queries.ts'
import type { DeviceEvent, Locker, Station } from '../api/types.ts'
import { ErrorState, Loading } from '../components/PageState.tsx'
import { useDeviceEvents } from '../realtime/useDeviceEvents.ts'
import { ago, clock, remaining } from '../utils/format.ts'
import { DOOR_LABEL, LOCKER_STATES, STATE_HINT, STATE_LABEL } from '../utils/lockerState.ts'
import { useNow } from '../utils/useNow.ts'

export function MonitorPage() {
  const { stationId: param } = useParams()
  const stations = useStations()
  if (stations.isLoading) return <Loading />
  if (stations.error || !stations.data) return <ErrorState error={stations.error} />

  const station = stations.data.find((s) => s.id === param) ?? stations.data[0]
  if (!station) return <div className="page-state">Chưa có cụm tủ nào.</div>

  return (
    <div className="page">
      <header className="page-head">
        <h1>Giám sát</h1>
      </header>
      <nav className="tabs" aria-label="Cụm tủ">
        {stations.data.map((s) => (
          <NavLink
            key={s.id}
            to={`/monitor/${s.id}`}
            className={s.id === station.id ? 'tab active' : 'tab'}
          >
            {s.id} · {s.name}
            {!s.online && <span className="pill p-bad pill-xs">offline</span>}
          </NavLink>
        ))}
      </nav>
      <StationMonitor key={station.id} station={station} />
    </div>
  )
}

function StationMonitor({ station }: { station: Station }) {
  const lockers = useLockers(station.id)
  const queryClient = useQueryClient()
  const now = useNow(10_000)
  const [selectedNo, setSelectedNo] = useState<string | null>(null)
  const [events, setEvents] = useState<DeviceEvent[]>([])

  const onEvent = useCallback(
    (event: DeviceEvent) => {
      setEvents((prev) => [event, ...prev].slice(0, 15))
      void queryClient.invalidateQueries({ queryKey: ['lockers', station.id] })
    },
    [queryClient, station.id],
  )
  const wsStatus = useDeviceEvents(station.id, onEvent)

  if (lockers.isLoading) return <Loading />
  if (lockers.error || !lockers.data) return <ErrorState error={lockers.error} />

  const counts = Object.fromEntries(
    LOCKER_STATES.map((s) => [s, lockers.data.filter((l) => l.state === s).length]),
  )
  const selected = lockers.data.find((l) => l.no === selectedNo)

  return (
    <>
      <div className="device-line">
        <span>
          ESP32:{' '}
          <b className={station.online ? 'text-ok' : 'text-bad'}>
            {station.online ? 'online' : 'mất kết nối'}
          </b>
        </span>
        <span>
          Heartbeat: <b>{ago(station.lastHeartbeatAt, now)}</b>
        </span>
        <span>
          Realtime:{' '}
          <b>
            {wsStatus === 'mock'
              ? 'mô phỏng (làm mới 4 giây)'
              : wsStatus === 'connected'
                ? 'WebSocket đã kết nối'
                : wsStatus === 'connecting'
                  ? 'đang kết nối…'
                  : 'mất kết nối WebSocket'}
          </b>
        </span>
      </div>

      <div className="monitor">
        <aside className="legend-col" aria-label="Chú thích trạng thái">
          {LOCKER_STATES.map((state) => (
            <div key={state} className={`legend-box st-${state}`} title={STATE_HINT[state]}>
              <span>{STATE_LABEL[state]}</span>
              <b>{counts[state]}</b>
            </div>
          ))}
        </aside>

        <div className="locker-grid">
          {lockers.data.map((locker) => (
            <button
              key={locker.no}
              type="button"
              className={`locker-card st-${locker.state}${locker.no === selectedNo ? ' selected' : ''}`}
              onClick={() => setSelectedNo(locker.no === selectedNo ? null : locker.no)}
              aria-pressed={locker.no === selectedNo}
            >
              <span className="locker-no">{locker.no}</span>
              <span className="locker-state">{STATE_LABEL[locker.state]}</span>
              <span className={`door door-${locker.door}`}>Cửa: {DOOR_LABEL[locker.door]}</span>
              <small>
                {locker.state === 'MISMATCH'
                  ? locker.issue
                  : locker.endsAt
                    ? remaining(locker.endsAt, now)
                    : 'Sẵn sàng'}
              </small>
            </button>
          ))}
        </div>
      </div>

      {selected && <LockerDetail station={station} locker={selected} />}

      {wsStatus !== 'mock' && (
        <section className="card">
          <div className="card-head">
            <h2>Sự kiện thiết bị</h2>
          </div>
          {events.length === 0 ? (
            <p className="muted">Chưa nhận sự kiện nào từ {station.id}.</p>
          ) : (
            <ul className="event-list">
              {events.map((e) => (
                <li key={`${e.receivedAt}-${e.payload}`}>
                  <span className="mono">{clock(e.receivedAt)}</span> <b>{e.kind}</b>{' '}
                  <code>{e.payload}</code>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  )
}

function LockerDetail({ station, locker }: { station: Station; locker: Locker }) {
  const emergency = useEmergencyOpen(station.id)
  const offlinePin = useOfflinePin(station.id)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [reason, setReason] = useState('')

  async function onConfirm(event: FormEvent) {
    event.preventDefault()
    await emergency.mutateAsync({ lockerNo: locker.no, reason: reason.trim() })
    setDialogOpen(false)
    setReason('')
  }

  return (
    <section className="card detail">
      <div className="card-head">
        <h2>
          Ngăn {locker.no} · {station.id}
        </h2>
        <span className={`pill st-pill-${locker.state}`}>{STATE_LABEL[locker.state]}</span>
      </div>
      <dl className="kv">
        <dt>Cửa (micro-switch)</dt>
        <dd>{DOOR_LABEL[locker.door]}</dd>
        <dt>Phiên thuê</dt>
        <dd>{locker.rentalId ? `${locker.rentalId} · ${locker.renter}` : 'Không có'}</dd>
        {locker.endsAt && (
          <>
            <dt>Kết thúc</dt>
            <dd>
              {clock(locker.endsAt)} ({remaining(locker.endsAt)})
            </dd>
          </>
        )}
        {locker.issue && (
          <>
            <dt>Nhầm lẫn</dt>
            <dd className="text-bad">{locker.issue}</dd>
          </>
        )}
      </dl>
      <div className="actions">
        <button
          type="button"
          className="btn"
          disabled={offlinePin.isPending}
          onClick={() => offlinePin.mutate(locker.no)}
        >
          Cấp PIN ngoại tuyến
        </button>
        <button type="button" className="btn btn-danger" onClick={() => setDialogOpen(true)}>
          Mở khẩn cấp
        </button>
      </div>
      {offlinePin.data && (
        <p className="note">
          PIN <b className="mono pin">{offlinePin.data.pin}</b> cho ngăn {locker.no}, hiệu lực đến{' '}
          {clock(offlinePin.data.validUntil)}. Đọc cho khách sau khi đã xác minh danh tính.
        </p>
      )}
      {offlinePin.error && <p className="note error">{errorMessage(offlinePin.error)}</p>}
      {emergency.data && (
        <p className="note">
          Đã gửi lệnh OPEN (cmdId <span className="mono">{emergency.data.cmdId.slice(0, 8)}</span>). Chờ
          micro-switch xác nhận cửa mở.
        </p>
      )}

      {dialogOpen && (
        <div className="dialog-backdrop" role="presentation">
          <form
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="emergency-title"
            onSubmit={onConfirm}
          >
            <h3 id="emergency-title">Mở khẩn cấp ngăn {locker.no}?</h3>
            <p className="note error">
              Lệnh OPEN gửi tới {station.id} qua MQTT và được ghi vào nhật ký kiểm toán kèm tên bạn.
            </p>
            <label htmlFor="emergency-reason">
              Lý do (bắt buộc)
              <textarea
                id="emergency-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ví dụ: khách mất điện thoại, đã đối chiếu giấy tờ"
                required
                minLength={8}
              />
            </label>
            {emergency.error && <p className="note error">{errorMessage(emergency.error)}</p>}
            <div className="actions end">
              <button type="button" className="btn" onClick={() => setDialogOpen(false)}>
                Hủy
              </button>
              <button type="submit" className="btn btn-danger" disabled={emergency.isPending}>
                Gửi lệnh mở
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
