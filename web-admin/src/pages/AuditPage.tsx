import { Fragment, useState } from 'react'
import { useAuditLogs } from '../api/queries.ts'
import type { AuditRecord } from '../api/types.ts'
import { ErrorState, Loading } from '../components/PageState.tsx'
import { dateTime } from '../utils/format.ts'

const RESULT_PILL: Record<AuditRecord['result'], string> = {
  OK: 'p-ok',
  DENIED: 'p-bad',
  FAILED: 'p-bad',
  LWT: 'p-warn',
}
const RESULT_LABEL: Record<AuditRecord['result'], string> = {
  OK: 'Thành công',
  DENIED: 'Từ chối',
  FAILED: 'Thất bại',
  LWT: 'LWT',
}

/** Sáu nhóm thông tin của Hình 3.5: tác nhân, thời điểm, hành động, đối tượng, kết quả, metadata. */
export function AuditPage() {
  const logs = useAuditLogs()
  const [actor, setActor] = useState('')
  const [action, setAction] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)

  if (logs.isLoading) return <Loading />
  if (logs.error || !logs.data) return <ErrorState error={logs.error} />

  const actions = [...new Set(logs.data.map((l) => l.action))].sort()
  const rows = logs.data.filter(
    (l) =>
      (!actor || l.actor.toLowerCase().includes(actor.toLowerCase())) && (!action || l.action === action),
  )

  return (
    <div className="page">
      <header className="page-head">
        <h1>Nhật ký kiểm toán</h1>
        <span className="muted">Chỉ thêm, không sửa hay xóa</span>
      </header>
      <div className="filters">
        <label htmlFor="audit-actor">
          Tác nhân
          <input
            id="audit-actor"
            value={actor}
            onChange={(e) => setActor(e.target.value)}
            placeholder="admin, SYSTEM…"
          />
        </label>
        <label htmlFor="audit-action">
          Hành động
          <select id="audit-action" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">Tất cả</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
      </div>
      <section className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Thời điểm</th>
                <th>Tác nhân</th>
                <th>Hành động</th>
                <th>Đối tượng</th>
                <th>Kết quả</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => (
                <Fragment key={l.id}>
                  <tr className="clickable" onClick={() => setOpenId(openId === l.id ? null : l.id)}>
                    <td className="mono">{dateTime(l.at)}</td>
                    <td>{l.actor}</td>
                    <td className="mono">{l.action}</td>
                    <td>{l.target}</td>
                    <td>
                      <span className={`pill ${RESULT_PILL[l.result]}`}>{RESULT_LABEL[l.result]}</span>
                    </td>
                  </tr>
                  {openId === l.id && (
                    <tr className="meta-row">
                      <td colSpan={5}>
                        <dl className="kv">
                          {Object.entries(l.metadata).map(([k, v]) => (
                            <Fragment key={k}>
                              <dt className="mono">{k}</dt>
                              <dd>{v}</dd>
                            </Fragment>
                          ))}
                        </dl>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
