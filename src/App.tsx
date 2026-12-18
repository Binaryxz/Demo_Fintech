import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import PayPage from './pages/PayPage'
import { AddMoney } from './pages/app/Accounts'
import type { ReactNode } from 'react'
import { useSession } from './lib/auth'
import { findUser, useDB } from './lib/store'
import { Toaster } from './components/ui'
import Landing from './pages/Landing'
import Login from './pages/auth/Login'
import Signup from './pages/auth/Signup'
import Kyc from './pages/auth/Kyc'
import AppLayout from './pages/app/AppLayout'
import Home from './pages/app/Home'
import Accounts from './pages/app/Accounts'
import Payments from './pages/app/Payments'
import Exchange from './pages/app/Exchange'
import CryptoPage from './pages/app/Crypto'
import Ramp from './pages/app/Ramp'
import Cards from './pages/app/Cards'
import Pos from './pages/app/Pos'
import Security from './pages/app/Security'
import Activity from './pages/app/Activity'
import Business from './pages/app/Business'
import Settings from './pages/app/Settings'
import Support from './pages/app/Support'
import SupportDesk from './pages/admin/SupportDesk'
import Regulatory from './pages/admin/Regulatory'
import CardsAdmin from './pages/admin/CardsAdmin'
import AdminLayout from './pages/admin/AdminLayout'
import Overview from './pages/admin/Overview'
import Users from './pages/admin/Users'
import UserDetail from './pages/admin/UserDetail'
import KycQueue from './pages/admin/KycQueue'
import Compliance from './pages/admin/Compliance'
import Monitoring from './pages/admin/Monitoring'
import Ledger from './pages/admin/Ledger'
import Fees from './pages/admin/Fees'
import Rules from './pages/admin/Rules'
import PosAdmin from './pages/admin/PosAdmin'
import AuditLog from './pages/admin/AuditLog'
import Treasury from './pages/admin/Treasury'
import Smurfing from './pages/admin/Smurfing'
import CreditAdmin from './pages/admin/CreditAdmin'
import Credit from './pages/app/Credit'
import Receivables from './pages/app/Receivables'

function Guard({ children, staff }: { children: ReactNode; staff?: boolean }) {
  const s = useSession()
  const db = useDB()
  const u = findUser(db, s?.userId)
  if (!s || !u) return <Navigate to="/login" replace />
  const isStaff = ['admin', 'compliance', 'support'].includes(u.role)
  if (staff && !isStaff) return <Navigate to="/app" replace />
  if (!staff && isStaff && !s.impersonatedBy) return <Navigate to="/admin" replace />
  if (!staff && u.kycStatus === 'none') return <Navigate to="/kyc" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <HashRouter>
      <Toaster />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/kyc" element={<Kyc />} />
        <Route path="/pay/:id" element={<PayPage />} />
        <Route path="/app" element={<Guard><AppLayout /></Guard>}>
          <Route index element={<Home />} />
          <Route path="accounts" element={<Accounts />} />
          <Route path="add" element={<AddMoney />} />
          <Route path="payments" element={<Payments />} />
          <Route path="exchange" element={<Exchange />} />
          <Route path="crypto" element={<CryptoPage />} />
          <Route path="ramp" element={<Ramp />} />
          <Route path="cards" element={<Cards />} />
          <Route path="pos" element={<Pos />} />
          <Route path="credit" element={<Credit />} />
          <Route path="receivables" element={<Receivables />} />
          <Route path="business" element={<Business />} />
          <Route path="activity" element={<Activity />} />
          <Route path="security" element={<Security />} />
          <Route path="settings" element={<Settings />} />
          <Route path="support" element={<Support />} />
        </Route>
        <Route path="/admin" element={<Guard staff><AdminLayout /></Guard>}>
          <Route index element={<Overview />} />
          <Route path="users" element={<Users />} />
          <Route path="users/:id" element={<UserDetail />} />
          <Route path="kyc" element={<KycQueue />} />
          <Route path="compliance" element={<Compliance />} />
          <Route path="monitoring" element={<Monitoring />} />
          <Route path="ledger" element={<Ledger />} />
          <Route path="treasury" element={<Treasury />} />
          <Route path="fees" element={<Fees />} />
          <Route path="rules" element={<Rules />} />
          <Route path="pos" element={<PosAdmin />} />
          <Route path="audit" element={<AuditLog />} />
          <Route path="cards" element={<CardsAdmin />} />
          <Route path="support" element={<SupportDesk />} />
          <Route path="regulatory" element={<Regulatory />} />
          <Route path="smurfing" element={<Smurfing />} />
          <Route path="credit" element={<CreditAdmin />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  )
}
