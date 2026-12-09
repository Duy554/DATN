import { useMemo, useState, type FormEvent } from 'react'
import { NavLink, useParams } from 'react-router'
import { errorMessage } from '../api/client.ts'
import {
  useCommMessages,
  useCommStatus,
  useLockers,
  useSendCommCommand,
  useStations,
} from '../api/queries.ts'
import type { CommAction, Station, TrafficDirection, TrafficMessage } from '../api/types.ts'
import { ErrorState, Loading } from '../components/PageState.tsx'
import { ago, clockSec } from '../utils/format.ts'
import { DOOR_LABEL } from '../utils/lockerState.ts'
import { useNow } from '../utils/useNow.ts'

const DIR_LABEL: Record<TrafficDirection, string> = { IN: 'Nhận', OUT: 'Gửi', SYSTEM: 'Hệ thống' }
const DIR_PILL: Record<TrafficDirection, string> = { IN: 'p-ok', OUT: 'p-acc', SYSTEM: 'p-idle' }
/** Tủ phải phản hồi trước expiresAt của lệnh (15 giây, như MqttGateway) */
const COMMAND_TTL_MS = 15_000

type Filter = 'ALL' | TrafficDirection
type Json = Record<string, unknown>

function parse(payload: string): Json | null {
  try {
    const value: unknown = JSON.parse(payload)
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : null
  } catch {
    return null
  }
}

function pretty(payload: string): string {
  const json = parse(payload)
  return json ? JSON.stringify(json, null, 2) : payload
}

const isHeartbeat = (m: TrafficMessage) => m.topic?.startsWith('tu/kiem_tra/') ?? false

/** Một dòng tóm tắt dễ đọc cho bản tin theo Bảng 3.7 */
function describe(m: TrafficMessage): string {
  if (m.direction === 'SYSTEM') return m.payload
  const j = parse(m.payload)
  if (!j) return m.payload
  const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
  if (m.direction === 'OUT') {
    return `Lệnh ${str(j.action)}${j.lockerNo ? ` ngăn ${str(j.lockerNo)}` : ''}`
  }
  if (isHeartbeat(m)) return `Heartbeat: ${str(j.status)}`
  if (j.type === 'DOOR') {
    const door = str(j.door) as keyof typeof DOOR_LABEL
    return `Cửa ${str(j.lockerNo)}: ${DOOR_LABEL[door] ?? door}`
  }
  if (j.type === 'COMMAND_RESULT') {
    return `Phản hồi lệnh: ${str(j.result)}${j.reason ? ` (${str(j.reason)})` : ''}`
  }
  if (j.level || j.msg) return `${str(j.level)} ${str(j.msg)}`.trim()
  return m.payload
}

export function CommPage() {
  const { stationId: param } = useParams()
  const stations = useStations()
  if (stations.isLoading) return <Loading />
  if (stations.error || !stations.data) return <ErrorState error={stations.error} />

  const station = stations.data.find((s) => s.id === param) ?? stations.data[0]
  if (!station) return <div className="page-state">Chưa có cụm tủ nào.</div>

  return (
    <div className="page">
      <header className="page-head">
        <h1>Truyền thông</h1>
        <span className="muted">Bản tin MQTT giữa backend và tủ</span>
      </header>
      <nav className="tabs" aria-label="Cụm tủ">
        {stations.data.map((s) => (
          <NavLink key={s.id} to={`/comm/${s.id}`} className={s.id === station.id ? 'tab active' : 'tab'}>
            {s.id} · {s.name}
            {!s.online && <span className="pill p-bad pill-xs">offline</span>}
          </NavLink>
        ))}
      </nav>
      <StationComm key={station.id} station={station} />
    </div>
  )
}

function StationComm({ station }: { station: Station }) {
  const messages = useCommMessages(station.id)
  const list = messages.data ?? []

  return (
    <div className="comm-layout">
      <div className="comm-side">
        <ConnectionCard station={station} messages={list} />
        <CommandCard station={station} messages={list} />
      </div>
      <section className="card">
        <div className="card-head">
          <h2>Nhật ký bản tin</h2>
          <span className="muted small">Làm mới mỗi 2 giây · mới nhất ở trên</span>
        </div>
        {messages.isLoading ? (
          <Loading />
        ) : messages.error ? (
          <ErrorState error={messages.error} />
        ) : (
          <TrafficLog messages={list} />
        )}
      </section>
    </div>
  )
}

