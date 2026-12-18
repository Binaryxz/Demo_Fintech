import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom'
import { Home, Wallet, Send, ArrowLeftRight, Bitcoin, Repeat, CreditCard, QrCode, Building2, ShieldCheck, Settings, LogOut, Eye, EyeOff, Lock, ListOrdered, MoreHorizontal, AlertTriangle, UserCog, LifeBuoy, Plus, Briefcase, Bookmark, Bell, HandCoins, CalendarClock } from 'lucide-react'
import { Logo, Field } from '../../components/ui'
import LangSwitch from '../../components/LangSwitch'
import { useT } from '../../lib/i18n'
import { lock, logout, touch, unlock, useSession, IDLE_LOCK_MS, completeLogin } from '../../lib/auth'
import { findUser, useDB } from '../../lib/store'
import { setPrefs, usePrefs } from '../../lib/prefs'

export function useMe() {
  const s = useSession()
  const db = useDB()
  return { me: findUser(db, s?.userId)!, db, session: s! }
}

export default function AppLayout() {
  const { t } = useT()
  const { me, session } = useMe()
  const prefs = usePrefs()
  const nav = useNavigate()
  const [more, setMore] = useState(false)

  useEffect(() => {
    const act = () => touch()
    const evs = ['mousemove', 'keydown', 'touchstart', 'click']
    evs.forEach((e) => window.addEventListener(e, act, { passive: true }))
    const iv = setInterval(() => { const s = JSON.parse(sessionStorage.getItem('veltra.session') || 'null'); if (s && !s.locked && Date.now() - s.lastActive > IDLE_LOCK_MS) lock() }, 5000)
    const vis = () => { if (document.hidden) document.title = 'Veltra'; }
    document.addEventListener('visibilitychange', vis)
    return () => { evs.forEach((e) => window.removeEventListener(e, act)); clearInterval(iv); document.removeEventListener('visibilitychange', vis) }
  }, [])

  const items = [
    { to: '/app', i: <Home size={19} />, k: 'nav.home', end: true },
    { to: '/app/accounts', i: <Wallet size={19} />, k: 'nav.accounts' },
    { to: '/app/payments', i: <Send size={19} />, k: 'nav.payments' },
    { to: '/app/exchange', i: <ArrowLeftRight size={19} />, k: 'nav.exchange' },
    { to: '/app/crypto', i: <Bitcoin size={19} />, k: 'nav.crypto' },
    { to: '/app/ramp', i: <Repeat size={19} />, k: 'nav.ramp' },
    { to: '/app/cards', i: <CreditCard size={19} />, k: 'nav.cards' },
    { to: '/app/pos', i: <QrCode size={19} />, k: 'nav.pos' },
    { to: '/app/credit', i: <HandCoins size={19} />, k: 'nav.credit' },
    { to: '/app/receivables', i: <CalendarClock size={19} />, k: 'nav.receivables' },
    { to: '/app/business', i: <Building2 size={19} />, k: 'nav.business' },
    { to: '/app/activity', i: <ListOrdered size={19} />, k: 'nav.activity' },
    { to: '/app/security', i: <ShieldCheck size={19} />, k: 'nav.security' },
    { to: '/app/support', i: <LifeBuoy size={19} />, k: 'nav.support' },
    { to: '/app/settings', i: <Settings size={19} />, k: 'nav.settings' },
  ]
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'home.goodMorning' : hour < 18 ? 'home.goodAfternoon' : 'home.goodEvening'
  const link = (it: (typeof items)[number], onClick?: () => void) => (
    <NavLink key={it.to} to={it.to} end={it.end} onClick={onClick} className={({ isActive }) => `relative flex items-center gap-3 px-3.5 h-11 rounded-2xl text-sm transition ${isActive ? 'glass text-white' : 'text-ink-300 hover:text-white hover:bg-white/[0.03]'}`}>
      {({ isActive }) => <>{isActive && <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-full bg-brand-300 shadow-[0_0_12px_#6fbafc]" />}<span className={isActive ? 'text-brand-300' : ''}>{it.i}</span>{t(it.k)}</>}
    </NavLink>
  )
  const quick = [
    { to: '/app/payments', i: <Send size={20} />, k: 'act.send' },
    { to: '/app/accounts', i: <Plus size={20} />, k: 'act.add' },
    { to: '/app/exchange', i: <ArrowLeftRight size={20} />, k: 'act.exchange' },
    { to: '/app/crypto', i: <Bitcoin size={20} />, k: 'act.crypto' },
    { to: '/app/ramp', i: <Repeat size={20} />, k: 'act.ramp' },
    { to: '/app/pos', i: <QrCode size={20} />, k: 'nav.pos' },
    { to: '/app/credit', i: <HandCoins size={20} />, k: 'nav.credit' },
    { to: '/app/receivables', i: <CalendarClock size={20} />, k: 'nav.receivables' },
  ]
  const [fab, setFab] = useState(false)
  const tabCls = ({ isActive }: { isActive: boolean }) => `grid place-items-center h-14 transition ${isActive ? 'text-white drop-shadow-[0_0_10px_rgba(111,186,252,.8)]' : 'text-ink-500 hover:text-ink-300'}`
  return (
    <div className="min-h-full flex">
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-white/[0.05] bg-[#0b0c10]/40 backdrop-blur-xl p-4 sticky top-0 h-screen">
        <Link to="/app" className="px-2 py-2 mb-6"><Logo /></Link>
        <nav className="flex-1 space-y-0.5 overflow-y-auto">{items.map((it) => link(it))}</nav>
        <div className="mt-4 rounded-2xl glass p-3 flex items-center gap-3">
          <Avatar name={me.name} size={36} />
          <div className="min-w-0 flex-1"><div className="text-sm font-semibold truncate">{me.name}</div><div className="text-[11px] text-ink-400 capitalize">{me.tier} · @{me.tag}</div></div>
          <button onClick={() => { logout(); nav('/login') }} className="text-ink-400 hover:text-white cursor-pointer" title={t('auth.logout')}><LogOut size={17} /></button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {session.impersonatedBy && (
          <div className="bg-amber-500 text-ink-950 text-xs font-bold px-4 py-2 flex items-center justify-between"><span className="flex items-center gap-2"><UserCog size={14} />{t('adm.impersonating', { n: me.name })}</span><button className="underline cursor-pointer" onClick={() => { completeLogin(session.impersonatedBy!.split('|')[1]); nav('/admin') }}>{t('adm.endImpersonation')}</button></div>
        )}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 md:px-8 h-[72px] bg-[#0b0c10]/60 backdrop-blur-xl border-b border-white/[0.04]">
          <Link to="/app/settings" className="flex items-center gap-3 min-w-0">
            <Avatar name={me.name} size={40} ring />
            <div className="min-w-0 leading-tight">
              <div className="text-[11px] text-ink-300">{t(greet)} 👋</div>
              <div className="text-[15px] font-bold uppercase tracking-wide truncate">{me.name}</div>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <button onClick={() => setPrefs({ hide: !prefs.hide })} className="icon-bubble size-10 cursor-pointer text-ink-200 hover:text-white" title={t('home.hide')}>{prefs.hide ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            <button onClick={() => lock()} className="icon-bubble size-10 cursor-pointer text-ink-200 hover:text-white" title={t('sec.lockNow')}><Lock size={16} /></button>
            <Link to="/app/support" className="icon-bubble size-10 text-ink-200 hover:text-white hidden sm:grid" title={t('nav.support')}><Bell size={16} /></Link>
            <LangSwitch />
          </div>
        </header>
        {me.kycStatus !== 'approved' && (
          <div className="mx-4 md:mx-8 mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-amber-200"><AlertTriangle size={16} />{t('kyc.banner.' + me.kycStatus)}</span>
            {(me.kycStatus === 'rejected' || me.kycStatus === 'none') && <Link to="/kyc" className="btn-sm btn-ghost">{t('kyc.start')}</Link>}
          </div>
        )}
        <main className="flex-1 px-4 md:px-8 py-6 pb-32 lg:pb-10 max-w-[1400px] w-full mx-auto"><Outlet /></main>
      </div>

      <nav className="lg:hidden fixed bottom-3 inset-x-3 z-40 rounded-[28px] glass bg-[#16181e]/85 grid grid-cols-5 items-center px-2 pb-[env(safe-area-inset-bottom)]">
        <NavLink to="/app" end className={tabCls}><Home size={22} /></NavLink>
        <NavLink to="/app/crypto" className={tabCls}><Briefcase size={22} /></NavLink>
        <div className="grid place-items-center"><button onClick={() => setFab(true)} className="fab size-14 -mt-9" aria-label="Quick actions"><Plus size={28} strokeWidth={2.6} /></button></div>
        <NavLink to="/app/cards" className={tabCls}><CreditCard size={22} /></NavLink>
        <button onClick={() => setMore(true)} className="grid place-items-center h-14 text-ink-500 hover:text-ink-300"><Bookmark size={22} /></button>
        <span className="col-span-5 mx-auto mb-1.5 h-1 w-28 rounded-full bg-white/15" />
      </nav>
      {fab && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={() => setFab(false)}>
          <div className="absolute bottom-28 inset-x-6 lg:left-auto lg:right-10 lg:w-96 rounded-[28px] glass bg-[#16181e]/95 p-4 grid grid-cols-3 gap-2 fade-up" onClick={(e) => e.stopPropagation()}>
            {quick.map((q) => <Link key={q.k} to={q.to} onClick={() => setFab(false)} className="flex flex-col items-center gap-2 py-3 rounded-2xl hover:bg-white/[0.04]"><span className="icon-bubble size-12 text-brand-300">{q.i}</span><span className="text-[11px] text-ink-200">{t(q.k)}</span></Link>)}
          </div>
        </div>
      )}

      {more && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/70" onClick={() => setMore(false)}>
          <div className="absolute bottom-0 inset-x-0 rounded-t-[28px] glass bg-[#16181e]/95 p-4 pb-8 grid grid-cols-2 gap-1" onClick={(e) => e.stopPropagation()}>
            {items.map((it) => link(it, () => setMore(false)))}
            <button onClick={() => { logout(); nav('/login') }} className="flex items-center gap-3 px-3.5 h-11 rounded-2xl text-sm text-rose-300"><LogOut size={19} />{t('auth.logout')}</button>
          </div>
        </div>
      )}
      {session.locked && <LockScreen name={me.name} onLogout={() => { logout(); nav('/login') }} />}
    </div>
  )
}

function LockScreen({ name, onLogout }: { name: string; onLogout: () => void }) {
  const { t } = useT()
  const [pin, setPin] = useState('')
  const [err, setErr] = useState(false)
  return (
    <div className="fixed inset-0 z-[60] bg-ink-950/95 backdrop-blur-xl grid place-items-center p-6">
      <div className="w-full max-w-xs text-center fade-up">
        <div className="mx-auto fab size-16 mb-5"><Lock /></div>
        <div className="text-xl font-extrabold">{t('sec.locked')}</div>
        <div className="text-sm text-ink-300 mt-1 mb-6">{t('sec.lockedSub', { n: name.split(' ')[0] })}</div>
        <Field label={t('sec.pin')}><input autoFocus type="password" inputMode="numeric" maxLength={6} className="input text-center tracking-[0.6em] text-lg" value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setErr(false) }} onKeyDown={(e) => { if (e.key === 'Enter' && !unlock(pin)) setErr(true) }} /></Field>
        {err && <div className="text-rose-300 text-xs mt-2">{t('sec.wrongPin')}</div>}
        <button onClick={() => { if (!unlock(pin)) setErr(true) }} className="btn-primary w-full mt-4">{t('sec.unlock')}</button>
        <button onClick={onLogout} className="btn-ghost w-full mt-2">{t('auth.logout')}</button>
      </div>
    </div>
  )
}

export function Avatar({ name, size = 36, ring }: { name: string; size?: number; ring?: boolean }) {
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
  return (
    <div className={`relative grid place-items-center rounded-full shrink-0 font-bold text-white ${ring ? 'p-[2px]' : ''}`} style={{ width: size, height: size, background: ring ? 'conic-gradient(from 200deg,#6fbafc,#305bf3,#d06978,#6fbafc)' : undefined }}>
      <div className="grid place-items-center size-full rounded-full gradient-brand" style={{ fontSize: size * 0.36 }}>{initials}</div>
    </div>
  )
}
