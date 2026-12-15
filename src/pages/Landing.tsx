import { Link } from 'react-router-dom'
import { ArrowRight, Globe2, Bitcoin, CreditCard, ShieldCheck, Repeat, QrCode, Building2, ArrowLeftRight, Fingerprint, Landmark, Lock } from 'lucide-react'
import { Logo, Sparkline } from '../components/ui'
import LangSwitch from '../components/LangSwitch'
import { useT, fmtMoney } from '../lib/i18n'
import { useRates, change24h } from '../lib/rates'
import { BankCard } from '../components/BankCard'

export default function Landing() {
  const { t } = useT()
  const r = useRates()
  const feats = [
    { i: <Globe2 />, k: 'multi' }, { i: <Bitcoin />, k: 'crypto' }, { i: <QrCode />, k: 'pos' }, { i: <Repeat />, k: 'ramp' },
    { i: <ArrowLeftRight />, k: 'fx' }, { i: <CreditCard />, k: 'cards' }, { i: <Building2 />, k: 'business' }, { i: <ShieldCheck />, k: 'security' },
  ]
  return (
    <div className="min-h-full overflow-hidden relative">
      <div className="glow bg-brand-500 size-[520px] -top-40 -left-40" />
      <div className="glow bg-mint-500 size-[420px] top-40 -right-40 opacity-20" />
      <header className="relative z-10 max-w-7xl mx-auto flex items-center justify-between px-5 py-5">
        <Logo />
        <div className="flex items-center gap-2">
          <LangSwitch />
          <Link to="/login" className="btn-ghost btn-sm">{t('auth.login')}</Link>
          <Link to="/signup" className="btn-primary btn-sm hidden sm:inline-flex">{t('auth.openAccount')}</Link>
        </div>
      </header>

      <section className="relative z-10 max-w-7xl mx-auto px-5 pt-10 md:pt-20 pb-16 grid lg:grid-cols-2 gap-14 items-center">
        <div className="fade-up">
          <div className="chip bg-white/5 text-ink-200 border border-white/10 mb-6 !py-1 !px-3"><span className="size-1.5 rounded-full bg-mint-400 pulse-ring" />{t('land.badge')}</div>
          <h1 className="text-5xl md:text-7xl font-extrabold tracking-[-0.045em] leading-[0.95]">{t('land.h1a')}<br /><span className="text-gradient">{t('land.h1b')}</span></h1>
          <p className="text-lg text-ink-300 mt-6 max-w-xl">{t('land.sub')}</p>
          <div className="flex flex-wrap gap-3 mt-8">
            <Link to="/signup" className="btn-primary h-12 px-7">{t('auth.openAccount')} <ArrowRight size={16} /></Link>
            <Link to="/login" className="btn-ghost h-12 px-7">{t('land.demo')}</Link>
          </div>
          <div className="flex flex-wrap gap-6 mt-10 text-xs text-ink-400">
            <span className="flex items-center gap-1.5"><Lock size={14} /> AES-256 · TLS 1.3</span>
            <span className="flex items-center gap-1.5"><Fingerprint size={14} /> SCA · 2FA · Biometrics</span>
            <span className="flex items-center gap-1.5"><Landmark size={14} /> {t('land.segregated')}</span>
          </div>
        </div>
        <div className="relative h-[460px] hidden md:block">
          <div className="absolute right-10 top-0 rotate-[8deg]"><BankCard card={{ design: 'aurora', brand: 'VISA', pan: '4532015112830366', exp: '12/30', cvv: '000', holder: 'LUCAS ALMEIDA', kind: 'debit', status: 'active', form: 'physical', label: '' }} /></div>
          <div className="absolute left-0 top-44 -rotate-[6deg]"><BankCard card={{ design: 'mint', brand: 'MASTERCARD', pan: '5412751234123456', exp: '08/29', cvv: '000', holder: 'LUCAS ALMEIDA', kind: 'crypto', status: 'active', form: 'virtual', label: '' }} /></div>
          <div className="absolute right-0 bottom-0 card p-4 w-64 shadow-2xl">
            <div className="text-xs text-ink-400">BTC / USD</div>
            <div className="flex items-end justify-between mt-1"><div className="text-xl font-bold">{fmtMoney(r.usd.BTC, 'USD')}</div><div className={change24h('BTC', r) >= 0 ? 'text-mint-400 text-xs font-bold' : 'text-rose-400 text-xs font-bold'}>{change24h('BTC', r).toFixed(2)}%</div></div>
            <div className="mt-2"><Sparkline data={r.history.BTC.slice(-60)} w={220} h={40} /></div>
          </div>
        </div>
      </section>

      <section className="relative z-10 max-w-7xl mx-auto px-5 pb-20">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {feats.map((f) => (
            <div key={f.k} className="card card-pad hover:border-brand-500/40 transition">
              <div className="grid place-items-center size-11 rounded-2xl bg-brand-500/15 text-brand-300 mb-4">{f.i}</div>
              <div className="font-bold">{t(`land.f.${f.k}`)}</div>
              <div className="text-sm text-ink-300 mt-1.5">{t(`land.f.${f.k}.d`)}</div>
            </div>
          ))}
        </div>
        <div className="card card-pad mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-ink-300 max-w-3xl">{t('land.disclaimer')}</div>
          <Link to="/login" className="btn-mint">{t('land.demo')} <ArrowRight size={16} /></Link>
        </div>
      </section>
      <footer className="relative z-10 border-t border-white/5 py-8 text-center text-xs text-ink-400">© 2026 Veltra Financial Technologies · {t('land.footer')}</footer>
    </div>
  )
}