function ConnectionCard({ station, messages }: { station: Station; messages: TrafficMessage[] }) {
  const status = useCommStatus()
  const now = useNow(1000)
  const lastBeat = [...messages].reverse().find(isHeartbeat)?.at ?? station.lastHeartbeatAt

  let broker = <span className="pill p-idle">Đang kiểm tra…</span>
  if (status.error) broker = <span className="pill p-bad">Không đọc được</span>
  else if (status.data && !status.data.mqttEnabled) broker = <span className="pill p-idle">Đang tắt</span>
  else if (status.data) {
    broker = status.data.connected ? (
      <span className="pill p-ok">Đã kết nối</span>
    ) : (
      <span className="pill p-bad">Mất kết nối</span>
    )
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Kết nối</h2>
        {broker}
      </div>
      <dl className="kv">
        <dt>Broker</dt>
        <dd className="mono">{status.data?.brokerUri ?? '—'}</dd>
        <dt>Client ID</dt>
        <dd className="mono">{status.data?.clientId ?? '—'}</dd>
        <dt>Đăng ký</dt>
        <dd className="mono">{status.data?.subscriptions.join(', ') || '—'}</dd>
        <dt>Tủ {station.id}</dt>
        <dd>
          <span className={`pill ${station.online ? 'p-ok' : 'p-bad'}`}>
            {station.online ? 'online' : 'mất kết nối (LWT)'}
          </span>
        </dd>
        <dt>Heartbeat cuối</dt>
        <dd>{ago(lastBeat, now)}</dd>
        <dt>Topic lệnh</dt>
        <dd className="mono">tu/dieu_khien/{station.id}</dd>
        <dt>Topic nhận</dt>
        <dd className="mono">tu/trang_thai | kiem_tra | log/{station.id}</dd>
      </dl>
      {status.error && <p className="note error">{errorMessage(status.error)}</p>}
      {status.data && !status.data.mqttEnabled && (
        <p className="note warn">Backend đang chạy với MQTT_ENABLED=false nên chưa gửi hay nhận được bản tin.</p>
      )}
    </section>
  )
}

