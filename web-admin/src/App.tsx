import { Route, Routes } from 'react-router'
import { HomeRedirect, RequireRole } from './auth/RequireRole.tsx'
import { Layout } from './components/Layout.tsx'
import { AuditPage } from './pages/AuditPage.tsx'
import { CommPage } from './pages/CommPage.tsx'
import { DashboardPage } from './pages/DashboardPage.tsx'
import { LoginPage } from './pages/LoginPage.tsx'
import { MonitorPage } from './pages/MonitorPage.tsx'
import { RentalsPage } from './pages/RentalsPage.tsx'
import { PaymentsPage } from './pages/PaymentsPage.tsx'
import { UsersPage } from './pages/UsersPage.tsx'
import { BookPage } from './pages/user/BookPage.tsx'
import { FindLockerPage } from './pages/user/FindLockerPage.tsx'
import { HistoryPage } from './pages/user/HistoryPage.tsx'
import { SessionPage } from './pages/user/SessionPage.tsx'
import { UserLayout } from './pages/user/UserLayout.tsx'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        element={
          <RequireRole roles={['STAFF', 'ADMIN']}>
            <Layout />
          </RequireRole>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/monitor" element={<MonitorPage />} />
        <Route path="/monitor/:stationId" element={<MonitorPage />} />
        <Route path="/rentals" element={<RentalsPage />} />
        <Route path="/rentals/:rentalId" element={<RentalsPage />} />
        <Route path="/payments" element={<PaymentsPage />} />
        <Route path="/comm" element={<CommPage />} />
        <Route path="/comm/:stationId" element={<CommPage />} />
        <Route
          path="/admin/users"
          element={
            <RequireRole roles={['ADMIN']}>
              <UsersPage />
            </RequireRole>
          }
        />
        <Route
          path="/admin/audit"
          element={
            <RequireRole roles={['ADMIN']}>
              <AuditPage />
            </RequireRole>
          }
        />
      </Route>

      <Route
        path="/u"
        element={
          <RequireRole roles={['USER']}>
            <UserLayout />
          </RequireRole>
        }
      >
        <Route index element={<FindLockerPage />} />
        <Route path="book/:stationId" element={<BookPage />} />
        <Route path="rentals/:rentalId" element={<SessionPage />} />
        <Route path="history" element={<HistoryPage />} />
      </Route>

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  )
}
