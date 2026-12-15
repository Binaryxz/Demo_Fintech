import type React from 'react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowDownUp, Plus, Send, Repeat, MoreHorizontal, Snowflake, Gauge, KeyRound, Fingerprint, Activity, Menu, X, Check } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Logo } from '../components/ui'
import LangSwitch from '../components/LangSwitch'
import { useT } from '../lib/i18n'
import { COMPANY } from '../lib/company'
import { BankCard } from '../components/BankCard'

const card = (design: 'aurora' | 'mint' | 'midnight' | 'metal' | 'gold', pan: string, kind: 'debit' | 'crypto' = 'debit', brand: 'VISA' | 'MASTERCARD' = 'VISA') => ({ design, brand, pan, exp: '12/29', cvv: '000', holder: 'ETHAN CARTER', kind, status: 'active' as const, form: 'physical' as const, label: '' })

export default function Landing() {
  const { t } = useT()
  const [menu, setMenu] = useState(false)
  const nav: [string, string][] = [['lp.nav.personal', '#accounts'], ['lp.nav.cards', '#cards'], ['lp.nav.crypto', '#crypto'], ['lp.nav.business', '#business']]
  return (
    <div className="min-h-full bg-white text-[#0b0c10]">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#0b0c10]/95 backdrop-blur text-white border-b border-white/5">
        <div className="max-w-7xl mx-auto flex items-center gap-8 px-5 h-16">
          <Link to="/"><Logo size={28} /></Link>
          <nav className="hidden md:flex gap-7 text-[15px] text-white/75">
            {nav.map(([k, h]) => <a key={k} href={h} onClick={(e) => { e.preventDefault(); document.querySelector(h)?.scrollIntoView({ behavior: 'smooth' }) }} className="hover:text-white">{t(k)}</a>)}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden sm:block"><LangSwitch /></div>
            <Link to="/login" className="hidden sm:inline-flex h-10 items-center px-5 rounded-full text-[15px] font-medium hover:bg-white/10">{t('lp.login')}</Link>
            <Link to="/signup" className="inline-flex h-10 items-center px-5 rounded-full bg-white text-[#0b0c10] text-[15px] font-medium hover:bg-white/90">{t('auth.openAccount')}</Link>
            <button onClick={() => setMenu(!menu)} className="md:hidden grid place-items-center size-10 rounded-full hover:bg-white/10" aria-label="Menu">{menu ? <X size={20} /> : <Menu size={20} />}</button>
          </div>
        </div>
        {menu && (
          <div className="md:hidden border-t border-white/5 px-5 py-4 space-y-3">
            {nav.map(([k, h]) => <a key={k} href={h} onClick={(e) => { e.preventDefault(); setMenu(false); document.querySelector(h)?.scrollIntoView({ behavior: 'smooth' }) }} className="block text-lg">{t(k)}</a>)}
            <div className="flex items-center gap-3 pt-2"><LangSwitch /><Link to="/login" className="text-lg">{t('lp.login')}</Link></div>
          </div>
        )}
      </header>

      {/* Hero */}
      <section className="bg-[#0b0c10] text-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-5 pt-16 md:pt-24 text-center">
          <h1 className="text-[52px] md:text-[104px] font-bold tracking-[-0.045em] leading-[0.92] max-w-5xl mx-auto">{t('lp.hero.t')}</h1>
          <p className="text-lg md:text-xl text-white/65 mt-7 max-w-2xl mx-auto">{t('lp.hero.s')}</p>
          <div className="flex flex-wrap justify-center gap-3 mt-9">
            <Link to="/signup" className="inline-flex h-14 items-center px-8 rounded-full bg-white text-[#0b0c10] text-[17px] font-medium hover:bg-white/90">{t('auth.openAccount')}</Link>
            <Link to="/login" className="inline-flex h-14 items-center px-8 rounded-full border border-white/25 text-[17px] font-medium hover:bg-white/10">{t('lp.login')}</Link>
          </div>
          <div className="relative mt-16 h-[440px] md:h-[520px]">
            <div className="hidden md:block absolute left-1/2 top-24 -translate-x-[560px] -rotate-[10deg] w-[340px]"><BankCard card={card('metal', '4532000000004411')} /></div>
            <div className="hidden md:block absolute left-1/2 top-40 translate-x-[230px] rotate-[8deg] w-[320px]"><BankCard card={card('aurora', '5412000000008099', 'crypto', 'MASTERCARD')} /></div>
            <div className="absolute left-1/2 -translate-x-1/2 top-0"><Phone><ScreenHome /></Phone></div>
          </div>
        </div>
      </section>

      {/* Rails */}
      <section className="border-b border-black/5">
        <div className="max-w-7xl mx-auto px-5 py-10 flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
          <span className="text-sm text-black/45 w-full md:w-auto text-center">{t('lp.rails')}</span>
          {['PIX', 'FedNow', 'ACH', 'SEPA', 'FPS', 'CHAPS', 'SPEI', 'SWIFT', 'VISA', 'Mastercard', 'USDT', 'USDC'].map((r) => <span key={r} className="text-xl md:text-2xl font-bold tracking-tight text-black/35">{r}</span>)}
        </div>
      </section>

      <Feature id="accounts" k="lp.s1.k" title="lp.s1.t" desc="lp.s1.d" to="/signup"><Phone><ScreenAccounts /></Phone></Feature>
      <Feature k="lp.s2.k" title="lp.s2.t" desc="lp.s2.d" to="/signup" reverse panel="#e9f2ff"><Phone><ScreenExchange /></Phone></Feature>
      <Feature id="cards" k="lp.s3.k" title="lp.s3.t" desc="lp.s3.d" to="/signup" tone="dark"><Phone><ScreenCards /></Phone></Feature>
      <Feature id="crypto" k="lp.s4.k" title="lp.s4.t" desc="lp.s4.d" to="/signup" reverse panel="#f4ecee"><Phone><ScreenCrypto /></Phone></Feature>
      <Feature id="business" k="lp.s5.k" title="lp.s5.t" desc="lp.s5.d" to="/signup" cta="lp.s5.b" tone="blue"><Phone><ScreenPos /></Phone></Feature>

      {/* Security */}
      <section className="max-w-7xl mx-auto px-5 py-24 md:py-32">
        <h2 className="text-[40px] md:text-[64px] font-bold tracking-[-0.04em] leading-[0.98] max-w-3xl">{t('lp.sec.t')}</h2>
        <div className="grid md:grid-cols-3 gap-5 mt-14">
          {([[<Fingerprint size={26} />, 'lp.sec1'], [<Snowflake size={26} />, 'lp.sec2'], [<Activity size={26} />, 'lp.sec3']] as [React.ReactNode, string][]).map(([i, k]) => (
            <div key={k} className="rounded-[32px] bg-[#f3f4f6] p-8 md:p-10">
              <div className="grid place-items-center size-14 rounded-full bg-[#0b0c10] text-white">{i}</div>
              <div className="text-2xl font-bold tracking-tight mt-8">{t(k + '.t')}</div>
              <p className="text-black/60 mt-3 text-[17px] leading-relaxed">{t(k + '.d')}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-5 pb-24">
        <div className="max-w-7xl mx-auto rounded-[40px] bg-[#0b0c10] text-white px-8 py-20 md:py-28 text-center">
          <h2 className="text-[44px] md:text-[80px] font-bold tracking-[-0.045em] leading-[0.95]">{t('lp.final.t')}</h2>
          <p className="text-lg text-white/65 mt-5">{t('lp.final.d')}</p>
          <Link to="/signup" className="inline-flex h-14 items-center gap-2 px-8 mt-9 rounded-full bg-white text-[#0b0c10] text-[17px] font-medium hover:bg-white/90">{t('auth.openAccount')} <ArrowRight size={18} /></Link>
        </div>
      </section>
      <div className="bg-[#0b0c10] text-white"><SiteFooter /></div>
    </div>
  )
}

function Feature({ id, k, title, desc, to, cta = 'lp.learn', reverse, tone = 'light', panel = '#f3f4f6', children }: { id?: string; k: string; title: string; desc: string; to: string; cta?: string; reverse?: boolean; tone?: 'light' | 'dark' | 'blue'; panel?: string; children: React.ReactNode }) {
  const { t } = useT()
  const bg = tone === 'dark' ? 'bg-[#0b0c10] text-white' : tone === 'blue' ? 'bg-[#305bf3] text-white' : 'bg-white'
  const sub = tone === 'light' ? 'text-black/60' : 'text-white/70'
  const panelBg = tone === 'dark' ? '#17191f' : tone === 'blue' ? '#2448d4' : panel
  const btn = tone === 'light' ? 'bg-[#0b0c10] text-white hover:bg-black' : 'bg-white text-[#0b0c10] hover:bg-white/90'
  return (
    <section id={id} className={`${bg} scroll-mt-16`}>
      <div className={`max-w-7xl mx-auto px-5 py-20 md:py-28 grid md:grid-cols-2 gap-12 md:gap-20 items-center`}>
        <div className={reverse ? 'md:order-2' : ''}>
          <div className={`text-sm font-medium uppercase tracking-[0.14em] ${tone === 'light' ? 'text-[#305bf3]' : 'text-white/60'}`}>{t(k)}</div>
          <h2 className="text-[40px] md:text-[64px] font-bold tracking-[-0.04em] leading-[0.98] mt-4">{t(title)}</h2>
          <p className={`text-lg md:text-xl mt-6 leading-relaxed max-w-lg ${sub}`}>{t(desc)}</p>
          <Link to={to} className={`inline-flex h-12 items-center gap-2 px-6 mt-9 rounded-full text-[16px] font-medium ${btn}`}>{t(cta)} <ArrowRight size={17} /></Link>
        </div>
        <div className={`relative h-[520px] md:h-[600px] rounded-[40px] overflow-hidden ${reverse ? 'md:order-1' : ''}`} style={{ background: panelBg }}>
          <div className="absolute left-1/2 -translate-x-1/2 top-14">{children}</div>
        </div>
      </div>
    </section>
  )
}

/* Phone frame and screens */
function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-[300px] h-[620px] rounded-[50px] bg-[#1b1d23] p-[9px] shadow-[0_40px_80px_-30px_rgba(0,0,0,.55)] text-left">
      <div className="relative h-full w-full rounded-[42px] overflow-hidden bg-[#0d0e12] text-white">
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 h-6 w-24 rounded-full bg-black z-10" />
        <div className="flex justify-between px-7 pt-3 text-[11px] font-semibold"><span>9:41</span><span>5G ▮</span></div>
        {children}
      </div>
    </div>
  )
}
function Avatar({ s = 'EC' }: { s?: string }) {
  return <div className="size-9 rounded-full bg-[#305bf3] grid place-items-center text-[12px] font-bold">{s}</div>
}
function Action({ i, l }: { i: React.ReactNode; l: string }) {
  return <div className="flex flex-col items-center gap-1.5"><span className="grid place-items-center size-11 rounded-full bg-white/10">{i}</span><span className="text-[10px] text-white/70">{l}</span></div>
}
function Row({ i, a, b, c, d, dc = 'text-white/50' }: { i: React.ReactNode; a: string; b: string; c: string; d?: string; dc?: string }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span className="grid place-items-center size-9 rounded-full bg-white/10 text-[15px] shrink-0">{i}</span>
      <div className="flex-1 min-w-0 leading-tight"><div className="text-[13px] font-medium truncate">{a}</div><div className="text-[11px] text-white/50">{b}</div></div>
      <div className="text-right leading-tight"><div className="text-[13px] font-semibold">{c}</div>{d && <div className={`text-[11px] ${dc}`}>{d}</div>}</div>
    </div>
  )
}
function ScreenHome() {
  return (
    <div className="px-5 pt-6">
      <div className="flex items-center gap-3"><Avatar /><div className="flex-1 h-9 rounded-full bg-white/10 px-4 flex items-center text-[12px] text-white/50">Search</div></div>
      <div className="text-center mt-10"><div className="text-[12px] text-white/60">Personal · USD</div><div className="text-[44px] font-bold tracking-tight leading-tight">$12,480<span className="text-[26px] text-white/60">.36</span></div><div className="inline-block mt-2 rounded-full bg-white/10 px-3 py-1 text-[11px]">Accounts</div></div>
      <div className="grid grid-cols-4 mt-8"><Action i={<Plus size={18} />} l="Add money" /><Action i={<Repeat size={17} />} l="Exchange" /><Action i={<Send size={16} />} l="Send" /><Action i={<MoreHorizontal size={18} />} l="More" /></div>
      <div className="mt-7 rounded-3xl bg-white/[0.06] px-4 py-2">
        <Row i="🛒" a="Whole Foods" b="Today, 10:24" c="-$42.18" />
        <Row i="☕" a="Blue Bottle Coffee" b="Today, 08:10" c="-$6.50" />
        <Row i="💼" a="Salary · Acme Inc." b="Yesterday" c="+$5,200.00" dc="text-[#43d18b]" d="ACH" />
        <Row i="🇪🇺" a="Exchanged to EUR" b="Mon" c="-$500.00" d="+€460.70" />
      </div>
    </div>
  )
}
function ScreenAccounts() {
  const rows: [string, string, string, string][] = [['🇺🇸', 'US Dollar', '$12,480.36', 'ACH · 0291'], ['🇪🇺', 'Euro', '€3,210.90', 'SEPA · DE89'], ['🇧🇷', 'Real brasileiro', 'R$18.420,00', 'PIX'], ['🇬🇧', 'British Pound', '£940.12', 'FPS · 04-00-04'], ['🇦🇪', 'UAE Dirham', 'AED 2,100.00', 'SWIFT'], ['🇸🇬', 'Singapore Dollar', 'S$860.40', 'SWIFT']]
  return (
    <div className="px-5 pt-6">
      <div className="text-[22px] font-bold">Accounts</div>
      <div className="text-[12px] text-white/50 mt-1">Total · $34,917.08</div>
      <div className="mt-5 rounded-3xl bg-white/[0.06] px-4 py-1">{rows.map(([f, n, v, d]) => <Row key={n} i={f} a={n} b={d} c={v} />)}</div>
      <div className="mt-4 h-11 rounded-full bg-white text-black grid place-items-center text-[13px] font-semibold">+ Add currency</div>
    </div>
  )
}
function ScreenExchange() {
  return (
    <div className="px-5 pt-6">
      <div className="text-[22px] font-bold">Exchange</div>
      <div className="text-[12px] text-[#6fbafc] mt-1">$1 = €0.9214 · rate locked</div>
      <div className="mt-6 rounded-3xl bg-white/[0.06] p-4"><div className="flex justify-between text-[12px] text-white/50"><span>🇺🇸 USD</span><span>Balance $12,480.36</span></div><div className="text-[32px] font-bold mt-2">-1,000</div></div>
      <div className="relative h-3"><span className="absolute left-1/2 -translate-x-1/2 -top-4 grid place-items-center size-10 rounded-full bg-[#0d0e12] border-4 border-[#0d0e12]"><span className="grid place-items-center size-8 rounded-full bg-white/15"><ArrowDownUp size={15} /></span></span></div>
      <div className="rounded-3xl bg-white/[0.06] p-4"><div className="flex justify-between text-[12px] text-white/50"><span>🇪🇺 EUR</span><span>Balance €3,210.90</span></div><div className="text-[32px] font-bold mt-2">+921.40</div></div>
      <div className="mt-4 space-y-2 text-[12px] text-white/60"><div className="flex justify-between"><span>Fee</span><span>€0.00</span></div><div className="flex justify-between"><span>You get</span><span className="text-white">€921.40</span></div></div>
      <div className="mt-6 h-12 rounded-full bg-[#305bf3] grid place-items-center text-[14px] font-semibold">Exchange</div>
    </div>
  )
}
function ScreenCards() {
  return (
    <div className="px-5 pt-6">
      <div className="text-[22px] font-bold">Cards</div>
      <div className="mt-5"><BankCard card={card('aurora', '4532000000008099')} small /></div>
      <div className="flex gap-2 mt-4 justify-center">{['Debit', 'Crypto', 'Virtual'].map((x, i) => <span key={x} className={`px-3 py-1.5 rounded-full text-[11px] ${i === 0 ? 'bg-white text-black' : 'bg-white/10'}`}>{x}</span>)}</div>
      <div className="mt-5 rounded-3xl bg-white/[0.06] px-4 py-1">
        <div className="flex items-center gap-3 py-3"><span className="grid place-items-center size-9 rounded-full bg-white/10"><Snowflake size={16} /></span><span className="flex-1 text-[13px]">Freeze card</span><span className="relative h-6 w-10 rounded-full bg-white/15"><span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-white" /></span></div>
        <div className="flex items-center gap-3 py-3"><span className="grid place-items-center size-9 rounded-full bg-white/10"><Gauge size={16} /></span><span className="flex-1 text-[13px]">Spending limit</span><span className="text-[12px] text-white/60">$2,000 / mo</span></div>
        <div className="flex items-center gap-3 py-3"><span className="grid place-items-center size-9 rounded-full bg-white/10"><KeyRound size={16} /></span><span className="flex-1 text-[13px]">Show PIN</span></div>
      </div>
    </div>
  )
}
function ScreenCrypto() {
  const rows: [string, string, string, string, string][] = [['₿', 'Bitcoin', '$97,412.10', '+2.4%', 'text-[#43d18b]'], ['Ξ', 'Ethereum', '$3,512.88', '+1.1%', 'text-[#43d18b]'], ['◎', 'Solana', '$188.40', '-0.8%', 'text-[#e49aa6]'], ['₮', 'Tether', '$1.00', '0.0%', 'text-white/50'], ['$', 'USD Coin', '$1.00', '0.0%', 'text-white/50']]
  return (
    <div className="px-5 pt-6">
      <div className="text-[22px] font-bold">Crypto</div>
      <div className="text-[32px] font-bold mt-3">$8,240.55</div>
      <div className="text-[12px] text-[#43d18b]">+$182.20 today</div>
      <div className="mt-5 rounded-3xl bg-white/[0.06] px-4 py-1">{rows.map(([i, n, p, c, cl]) => <Row key={n} i={i} a={n} b={n === 'Tether' ? 'USDT' : n === 'USD Coin' ? 'USDC' : ''} c={p} d={c} dc={cl} />)}</div>
      <div className="grid grid-cols-2 gap-2 mt-4"><div className="h-11 rounded-full bg-white text-black grid place-items-center text-[13px] font-semibold">Buy</div><div className="h-11 rounded-full bg-white/10 grid place-items-center text-[13px] font-semibold">Sell</div></div>
    </div>
  )
}
function ScreenPos() {
  return (
    <div className="px-5 pt-6 text-center">
      <div className="text-[13px] text-white/60">Aurora Café</div>
      <div className="text-[40px] font-bold mt-1">R$ 120,00</div>
      <div className="flex gap-1.5 justify-center mt-3">{['PIX', 'Debit', 'Credit'].map((x, i) => <span key={x} className={`px-3 py-1 rounded-full text-[11px] ${i === 0 ? 'bg-white text-black' : 'bg-white/10'}`}>{x}</span>)}</div>
      <div className="mt-6 mx-auto w-fit rounded-3xl bg-white p-4"><QRCodeSVG value="00020126580014br.gov.bcb.pix0136veltra-pos-aurora-cafe-120" size={168} /></div>
      <div className="mt-5 flex items-center justify-center gap-2 text-[12px] text-white/60"><span className="size-2 rounded-full bg-[#43d18b]" />Waiting for payment</div>
      <div className="mt-5 rounded-2xl bg-white/[0.06] px-4 py-3 flex items-center gap-3 text-left"><span className="grid place-items-center size-8 rounded-full bg-[#43d18b]/20 text-[#43d18b]"><Check size={15} /></span><div className="flex-1 text-[12px]">Paid · R$ 48,90 PIX → 8.97 USDT</div><span className="text-[11px] text-white/50">2 min</span></div>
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