function CommandCard({ station, messages }: { station: Station; messages: TrafficMessage[] }) {
  const lockers = useLockers(station.id)
  const send = useSendCommCommand(station.id)
  const now = useNow(1000)
  const [action, setAction] = useState<CommAction>('PING')
  const [lockerNo, setLockerNo] = useState('')
  const [reason, setReason] = useState('')
  const [sent, setSent] = useState<{ cmdId: string; action: CommAction; at: number } | null>(null)

  const targetNo = lockerNo || lockers.data?.[0]?.no || ''

  const trip = useMemo(() => {
    if (!sent) return null
    const out = messages.find((m) => m.direction === 'OUT' && m.payload.includes(sent.cmdId))
    const ack = messages.find((m) => {
      if (m.direction !== 'IN') return false
      const j = parse(m.payload)
      return j?.type === 'COMMAND_RESULT' && j.cmdId === sent.cmdId
    })
    const ackJson = ack ? parse(ack.payload) : null
    const ms = out && ack ? new Date(ack.at).getTime() - new Date(out.at).getTime() : null
    return { ack: ackJson, ms }
  }, [messages, sent])

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    send.mutate(
      action === 'OPEN' ? { action, lockerNo: targetNo, reason: reason.trim() } : { action },
      {
        onSuccess: (result) => {
          setSent({ cmdId: result.cmdId, action, at: Date.now() })
          if (action === 'OPEN') setReason('')
        },
      },
    )
  }

  return (
    <form className="card" onSubmit={onSubmit}>
      <div className="card-head">
        <h2>Gửi lệnh tới {station.id}</h2>
      </div>
      <div className="chips" role="group" aria-label="Loại lệnh">
        <button
          type="button"
          className={action === 'PING' ? 'chip active' : 'chip'}
          aria-pressed={action === 'PING'}
          onClick={() => setAction('PING')}
        >
          PING · kiểm tra đường truyền
        </button>
        <button
          type="button"
          className={action === 'OPEN' ? 'chip active' : 'chip'}
          aria-pressed={action === 'OPEN'}
          onClick={() => setAction('OPEN')}
        >
          OPEN · mở ngăn
        </button>
      </div>

      {action === 'PING' ? (
        <p className="muted small">
          Tủ trả COMMAND_RESULT ngay khi nhận được lệnh, không mở cửa nào. Dùng để đo thời gian khứ hồi
          backend → broker → ESP32 → backend.
        </p>
      ) : (
        <>
          <label htmlFor="comm-locker">
            Ngăn
            <select
              id="comm-locker"
              value={targetNo}
              onChange={(e) => setLockerNo(e.target.value)}
              disabled={!lockers.data}
            >
              {lockers.data?.map((l) => (
                <option key={l.no} value={l.no}>
                  {l.no} · cửa {DOOR_LABEL[l.door].toLowerCase()}
                  {l.renter ? ` · ${l.renter}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="comm-reason">
            Lý do (bắt buộc)
            <textarea
              id="comm-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ví dụ: kiểm tra khóa từ sau khi thay relay"
              required
              minLength={8}
            />
          </label>
          <p className="note warn">Lệnh OPEN mở cửa thật và được ghi vào nhật ký kiểm toán kèm tên bạn.</p>
        </>
      )}

      <div className="actions">
        <button
          type="submit"
          className={action === 'OPEN' ? 'btn btn-danger' : 'btn btn-primary'}
          disabled={send.isPending || (action === 'OPEN' && !targetNo)}
        >
          {send.isPending ? 'Đang gửi…' : action === 'OPEN' ? `Gửi OPEN ngăn ${targetNo}` : 'Gửi PING'}
        </button>
      </div>

      {send.error && <p className="note error">{errorMessage(send.error)}</p>}
      {sent && trip && (
        <p className={`note${trip.ack && trip.ack.result !== 'ACCEPTED' ? ' warn' : ''}`} role="status">
          {trip.ack ? (
            <>
              Tủ phản hồi <b>{String(trip.ack.result)}</b>
              {trip.ack.reason ? ` (${String(trip.ack.reason)})` : ''}
              {trip.ms !== null && <> sau {trip.ms} ms</>} · cmdId{' '}
              <span className="mono">{sent.cmdId.slice(0, 8)}</span>
            </>
          ) : now - sent.at > COMMAND_TTL_MS ? (
            <>
              Không nhận được phản hồi cho {sent.action} (cmdId{' '}
              <span className="mono">{sent.cmdId.slice(0, 8)}</span>) trong 15 giây, lệnh đã hết hạn. Kiểm tra
              tủ còn online và đúng ACL không.
            </>
          ) : (
            <>
              Đã gửi {sent.action} (cmdId <span className="mono">{sent.cmdId.slice(0, 8)}</span>), đang chờ tủ
              phản hồi…
            </>
          )}
        </p>
      )}
    </form>
  )
}

function TrafficLog({ messages }: { messages: TrafficMessage[] }) {
  const [filter, setFilter] = useState<Filter>('ALL')
  const [hideBeats, setHideBeats] = useState(false)
  const [frozen, setFrozen] = useState<TrafficMessage[] | null>(null)
  const [clearedAt, setClearedAt] = useState(0)
  const [openId, setOpenId] = useState<number | null>(null)

  const source = (frozen ?? messages).filter(
    (m) => new Date(m.at).getTime() > clearedAt && !(hideBeats && isHeartbeat(m)),
  )
  const count = (d: TrafficDirection) => source.filter((m) => m.direction === d).length
  const rows = source.filter((m) => filter === 'ALL' || m.direction === filter).reverse()

  const chips: [Filter, string, number][] = [
    ['ALL', 'Tất cả', source.length],
    ['IN', 'Nhận', count('IN')],
    ['OUT', 'Gửi', count('OUT')],
    ['SYSTEM', 'Hệ thống', count('SYSTEM')],
  ]

  return (
    <>
      <div className="traffic-tools">
        <div className="chips" role="group" aria-label="Lọc theo chiều">
          {chips.map(([value, label, n]) => (
            <button
              key={value}
              type="button"
              className={filter === value ? 'chip active' : 'chip'}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label} <span className="chip-count">{n}</span>
            </button>
          ))}
        </div>
        <label className="inline" htmlFor="comm-hide-beats">
          <input
            id="comm-hide-beats"
            type="checkbox"
            checked={hideBeats}
            onChange={(e) => setHideBeats(e.target.checked)}
          />
          Ẩn heartbeat
        </label>
        <span className="traffic-tools-end">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setFrozen(frozen ? null : messages)}
            aria-pressed={frozen !== null}
          >
            {frozen ? 'Tiếp tục' : 'Tạm dừng'}
          </button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setClearedAt(Date.now())}>
            Xóa màn hình
          </button>
        </span>
      </div>

      {frozen && <p className="note warn">Đang tạm dừng, bản tin mới không hiện cho tới khi bấm Tiếp tục.</p>}

      {rows.length === 0 ? (
        <p className="muted">Chưa có bản tin nào.</p>
      ) : (
        <ul className="traffic-list">
          {rows.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className={`traffic-row dir-${m.direction}`}
                onClick={() => setOpenId(openId === m.id ? null : m.id)}
                aria-expanded={openId === m.id}
              >
                <span className="mono muted">{clockSec(m.at)}</span>
                <span className={`pill pill-xs ${DIR_PILL[m.direction]}`}>{DIR_LABEL[m.direction]}</span>
                <span className="traffic-main">
                  <span className="traffic-desc">{describe(m)}</span>
                  {m.topic && <span className="mono traffic-topic">{m.topic}</span>}
                </span>
              </button>
              {openId === m.id && <pre className="traffic-pre">{pretty(m.payload)}</pre>}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
