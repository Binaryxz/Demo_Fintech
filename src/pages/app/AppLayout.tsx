import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom'
import { Home, Wallet, Send, ArrowLeftRight, Bitcoin, Repeat, CreditCard, QrCode, Building2, ShieldCheck, Settings, LogOut, Eye, EyeOff, Lock, ListOrdered, MoreHorizontal, AlertTriangle, UserCog, LifeBuoy } from 'lucide-react'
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
    { to: '/app/business', i: <Building2 size={19} />, k: 'nav.business' },
    { to: '/app/activity', i: <ListOrdered size={19} />, k: 'nav.activity' },
    { to: '/app/security', i: <ShieldCheck size={19} />, k: 'nav.security' },
    { to: '/app/support', i: <LifeBuoy size={19} />, k: 'nav.support' },
    { to: '/app/settings', i: <Settings size={19} />, k: 'nav.settings' },
  ]
  const mobile = [items[0], items[2], items[4], items[6]]
  const link = (it: (typeof items)[number], onClick?: () => void) => (
    <NavLink key={it.to} to={it.to} end={it.end} onClick={onClick} className={({ isActive }) => `flex items-center gap-3 px-3.5 h-11 rounded-2xl text-sm font-medium transition ${isActive ? 'bg-white/[0.07] text-white' : 'text-ink-300 hover:text-white hover:bg-white/[0.03]'}`}>
      {it.i}{t(it.k)}
    </NavLink>
  )
  return (
    <div className="min-h-full flex">
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-white/5 bg-ink-900/60 p-4 sticky top-0 h-screen">
        <Link to="/app" className="px-2 py-2 mb-6"><Logo /></Link>
        <nav className="flex-1 space-y-0.5 overflow-y-auto">{items.map((it) => link(it))}</nav>
        <div className="mt-4 rounded-2xl bg-ink-800 border border-white/5 p-3 flex items-center gap-3">
          <div className="grid place-items-center size-9 rounded-full gradient-brand font-bold text-sm">{me.name[0]}</div>
          <div className="min-w-0 flex-1"><div className="text-sm font-semibold truncate">{me.name}</div><div className="text-[11px] text-ink-400 capitalize">{me.tier} · @{me.tag}</div></div>
          <button onClick={() => { logout(); nav('/login') }} className="text-ink-400 hover:text-white cursor-pointer" title={t('auth.logout')}><LogOut size={17} /></button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {session.impersonatedBy && (
          <div className="bg-amber-500 text-ink-950 text-xs font-bold px-4 py-2 flex items-center justify-between"><span className="flex items-center gap-2"><UserCog size={14} />{t('adm.impersonating', { n: me.name })}</span><button className="underline cursor-pointer" onClick={() => { completeLogin(session.impersonatedBy!.split('|')[1]); nav('/admin') }}>{t('adm.endImpersonation')}</button></div>
        )}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 md:px-8 h-16 bg-ink-900/80 backdrop-blur border-b border-white/5">
          <Link to="/app" className="lg:hidden"><Logo size={26} /></Link>
          <div className="hidden lg:block text-sm text-ink-300">{t('home.hello', { n: me.name.split(' ')[0] })}</div>
          <div className="flex items-center gap-2">
            <button onClick={() => setPrefs({ hide: !prefs.hide })} className="btn-ghost btn-sm !px-3" title={t('home.hide')}>{prefs.hide ? <EyeOff size={15} /> : <Eye size={15} />}</button>
            <button onClick={() => lock()} className="btn-ghost btn-sm !px-3" title={t('sec.lockNow')}><Lock size={15} /></button>
            <LangSwitch />
          </div>
        </header>
        {me.kycStatus !== 'approved' && (
          <div className="mx-4 md:mx-8 mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-amber-200"><AlertTriangle size={16} />{t('kyc.banner.' + me.kycStatus)}</span>
            {(me.kycStatus === 'rejected' || me.kycStatus === 'none') && <Link to="/kyc" className="btn-sm btn-ghost">{t('kyc.start')}</Link>}
          </div>
        )}
        <main className="flex-1 px-4 md:px-8 py-6 pb-28 lg:pb-10 max-w-[1400px] w-full mx-auto"><Outlet /></main>
      </div>

      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-ink-850/95 backdrop-blur border-t border-white/5 grid grid-cols-5 px-2 pb-[env(safe-area-inset-bottom)]">
        {mobile.map((it) => (
          <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold ${isActive ? 'text-white' : 'text-ink-400'}`}>{it.i}{t(it.k)}</NavLink>
        ))}
        <button onClick={() => setMore(true)} className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold text-ink-400"><MoreHorizontal size={19} />{t('nav.more')}</button>
      </nav>
      {more && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/70" onClick={() => setMore(false)}>
          <div className="absolute bottom-0 inset-x-0 rounded-t-3xl bg-ink-850 p-4 pb-8 grid grid-cols-2 gap-1" onClick={(e) => e.stopPropagation()}>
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
        <div className="mx-auto grid place-items-center size-16 rounded-3xl bg-brand-500/15 text-brand-300 mb-5"><Lock /></div>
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
