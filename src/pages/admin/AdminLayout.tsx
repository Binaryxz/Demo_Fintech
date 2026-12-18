import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom'
import { LayoutDashboard, Users, ScanFace, ShieldAlert, Activity, BookOpen, Percent, Scale, QrCode, ScrollText, Landmark, LogOut, SlidersHorizontal, LifeBuoy, Globe2, CreditCard, Network, HandCoins } from 'lucide-react'
import { Logo } from '../../components/ui'
import { Avatar } from '../app/AppLayout'
import LangSwitch from '../../components/LangSwitch'
import { useT } from '../../lib/i18n'
import { logout, useSession } from '../../lib/auth'
import { findUser, useDB } from '../../lib/store'

export function useStaff() {
  const s = useSession()
  const db = useDB()
  const me = findUser(db, s?.userId)!
  return { me, db, can: (perm: string) => PERMS[me.role]?.includes(perm) || PERMS[me.role]?.includes('*') }
}
const PERMS: Record<string, string[]> = {
  admin: ['*'],
  compliance: ['overview', 'users', 'kyc', 'compliance', 'smurfing', 'credit', 'regulatory', 'monitoring', 'audit', 'rules', 'ledger.read', 'pos', 'support', 'cards'],
  support: ['overview', 'users', 'monitoring', 'support', 'cards'],
}

export default function AdminLayout() {
  const { t } = useT()
  const { me, db, can } = useStaff()
  const nav = useNavigate()
  const openAlerts = db.alerts.filter((a) => a.status === 'open' || a.status === 'investigating' || a.status === 'escalated').length
  const pendingKyc = db.kyc.filter((k) => k.status === 'review' || k.status === 'pending').length
  const held = db.txs.filter((x) => x.status === 'pending_review').length
  const items = [
    { to: '/admin', i: <LayoutDashboard size={18} />, k: 'adm.overview', p: 'overview', end: true },
    { to: '/admin/users', i: <Users size={18} />, k: 'adm.users', p: 'users' },
    { to: '/admin/cards', i: <CreditCard size={18} />, k: 'adm.cards', p: 'cards', badge: db.cards.filter((c) => c.status === 'shipping').length },
    { to: '/admin/kyc', i: <ScanFace size={18} />, k: 'adm.kyc', p: 'kyc', badge: pendingKyc },
    { to: '/admin/compliance', i: <ShieldAlert size={18} />, k: 'adm.compliance', p: 'compliance', badge: openAlerts + held },
    { to: '/admin/smurfing', i: <Network size={18} />, k: 'adm.smurfing', p: 'smurfing' },
    { to: '/admin/credit', i: <HandCoins size={18} />, k: 'adm.credit', p: 'credit', badge: db.loans.filter((l) => l.status === 'overdue').length },
    { to: '/admin/regulatory', i: <Globe2 size={18} />, k: 'adm.regulatory', p: 'regulatory', badge: db.reports.filter((r) => r.status === 'draft').length },
    { to: '/admin/support', i: <LifeBuoy size={18} />, k: 'adm.support', p: 'support', badge: db.tickets.filter((x) => x.status === 'pending_agent' || x.status === 'open').length },
    { to: '/admin/monitoring', i: <Activity size={18} />, k: 'adm.monitoring', p: 'monitoring' },
    { to: '/admin/ledger', i: <BookOpen size={18} />, k: 'adm.ledger', p: 'ledger.read' },
    { to: '/admin/treasury', i: <Landmark size={18} />, k: 'adm.treasury', p: 'treasury' },
    { to: '/admin/fees', i: <Percent size={18} />, k: 'adm.fees', p: 'fees' },
    { to: '/admin/rules', i: <SlidersHorizontal size={18} />, k: 'adm.rules', p: 'rules' },
    { to: '/admin/pos', i: <QrCode size={18} />, k: 'adm.pos', p: 'pos' },
    { to: '/admin/audit', i: <ScrollText size={18} />, k: 'adm.audit', p: 'audit' },
  ].filter((x) => can(x.p))
  return (
    <div className="min-h-full flex">
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-white/[0.05] bg-[#0b0c10]/50 backdrop-blur-xl p-4 sticky top-0 h-screen">
        <Link to="/admin" className="px-2 py-2 mb-6"><Logo sub={t('adm.console')} /></Link>
        <nav className="flex-1 space-y-0.5 overflow-y-auto">
          {items.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => `relative flex items-center gap-3 px-3.5 h-10 rounded-2xl text-sm transition ${isActive ? 'glass text-white' : 'text-ink-300 hover:text-white hover:bg-white/[0.03]'}`}>
              {({ isActive }) => <>{isActive && <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-full bg-brand-300 shadow-[0_0_12px_#6fbafc]" />}<span className={isActive ? 'text-brand-300' : ''}>{it.i}</span><span className="flex-1">{t(it.k)}</span>{!!it.badge && <span className="chip bg-rose-500/20 text-rose-200">{it.badge}</span>}</>}
            </NavLink>
          ))}
        </nav>
        <div className="rounded-2xl glass p-3 flex items-center gap-3">
          <Avatar name={me.name} size={36} />
          <div className="min-w-0 flex-1"><div className="text-sm font-semibold truncate">{me.name}</div><div className="text-[11px] text-ink-400">{t('role.' + me.role)}</div></div>
          <button onClick={() => { logout(); nav('/login') }} className="text-ink-400 hover:text-white cursor-pointer"><LogOut size={17} /></button>
        </div>
      </aside>
      <div className="flex-1 min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 md:px-8 h-16 bg-[#0b0c10]/60 backdrop-blur-xl border-b border-white/[0.04]">
          <div className="lg:hidden"><Logo size={24} sub="Admin" /></div>
          <div className="hidden lg:flex items-center gap-2 text-xs text-ink-400"><span className="size-2 rounded-full bg-brand-300 pulse-ring" />{t('adm.env')}</div>
          <div className="flex items-center gap-2">
            <select className="lg:hidden input !h-9 !w-40 !text-xs" onChange={(e) => nav(e.target.value)} value="">{[<option key="x" value="">{t('nav.more')}</option>, ...items.map((i) => <option key={i.to} value={i.to}>{t(i.k)}</option>)]}</select>
            <LangSwitch />
            <button onClick={() => { logout(); nav('/login') }} className="lg:hidden btn-ghost btn-sm !px-3"><LogOut size={15} /></button>
          </div>
        </header>
        <main className="px-4 md:px-8 py-6 max-w-[1500px] mx-auto"><Outlet /></main>
      </div>
    </div>
  )
}
