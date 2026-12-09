import { ago } from '../../utils/format.ts'
import { STATE_LABEL } from '../../utils/lockerState.ts'
import { useNow } from '../../utils/useNow.ts'
import type { Selection } from './buildLockerModel.ts'
import { PART_ORDER, PARTS, TRY_IT, type PartKind } from './lockerParts.ts'
import {
  DEMO_PINS,
  KEYPAD_LAYOUT,
  SIM_LOCKERS,
  type LockerSim,
  type SimLocker,
  type SimLockerNo,
  type SimSnapshot,
} from './lockerSim.ts'

interface Props {
  sim: LockerSim
  snapshot: SimSnapshot
  selection: Selection | null
  onSelect: (selection: Selection | null) => void
  lastHeartbeatAt: string
}

const PER_LOCKER_KINDS = new Set<PartKind>(['door', 'lock', 'switch', 'loadcell', 'oled', 'keypad', 'pcf', 'relay'])
const kg = (value: number) => `${value.toFixed(2).replace('.', ',')} kg`
const time = (at: number) => new Date(at).toLocaleTimeString('vi-VN')

export function PartPanel({ sim, snapshot, selection, onSelect, lastHeartbeatAt }: Props) {
  const now = useNow(500)
  const part = selection ? PARTS[selection.kind] : null
  const no = SIM_LOCKERS.find((n) => n === selection?.instance)

  return (
    <aside className="model3d-side">
      {part && selection ? (
        <div className="part-info">
          <div className="part-info-head">
            <h3>
              {part.name}
              {no && <span className="part-instance">{no}</span>}
            </h3>
          </div>
          <p>{part.role}</p>
          <dl className="kv">
            <dt>Giao tiếp</dt>
            <dd>{part.iface}</dd>
            <dt>Số lượng</dt>
            <dd>{part.count}</dd>
          </dl>
          {part.perLocker && (
            <div className="chips" role="group" aria-label="Chọn ngăn">
              {SIM_LOCKERS.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={n === no ? 'chip active' : 'chip'}
                  onClick={() => onSelect({ kind: selection.kind, instance: n })}
                >
                  Ngăn {n}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="part-info empty">
          <h3>Chọn một linh kiện</h3>
          <p className="muted">
            Bấm lên mô hình hoặc chọn trong danh sách: camera sẽ zoom vào linh kiện đó và bạn có thể thao tác thử
            ngay. Có thể bấm thẳng phím trên bàn phím 3D để nhập PIN.
          </p>
        </div>
      )}

      {selection && (
        <section className="tryit">
          <div className="tryit-head">
            <h4>Thử thao tác</h4>
            <span className="muted small">mô phỏng, không gửi lệnh tới tủ thật</span>
          </div>
          <p className="small">{TRY_IT[selection.kind]}</p>
          <Controls kind={selection.kind} no={no} sim={sim} s={snapshot} now={now} lastHeartbeatAt={lastHeartbeatAt} />
        </section>
      )}

      {snapshot.events.length > 0 && (
        <ul className="sim-log" aria-live="polite">
          {snapshot.events.map((e) => (
            <li key={e.id} className={`sim-log-${e.tone}`}>
              <span className="mono">{time(e.at)}</span> {e.text}
            </li>
          ))}
        </ul>
      )}

      <details className="parts-details" open={!selection}>
        <summary>Danh sách linh kiện</summary>
        <ul className="part-list">
          {PART_ORDER.map((kind) => (
            <li key={kind}>
              <button
                type="button"
                className={selection?.kind === kind ? 'part-btn active' : 'part-btn'}
                onClick={() =>
                  onSelect({ kind, instance: PER_LOCKER_KINDS.has(kind) ? (no ?? 'A1') : undefined })
                }
              >
                <span>{PARTS[kind].name}</span>
                <small>×{PARTS[kind].count}</small>
              </button>
            </li>
          ))}
        </ul>
      </details>

      <div className="actions">
        <button type="button" className="btn btn-sm" onClick={() => sim.reset()}>
          Đặt lại mô phỏng
        </button>
        <label className="inline-check" htmlFor="sim-sound">
          <input
            id="sim-sound"
            type="checkbox"
            checked={!snapshot.muted}
            onChange={(e) => sim.setMuted(!e.target.checked)}
          />
          Âm thanh còi
        </label>
      </div>
    </aside>
  )
}

function OledPreview({ sim, no, now }: { sim: LockerSim; no: SimLockerNo; now: number }) {
  const view = sim.oledView(no, now)
  const [first, ...rest] = view.lines
  return (
    <div className="oled-preview" aria-label={`Màn OLED ${no}`}>
      <div className="oled-head">{first}</div>
      {rest.map((line, i) => (
        <div key={i}>{line || ' '}</div>
      ))}
      {view.qr && <div className="oled-qr">▦ mã QR</div>}
    </div>
  )
}

function LockerReadout({ L }: { L: SimLocker }) {
  return (
    <dl className="kv sim-kv">
      <dt>Nghiệp vụ</dt>
      <dd>
        <span className={`pill st-pill-${L.business}`}>{STATE_LABEL[L.business]}</span>
      </dd>
      <dt>Micro-switch</dt>
      <dd className="mono">{L.doorOpen ? 'OPEN' : 'CLOSED'}</dd>
      <dt>Chốt khóa</dt>
      <dd>{L.relayOn ? 'Đang rút (relay bật)' : 'Đã chốt'}</dd>
      <dt>Load cell</dt>
      <dd className="mono">{kg(L.weightKg)}</dd>
    </dl>
  )
}

function MiniKeypad({ sim, no }: { sim: LockerSim; no: SimLockerNo }) {
  return (
    <div className="mini-keypad" role="group" aria-label={`Bàn phím ngăn ${no}`}>
      {KEYPAD_LAYOUT.flat().map((key) => (
        <button
          key={key}
          type="button"
          className={/[A-D*#]/.test(key) ? 'key key-red' : 'key'}
          onClick={() => sim.pressKey(no, key)}
        >
          {key}
        </button>
      ))}
    </div>
  )
}

interface ControlsProps {
  kind: PartKind
  no: SimLockerNo | undefined
  sim: LockerSim
  s: SimSnapshot
  now: number
  lastHeartbeatAt: string
}

function Controls({ kind, no, sim, s, now, lastHeartbeatAt }: ControlsProps) {
  if (PER_LOCKER_KINDS.has(kind)) {
    if (!no) return <p className="muted small">Chọn ngăn A1 – A3 ở trên để thử.</p>
    const L = s.lockers[no]
    return (
      <div className="stack-sm">
        <div className="sim-row">
          <OledPreview sim={sim} no={no} now={now} />
          <LockerReadout L={L} />
        </div>

        {(kind === 'door' || kind === 'switch') && (
          <div className="actions">
            <button type="button" className="btn btn-primary btn-sm" disabled={L.doorOpen} onClick={() => sim.unlock(no, 'Nút thử')}>
              Mở khóa qua relay
            </button>
            <button type="button" className="btn btn-sm" disabled={!L.doorOpen} onClick={() => sim.closeDoor(no)}>
              Đóng cửa
            </button>
            {kind === 'door' && (
              <button type="button" className="btn btn-sm btn-danger-ghost" disabled={L.doorOpen} onClick={() => sim.forceOpen(no)}>
                Cạy cửa khi đang khóa
              </button>
            )}
          </div>
        )}

        {(kind === 'lock' || kind === 'relay') && (
          <div className="actions">
            <button type="button" className="btn btn-primary btn-sm" disabled={L.relayOn} onClick={() => sim.unlock(no, 'Cấp điện relay')}>
              Cấp điện khóa 1,5 giây
            </button>
            <button type="button" className="btn btn-sm" disabled={!L.doorOpen} onClick={() => sim.closeDoor(no)}>
              Đóng cửa
            </button>
          </div>
        )}

        {kind === 'keypad' && (
          <>
            <MiniKeypad sim={sim} no={no} />
            <p className="small">
              PIN thử của {no}: <b className="mono">{DEMO_PINS[no]}</b> rồi bấm <b>#</b>. Sai 3 lần sẽ tạm khóa 15
              giây. Hệ thống thật dùng PIN TOTP 8 số đổi mỗi 120 giây.
            </p>
          </>
        )}

        {kind === 'pcf' && (
          <>
            <dl className="kv sim-kv">
              <dt>Địa chỉ I²C</dt>
              <dd className="mono">0x2{SIM_LOCKERS.indexOf(no)}</dd>
              <dt>Phím vừa đọc</dt>
              <dd className="mono">{L.lastKey ? `${L.lastKey} (${keyPosition(L.lastKey)})` : '—'}</dd>
            </dl>
            <MiniKeypad sim={sim} no={no} />
          </>
        )}

        {kind === 'oled' && (
          <div className="actions">
            <button type="button" className={L.oledMode === 'status' ? 'btn btn-sm btn-primary' : 'btn btn-sm'} onClick={() => sim.setOledMode(no, 'status')}>
              Màn trạng thái
            </button>
            <button type="button" className={L.oledMode === 'qr' ? 'btn btn-sm btn-primary' : 'btn btn-sm'} onClick={() => sim.setOledMode(no, 'qr')}>
              Hiện mã QR
            </button>
          </div>
        )}

        {kind === 'loadcell' && (
          <div className="actions">
            <button type="button" className="btn btn-sm" onClick={() => sim.setWeight(no, 1.2)}>
              Đặt túi đồ 1,2 kg
            </button>
            <button type="button" className="btn btn-sm" onClick={() => sim.setWeight(no, 0.2)}>
              Đặt điện thoại 0,2 kg
            </button>
            <button type="button" className="btn btn-sm" onClick={() => sim.setWeight(no, 0)}>
              Lấy hết đồ
            </button>
            {!L.doorOpen && (
              <button type="button" className="btn btn-sm btn-primary" onClick={() => sim.unlock(no, 'Nút thử')}>
                Mở cửa trước
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  const booting = now < s.bootingUntil
  switch (kind) {
    case 'esp32':
      return (
        <div className="stack-sm">
          <dl className="kv sim-kv">
            <dt>Trạng thái</dt>
            <dd>{booting ? 'Đang khởi động…' : s.online ? 'Online (Wi-Fi + MQTT)' : 'Mất Wi-Fi, chạy ngoại tuyến'}</dd>
            <dt>Heartbeat</dt>
            <dd>{s.online ? `${ago(new Date(Math.max(s.heartbeatAt, new Date(lastHeartbeatAt).getTime())).toISOString(), now)}` : 'Không gửi được'}</dd>
          </dl>
          <div className="actions">
            <button type="button" className="btn btn-sm" onClick={() => sim.setOnline(!s.online)}>
              {s.online ? 'Ngắt Wi-Fi' : 'Kết nối lại Wi-Fi'}
            </button>
            <button type="button" className="btn btn-sm" disabled={booting} onClick={() => sim.reboot()}>
              Khởi động lại
            </button>
            <button type="button" className="btn btn-sm" onClick={() => sim.heartbeat()}>
              Gửi heartbeat
            </button>
          </div>
        </div>
      )
    case 'tca':
      return (
        <div className="actions">
          {SIM_LOCKERS.map((n, i) => (
            <button
              key={n}
              type="button"
              className={s.tcaChannel === i && now < s.tcaUntil ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
              onClick={() => sim.selectTca(i)}
            >
              CH{i} → OLED {n}
            </button>
          ))}
        </div>
      )
    case 'rtc':
      return (
        <div className="stack-sm">
          <div className="rtc-clock mono">{new Date(now).toLocaleTimeString('vi-VN')}</div>
          <div className="actions">
            <button type="button" className="btn btn-sm" onClick={() => sim.powerCut()}>
              Ngắt nguồn 12 V
            </button>
          </div>
        </div>
      )
    case 'buck': {
      const relays = SIM_LOCKERS.filter((n) => s.lockers[n].relayOn).length
      return (
        <dl className="kv sim-kv">
          <dt>Điện áp vào</dt>
          <dd className="mono">12,0 V</dd>
          <dt>Điện áp ra</dt>
          <dd className="mono">{(5.03 - relays * 0.02).toFixed(2).replace('.', ',')} V</dd>
          <dt>Dòng tải 5 V</dt>
          <dd className="mono">{(0.24 + relays * 0.07).toFixed(2).replace('.', ',')} A</dd>
          <dt>Relay đang bật</dt>
          <dd>{relays}</dd>
        </dl>
      )
    }
    case 'buzzer':
      return (
        <div className="actions">
          <button type="button" className="btn btn-sm" onClick={() => sim.beep('ok')}>
            Bíp xác nhận
          </button>
          <button type="button" className="btn btn-sm" onClick={() => sim.beep('err')}>
            Bíp báo lỗi
          </button>
        </div>
      )
    case 'bus':
      return (
        <div className="stack-sm">
          <div className="actions">
            <button type="button" className="btn btn-sm btn-primary" onClick={() => sim.scanI2c()}>
              Quét bus I²C
            </button>
          </div>
          {s.i2cScan && (
            <ul className="i2c-list mono">
              {s.i2cScan.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )
    default:
      return null
  }
}

function keyPosition(key: string) {
  for (let r = 0; r < KEYPAD_LAYOUT.length; r++) {
    const c = (KEYPAD_LAYOUT[r] as readonly string[]).indexOf(key)
    if (c >= 0) return `hàng ${r + 1}, cột ${c + 1}`
  }
  return ''
}
