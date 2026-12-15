import type React from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Globe2, Bitcoin, CreditCard, ShieldCheck, Repeat, QrCode, Building2, ArrowLeftRight, Fingerprint, Landmark, Lock } from 'lucide-react'
import { Logo, WaveChart } from '../components/ui'
import LangSwitch from '../components/LangSwitch'
import { useT, fmtMoney } from '../lib/i18n'
import { COMPANY } from '../lib/company'
import { useRates, change24h } from '../lib/rates'
import { BankCard, MiniCard } from '../components/BankCard'
import { Home as HomeI, Briefcase, Plus, CreditCard as CardI, Bookmark, PiggyBank, Coins, Settings2, ChevronLeft, ChevronRight } from 'lucide-react'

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

      <section className="relative z-10 max-w-7xl mx-auto px-5 pt-10 md:pt-16 pb-16 grid lg:grid-cols-[1fr_1.05fr] gap-10 items-center">
        <div className="fade-up">
          <div className="chip bg-white/5 text-ink-200 border border-white/10 mb-6 !py-1 !px-3"><span className="size-1.5 rounded-full bg-mint-400 pulse-ring" />{t('land.badge')}</div>
          <h1 className="text-5xl md:text-7xl font-bold tracking-[-0.04em] leading-[0.98]">{t('land.h1a')}<br /><span className="text-gradient">{t('land.h1b')}</span></h1>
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
        <HeroPhones />
      </section>

      <section className="relative z-10 max-w-7xl mx-auto px-5 pb-20">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {feats.map((f) => (
            <div key={f.k} className="card card-pad hover:border-brand-500/40 transition">
              <div className="icon-bubble size-12 text-brand-300 mb-4">{f.i}</div>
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
      <SiteFooter />
    </div>
  )
}

const wave = (n: number, f: number, ph: number, amp: number) => Array.from({ length: n }, (_, i) => 50 + amp * Math.sin(i / f + ph) + amp * 0.45 * Math.sin(i / (f * 0.45) + ph * 2))
const demoCard = (design: 'aurora' | 'mint' | 'midnight', pan: string) => ({ design, brand: 'VISA' as const, pan, exp: '12/29', cvv: '000', holder: 'ETHAN CARTER', kind: 'debit' as const, status: 'active' as const, form: 'virtual' as const, label: '' })

function Phone({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`absolute w-[290px] h-[590px] rounded-[46px] p-[10px] bg-gradient-to-b from-[#2a2e38] to-[#0f1116] shadow-[0_50px_90px_-30px_rgba(0,0,0,1),inset_0_1px_0_rgba(255,255,255,.12)] ${className}`}>
      <div className="relative h-full w-full rounded-[38px] overflow-hidden bg-[#0d0e12] border border-black">{children}</div>
    </div>
  )
}
function TabBar({ active }: { active: number }) {
  const ic = [<HomeI size={18} />, <Briefcase size={18} />, null, <CardI size={18} />, <Bookmark size={18} />]
  return (
    <div className="absolute bottom-3 inset-x-3 rounded-[24px] glass bg-[#17191f]/90 grid grid-cols-5 items-center h-14">
      {ic.map((i, k) => k === 2 ? <div key={k} className="grid place-items-center"><span className="fab size-12 -mt-7"><Plus size={22} strokeWidth={2.6} /></span></div> : <span key={k} className={`grid place-items-center ${k === active ? 'text-white drop-shadow-[0_0_8px_rgba(111,186,252,.9)]' : 'text-ink-500'}`}>{i}</span>)}
    </div>
  )
}
function HeroPhones() {
  return (
    <div className="relative h-[640px] hidden lg:block">
      <div className="absolute -left-40 -right-24 top-[210px] pointer-events-none">
        <WaveChart h={180} dots={false} series={[{ data: wave(40, 3.2, 0.4, 22), color: '#6fbafc' }, { data: wave(40, 3.6, 2.2, 20), color: '#d06978' }]} />
      </div>
      <Phone className="left-0 top-4 z-10">
        <div className="absolute inset-x-0 top-0 h-72 glow-blue" />
        <div className="relative px-5 pt-10">
          <div className="flex items-center gap-2.5">
            <div className="size-10 rounded-full p-[2px]" style={{ background: 'conic-gradient(from 200deg,#6fbafc,#305bf3,#d06978,#6fbafc)' }}><div className="size-full rounded-full gradient-brand grid place-items-center text-xs font-bold">LA</div></div>
            <div className="leading-tight flex-1"><div className="text-[10px] text-ink-300">Good day 👋</div><div className="text-sm font-bold">ETHAN CARTER</div></div>
            <span className="icon-bubble size-9"><Settings2 size={15} /></span>
          </div>
          <div className="flex items-center justify-between mt-9 text-ink-300"><ChevronLeft size={18} /><div className="text-center"><div className="text-[36px] font-medium text-white tracking-tight leading-none"><sup className="text-base mr-0.5">$</sup>134,876</div><div className="text-[9px] mt-2">Return: <span className="text-brand-300">$3,000</span> · NDX: <span className="text-up">+2.30%</span></div></div><ChevronRight size={18} /></div>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-[290px] rounded-t-[30px] glass bg-[#16181e]/80 px-5 pt-5 glow-rose">
          <div className="mx-auto -mt-2 mb-3 h-1 w-8 rounded-full bg-white/20" />
          <div className="text-sm font-bold mb-2">My Assets</div>
          {[[<PiggyBank size={15} />, 'Funds Balance', 'Demat account', '$1,760', '+Add funds', 'text-brand-300'], [<Coins size={15} />, 'Stablecoins', 'USDT · USDC', '$134,876', '+2.30%', 'text-up'], [<CardI size={15} />, 'Crypto', '2 currencies', '$23,000', '-0.1', 'text-rose-400']].map(([i, a, b, c, d, cl], k) => (
            <div key={k} className="flex items-center gap-2.5 py-2"><span className="icon-bubble size-9">{i}</span><div className="flex-1 leading-tight"><div className="text-[12px]">{a}</div><div className="text-[9px] text-ink-400">{b}</div></div><div className="text-right leading-tight"><div className="text-[12px] font-bold">{c}</div><div className={`text-[9px] ${cl}`}>{d}</div></div></div>
          ))}
          <TabBar active={1} />
        </div>
      </Phone>
      <Phone className="left-[310px] top-14 z-20">
        <div className="px-4 pt-10">
          <div className="text-center text-xs font-bold tracking-[0.2em]">MY CARDS</div>
          <div className="flex gap-2.5 mt-5 -mr-16">
            <div className="shrink-0 w-9 h-[150px] rounded-[16px] border border-dashed border-white/25 grid place-items-center text-ink-300"><Plus size={14} /></div>
            <div className="scale-[.9] origin-top-left -mr-3"><MiniCard card={demoCard('mint', '4532000000008976')} balance="$ 123.08" active /></div>
            <div className="scale-[.9] origin-top-left"><MiniCard card={demoCard('midnight', '4532000000003656')} balance="$ 556.08" /></div>
          </div>
          <div className="flex items-center justify-between mt-3"><div><div className="font-bold">Default Payment Card</div><div className="text-[10px] text-ink-300">Balance: $23,876</div></div><span className="text-ink-400">⋮</span></div>
          <div className="mt-3"><BankCard card={{ ...demoCard('aurora', '3256256954869635'), label: 'Visa Infinite' }} small /></div>
          <div className="flex items-center justify-between mt-5 text-xs"><span>Spending Limit</span><span className="relative h-5 w-9 rounded-full bg-ink-700 border border-white/10"><span className="absolute left-0.5 top-0.5 size-3.5 rounded-full bg-ink-300" /></span></div>
        </div>
        <TabBar active={3} />
      </Phone>
    </div>
  )
}

function SiteFooter() {
  const { t } = useT()
  const cols: [string, [string, string][]][] = [
    [t('ft.product'), [[t('land.f.multi'), '/login'], [t('land.f.crypto'), '/login'], [t('land.f.cards'), '/login'], [t('land.f.pos'), '/login']]],
    [t('ft.company'), [[t('ft.about'), '#'], [t('ft.careers'), '#'], [t('ft.press'), `mailto:${COMPANY.emails.press}`], [t('ft.security'), '#']]],
    [t('ft.legal'), [[t('ft.terms'), '#'], [t('ft.privacy'), '#'], [t('ft.cookies'), '#'], [t('ft.complaints'), `mailto:${COMPANY.emails.compliance}`]]],
  ]
  const offices = COMPANY.offices.filter((o) => o.address)
  return (
    <footer className="relative z-10 border-t border-white/5 mt-6">
      <div className="max-w-7xl mx-auto px-6 py-12 grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr_1.3fr]">
        <div>
          <Logo />
          <p className="text-sm text-ink-400 mt-4 max-w-xs">{t('land.sub')}</p>
          <div className="text-xs text-ink-500 mt-4">{COMPANY.offices.map((o) => o.city).join(' · ')}</div>
        </div>
        {cols.map(([h, links]) => (
          <div key={h}>
            <div className="text-xs uppercase tracking-widest text-ink-300 font-semibold mb-4">{h}</div>
            <ul className="space-y-2.5 text-sm text-ink-400">
              {links.map(([l, href]) => <li key={l}>{href.startsWith('/') ? <Link to={href} className="hover:text-white">{l}</Link> : <a href={href} className="hover:text-white">{l}</a>}</li>)}
            </ul>
          </div>
        ))}
        <div>
          <div className="text-xs uppercase tracking-widest text-ink-300 font-semibold mb-4">{t('ft.contact')}</div>
          <ul className="space-y-2.5 text-sm text-ink-400">
            <li><a href={`mailto:${COMPANY.emails.general}`} className="hover:text-white">{COMPANY.emails.general}</a></li>
            <li><a href={`mailto:${COMPANY.emails.support}`} className="hover:text-white">{COMPANY.emails.support}</a></li>
            {offices.map((o) => (
              <li key={o.city} className="pt-2"><div className="text-ink-200 font-medium">{o.city}</div><div>{o.address}</div>{o.phone && <a href={`tel:${o.phone.replace(/[^+\d]/g, '')}`} className="hover:text-white">{o.phone}</a>}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/5">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-wrap justify-between gap-3 text-xs text-ink-500">
          <span>© 2026 {COMPANY.legalName}. {t('ft.rights')}</span>
          <span>{t('land.footer')}</span>
        </div>
      </div>
    </footer>
  )
}
