import { errorMessage } from '../api/client.ts'
import { useSetUserStatus, useUsers } from '../api/queries.ts'
import { useAuth } from '../auth/useAuth.ts'
import { ErrorState, Loading } from '../components/PageState.tsx'
import { dateTime } from '../utils/format.ts'

const PERMISSIONS: { feature: string; admin: string; user: string }[] = [
  { feature: 'Tổng quan: số ngăn đang thuê, doanh thu, cảnh báo, mô hình 3D', admin: 'Có', user: '—' },
  { feature: 'Giám sát ngăn tủ theo thời gian thực', admin: 'Có', user: '—' },
  { feature: 'Mở khẩn cấp, cấp PIN ngoại tuyến (ghi nhật ký)', admin: 'Có', user: '—' },
  { feature: 'Thanh toán: tạo mã QR, xác nhận đã nhận tiền, xem nhật ký giao dịch', admin: 'Có', user: '—' },
  { feature: 'Quản lý người dùng: khóa / mở khóa tài khoản', admin: 'Có', user: '—' },
  { feature: 'Nhật ký kiểm toán', admin: 'Có', user: '—' },
  { feature: 'Tìm cụm tủ còn trống, xem giá', admin: '—', user: 'Có' },
  { feature: 'Đặt tủ, thanh toán bằng mã QR chuyển khoản', admin: '—', user: 'Có' },
  { feature: 'Mã QR mở tủ, đếm ngược, mở ngăn, trả tủ', admin: '—', user: 'Có' },
  { feature: 'Lịch sử thuê và thanh toán của chính mình', admin: '—', user: 'Có' },
]

export function UsersPage() {
  const { me } = useAuth()
  const users = useUsers()
  const setStatus = useSetUserStatus()

  if (users.isLoading) return <Loading />
  if (users.error || !users.data) return <ErrorState error={users.error} />

  return (
    <div className="page">
      <header className="page-head">
        <h1>Người dùng</h1>
      </header>

      <section className="card">
        <div className="card-head">
          <h2>Tài khoản</h2>
        </div>
        {setStatus.error && <p className="note error">{errorMessage(setStatus.error)}</p>}
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Tên đăng nhập</th>
                <th>Vai trò</th>
                <th>Trạng thái</th>
                <th className="num">Lượt thuê</th>
                <th>Tạo lúc</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.data.map((u) => (
                <tr key={u.username}>
                  <td className="mono">{u.username}</td>
                  <td>
                    <span className={u.role === 'ADMIN' ? 'pill p-acc' : 'pill p-idle'}>{u.role}</span>
                  </td>
                  <td>
                    <span className={u.status === 'ACTIVE' ? 'pill p-ok' : 'pill p-bad'}>
                      {u.status === 'ACTIVE' ? 'Hoạt động' : 'Đã khóa'}
                    </span>
                  </td>
                  <td className="num">{u.rentalCount}</td>
                  <td className="mono">{dateTime(u.createdAt)}</td>
                  <td className="num">
                    {u.username !== me?.username && (
                      <button
                        type="button"
                        className={u.status === 'ACTIVE' ? 'btn btn-sm btn-danger-ghost' : 'btn btn-sm'}
                        disabled={setStatus.isPending}
                        onClick={() =>
                          setStatus.mutate({
                            username: u.username,
                            status: u.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE',
                          })
                        }
                      >
                        {u.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Phân quyền theo vai trò</h2>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Chức năng</th>
                <th>ADMIN</th>
                <th>USER</th>
              </tr>
            </thead>
            <tbody>
              {PERMISSIONS.map((p) => (
                <tr key={p.feature}>
                  <td>{p.feature}</td>
                  <td className={p.admin === 'Có' ? 'text-ok' : 'muted'}>{p.admin}</td>
                  <td className={p.user === 'Có' ? 'text-ok' : 'muted'}>{p.user}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          Giao diện chỉ ẩn màn hình theo vai trò; backend vẫn kiểm tra quyền ở từng API (mục 3.3.2).
          Vai trò STAFF trong draft dùng chung màn hình vận hành với ADMIN, trừ Người dùng và Nhật ký
          kiểm toán.
        </p>
      </section>
    </div>
  )
}
