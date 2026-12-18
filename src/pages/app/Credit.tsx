import { useMemo, useState, type ReactElement } from 'react'
import { HandCoins, Sprout, Briefcase, Gauge, CheckCircle2, XCircle, CalendarClock, Info } from 'lucide-react'
import { useMe } from './AppLayout'
import { useT, fmtMoney, fmtDate, fmtNum } from '../../lib/i18n'
import { PageHeader, Field, Modal, Stat, Status, Tabs, toast, Row, useStepUp } from '../../components/ui'
import { PRODUCTS, creditScore, quoteLoan, contractLoan, payInstallment, loanState, lateCharge, homeAsset, costLabel } from '../../lib/credit'
import { convert } from '../../lib/rates'
import { custBal } from '../../lib/store'
import type { Loan, LoanProduct } from '../../lib/types'

const ICON: Record<LoanProduct, ReactElement> = { micro: <Sprout size={20} />, personal: <HandCoins size={20} />, working_capital: <Briefcase size={20} /> }

export default function Credit() {
  const { t } = useT()
  const { me, db } = useMe()
  const sc = useMemo(() => creditScore(db, me), [db, me])
  const asset = homeAsset(me)
  const loans = db.loans.filter((l) => l.userId === me.id)
  const active = loans.filter((l) => l.status === 'active' || l.status === 'overdue')
  const exposure = active.reduce((s, l) => s + loanState(l).outstanding, 0)
  const avail = Math.max(0, convert(sc.limitUSD, 'USD', asset) - exposure)
  const [tab, setTab] = useState<'offers' | 'loans'>(active.length ? 'loans' : 'offers')
  const [prod, setProd] = useState<LoanProduct | null>(null)
  const isBiz = me.type === 'business' || me.role === 'merchant'
  return (
    <div className="fade-up">
      <PageHeader title={t('cr.title')} sub={t('cr.sub')} right={<Tabs value={tab} onChange={setTab} items={[{ v: 'offers', label: t('cr.offers') }, { v: 'loans', label: `${t('cr.myLoans')} (${active.length})` }]} />} />
      <div className="grid lg:grid-cols-[1.1fr_2fr] gap-6 mb-6">
        <ScoreCard score={sc.score} band={sc.band} />
        <div className="grid sm:grid-cols-3 gap-4">
          <Stat label={t('cr.limit')} value={fmtMoney(convert(sc.limitUSD, 'USD', asset), asset)} sub={t('cr.preApproved')} />
          <Stat label={t('cr.available')} value={fmtMoney(avail, asset)} tone="mint" />
          <Stat label={t('cr.outstanding')} value={fmtMoney(exposure, asset)} sub={`${active.length} ${t('cr.contracts')}`} tone="amber" />
        </div>
      </div>
      {tab === 'offers' ? (
        <div className="grid md:grid-cols-3 gap-4">
          {PRODUCTS.map((p) => {
            const rate = p.rate(sc.band)
            const locked = (p.business && !isBiz) || sc.band === 'E'
            return (
              <div key={p.id} className={`card card-pad flex flex-col ${locked ? 'opacity-60' : ''}`}>
                <div className="flex items-center gap-3"><span className="icon-bubble size-11 text-brand-300">{ICON[p.id]}</span><div><div className="font-bold">{t('cr.p.' + p.id)}</div><div className="text-[11px] text-ink-400">{t('cr.p.' + p.id + '.d')}</div></div></div>
                <div className="mt-5 text-3xl font-extrabold">{fmtNum(rate)}%<span className="text-sm text-ink-400 font-semibold"> {t('cr.perMonth')}</span></div>
                <div className="text-xs text-ink-300 mt-1">{fmtMoney(convert(p.minUSD, 'USD', asset), asset, { compact: true })} – {fmtMoney(convert(p.maxUSD, 'USD', asset), asset, { compact: true })} · {p.terms[0]}–{p.terms[p.terms.length - 1]} {t('cr.months')}</div>
                {p.feePct > 0 && <div className="text-[11px] text-ink-400 mt-1">{t('cr.tac')} {p.feePct}%</div>}
                <div className="flex-1" />
                <button disabled={locked} onClick={() => setProd(p.id)} className="btn-primary w-full mt-5">{locked ? t('cr.unavailable') : t('cr.simulate')}</button>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {loans.length === 0 && <div className="card card-pad text-center text-sm text-ink-400 py-12">{t('cr.noLoans')}</div>}
          {loans.map((l) => <LoanCard key={l.id} l={l} />)}
        </div>
      )}
      {prod && <Simulator product={prod} onClose={() => setProd(null)} onDone={() => { setProd(null); setTab('loans') }} />}
    </div>
  )
}

function ScoreCard({ score, band }: { score: number; band: string }) {
  const { t } = useT()
  const pct = score / 1000
  const col = band === 'A' ? '#3ddc97' : band === 'B' ? '#6fbafc' : band === 'C' ? '#f2c94c' : band === 'D' ? '#f0a35e' : '#d06978'
  const R = 70, L = Math.PI * R
  return (
    <div className="card card-pad flex items-center gap-6">
      <svg viewBox="0 0 180 100" className="w-44 shrink-0">
        <path d="M20,90 A70,70 0 0 1 160,90" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="12" strokeLinecap="round" />
        <path d="M20,90 A70,70 0 0 1 160,90" fill="none" stroke={col} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${L * pct} ${L}`} />
        <text x="90" y="78" textAnchor="middle" fontSize="28" fontWeight="800" fill="#fff">{score}</text>
        <text x="90" y="95" textAnchor="middle" fontSize="9" fill="#8a90a2">/ 1000</text>
      </svg>
      <div>
        <div className="text-xs text-ink-400 flex items-center gap-1"><Gauge size={13} />{t('cr.score')}</div>
        <div className="text-2xl font-extrabold mt-1" style={{ color: col }}>{t('cr.band')} {band}</div>
        <div className="text-[11px] text-ink-400 mt-2 max-w-[220px]">{t('cr.scoreInfo')}</div>
      </div>
    </div>
  )
}

function Simulator({ product, onClose, onDone }: { product: LoanProduct; onClose: () => void; onDone: () => void }) {
  const { t } = useT()
  const { me, db } = useMe()
  const p = PRODUCTS.find((x) => x.id === product)!
  const asset = homeAsset(me)
  const min = Math.ceil(convert(p.minUSD, 'USD', asset)), max = Math.floor(convert(p.maxUSD, 'USD', asset))
  const [amount, setAmount] = useState(Math.min(max, Math.round(convert(product === 'micro' ? 600 : product === 'personal' ? 3000 : 15000, 'USD', asset) / 100) * 100))
  const [term, setTerm] = useState(p.terms[Math.min(1, p.terms.length - 1)])
  const [purpose, setPurpose] = useState(product === 'micro' ? 'stock' : product === 'working_capital' ? 'cashflow' : 'personal')
  const [accept, setAccept] = useState(false)
  const [res, setRes] = useState<{ ok: boolean; reasons?: string[] } | null>(null)
  const q = useMemo(() => quoteLoan(db, me, product, amount, term), [db, me, product, amount, term])
  const step = useStepUp()
  const cl = costLabel(me)
  const sign = () => step.ask(() => {
    try { contractLoan(me.id, { product, amount, term, purpose }); setRes({ ok: true }); toast('ok', t('cr.disbursed'), fmtMoney(q.net, asset)) } catch (e: any) { setRes({ ok: false, reasons: e.reasons }) }
  }, `${term}x ${fmtMoney(q.installment, asset)} · ${cl} ${fmtNum(q.cet)}%`)
  if (res) return (
    <Modal open onClose={res.ok ? onDone : onClose} title={t('cr.p.' + product)}>
      <div className="text-center py-4">
        {res.ok ? <CheckCircle2 size={56} className="mx-auto text-mint-400" /> : <XCircle size={56} className="mx-auto text-rose-300" />}
        <div className="text-xl font-extrabold mt-4">{res.ok ? t('cr.approved') : t('cr.denied')}</div>
        {res.ok ? <div className="text-sm text-ink-300 mt-2">{t('cr.creditedTo', { v: fmtMoney(q.net, asset) })}</div> : <ul className="text-sm text-ink-300 mt-3 space-y-1">{res.reasons?.map((r) => <li key={r}>• {r}</li>)}</ul>}
        <button onClick={res.ok ? onDone : onClose} className="btn-primary w-full mt-6">{t('common.close')}</button>
      </div>
    </Modal>
  )
  return (
    <Modal open onClose={onClose} title={`${t('cr.simulate')} · ${t('cr.p.' + product)}`} wide>
      <div className="grid md:grid-cols-2 gap-6">
        <div className="space-y-5">
          <Field label={`${t('common.amount')} (${asset})`}>
            <input className="input text-lg font-bold" inputMode="numeric" value={amount} onChange={(e) => setAmount(Math.min(max, +e.target.value.replace(/\D/g, '') || 0))} />
            <input type="range" min={min} max={max} step={Math.max(10, Math.round((max - min) / 200 / 10) * 10)} value={amount} onChange={(e) => setAmount(+e.target.value)} className="w-full mt-3 accent-[#305bf3]" />
            <div className="flex justify-between text-[10px] text-ink-400"><span>{fmtMoney(min, asset)}</span><span>{fmtMoney(max, asset)}</span></div>
          </Field>
          <Field label={t('cr.term')}>
            <div className="flex flex-wrap gap-2">{p.terms.map((n) => <button key={n} onClick={() => setTerm(n)} className={`px-4 h-10 rounded-xl border text-sm font-semibold cursor-pointer ${term === n ? 'border-brand-500 bg-brand-500/15' : 'border-white/10'}`}>{n}x</button>)}</div>
          </Field>
          <Field label={t('cr.purpose')}>
            <select className="input" value={purpose} onChange={(e) => setPurpose(e.target.value)}>{['stock', 'equipment', 'cashflow', 'personal', 'education', 'health', 'debt'].map((x) => <option key={x} value={x}>{t('cr.purpose.' + x)}</option>)}</select>
          </Field>
          {product === 'micro' && <div className="rounded-2xl bg-mint-500/10 border border-mint-500/20 p-3 text-xs text-mint-200 flex gap-2"><Sprout size={16} className="shrink-0" />{t('cr.microInfo')}</div>}
        </div>
        <div>
          <div className="rounded-2xl bg-ink-900 p-4">
            <div className="text-xs text-ink-400">{t('cr.installment')}</div>
            <div className="text-3xl font-extrabold">{term}x {fmtMoney(q.installment, asset)}</div>
            <div className="mt-3 space-y-0.5 text-sm">
              <Row k={t('cr.rate')} v={`${fmtNum(q.rate)}% ${t('cr.perMonth')} · ${fmtNum(((1 + q.rate / 100) ** 12 - 1) * 100)}% ${t('cr.perYear')}`} />
              {q.tax > 0 && <Row k="IOF" v={fmtMoney(q.tax, asset)} />}
              {q.fee > 0 && <Row k={t('cr.tac')} v={fmtMoney(q.fee, asset)} />}
              <Row k={t('cr.youReceive')} v={<b className="text-mint-400">{fmtMoney(q.net, asset)}</b>} />
              <Row k={t('cr.totalPay')} v={fmtMoney(q.total, asset)} />
              <Row k={cl} v={<b>{fmtNum(q.cet)}% {t('cr.perYear')}</b>} strong />
              <Row k={t('cr.firstDue')} v={fmtDate(q.schedule[0].due, false)} />
            </div>
          </div>
          <details className="mt-3 text-xs"><summary className="cursor-pointer text-ink-300">{t('cr.schedule')}</summary>
            <table className="tbl mt-2"><thead><tr><th>#</th><th>{t('cr.due')}</th><th className="text-right">{t('cr.principal')}</th><th className="text-right">{t('cr.interest')}</th><th className="text-right">{t('cr.installment')}</th></tr></thead>
              <tbody>{q.schedule.map((x) => <tr key={x.n}><td>{x.n}</td><td>{fmtDate(x.due, false)}</td><td className="text-right">{fmtNum(x.principal)}</td><td className="text-right">{fmtNum(x.interest)}</td><td className="text-right font-semibold">{fmtNum(x.amount)}</td></tr>)}</tbody></table>
          </details>
          {!q.ok && <div className="rounded-2xl bg-rose-500/10 border border-rose-500/20 p-3 mt-3 text-xs text-rose-200">{q.reasons.map((r) => <div key={r}>• {r}</div>)}</div>}
          <label className="flex gap-2 items-start text-[11px] text-ink-300 mt-4 cursor-pointer"><input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-0.5" />{t('cr.terms', { c: cl })}</label>
          <button disabled={!accept || amount < min} onClick={sign} className="btn-primary w-full mt-3">{t('cr.contract')}</button>
          <div className="text-[10px] text-ink-500 mt-2 flex gap-1"><Info size={11} className="shrink-0 mt-0.5" />{t('cr.disclaimer')}</div>
        </div>
      </div>
      {step.el}
    </Modal>
  )
}

function LoanCard({ l }: { l: Loan }) {
  const { t } = useT()
  const { me, db } = useMe()
  const s = loanState(l)
  const [open, setOpen] = useState(false)
  const next = s.next
  const late = next ? lateCharge(l, next, Date.now(), me.country) : 0
  const bal = custBal(db, me.id, l.asset)
  const pay = () => { try { payInstallment(l.id); toast('ok', t('cr.paid')) } catch (e: any) { toast('err', t('err.' + e.message)) } }
  const status = l.status === 'active' && s.overdue ? 'overdue' : l.status
  return (
    <div className="card card-pad">
      <div className="flex flex-wrap items-center gap-4">
        <span className="icon-bubble size-11 text-brand-300">{ICON[l.product]}</span>
        <div className="flex-1 min-w-[180px]"><div className="font-bold flex items-center gap-2">{t('cr.p.' + l.product)}<Status s={status} /></div><div className="text-[11px] text-ink-400">{fmtDate(l.createdAt, false)} · {fmtMoney(l.principal, l.asset)} · {l.term}x {fmtMoney(l.installment, l.asset)} · {fmtNum(l.rate)}% {t('cr.perMonth')}</div></div>
        {l.status !== 'rejected' && <div className="w-48"><div className="flex justify-between text-[11px] text-ink-400 mb-1"><span>{s.paid}/{l.term}</span><span>{fmtMoney(s.outstanding, l.asset)}</span></div><div className="h-1.5 rounded-full bg-ink-700"><div className="h-full rounded-full bg-mint-500" style={{ width: `${(s.paid / l.term) * 100}%` }} /></div></div>}
        {next && (l.status === 'active' || l.status === 'overdue') && (
          <div className="text-right">
            <div className={`text-[11px] flex items-center gap-1 justify-end ${s.overdue ? 'text-rose-300' : 'text-ink-400'}`}><CalendarClock size={12} />{s.overdue ? t('cr.daysLate', { n: s.dpd }) : fmtDate(next.due, false)}</div>
            <div className="font-bold">{fmtMoney(next.amount + late, l.asset)}</div>
          </div>
        )}
        {next && (l.status === 'active' || l.status === 'overdue') && <button disabled={bal < next.amount + late} onClick={pay} className={s.overdue ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}>{t('cr.payNext')}</button>}
        <button onClick={() => setOpen(!open)} className="text-xs text-brand-300 cursor-pointer">{open ? t('common.close') : t('cr.details')}</button>
      </div>
      {l.status === 'rejected' && <div className="text-xs text-rose-200 mt-3">{l.decision?.join(' · ')}</div>}
      {open && l.schedule.length > 0 && (
        <div className="overflow-x-auto mt-4">
          <table className="tbl"><thead><tr><th>#</th><th>{t('cr.due')}</th><th className="text-right">{t('cr.principal')}</th><th className="text-right">{t('cr.interest')}</th><th className="text-right">{t('cr.installment')}</th><th>Status</th></tr></thead>
            <tbody>{l.schedule.map((x) => <tr key={x.n}><td>{x.n}</td><td className="text-xs">{fmtDate(x.due, false)}</td><td className="text-right text-xs">{fmtNum(x.principal)}</td><td className="text-right text-xs">{fmtNum(x.interest)}</td><td className="text-right text-xs font-semibold">{fmtNum(x.amount + (x.late ?? 0))}</td><td><Status s={x.paidAt ? 'paid' : x.due < Date.now() ? 'overdue' : 'scheduled'} /></td></tr>)}</tbody></table>
          <div className="text-[11px] text-ink-400 mt-2">IOF {fmtMoney(l.tax, l.asset)} · {t('cr.tac')} {fmtMoney(l.fee, l.asset)} · {costLabel(me)} {fmtNum(l.cet)}% {t('cr.perYear')} · score {l.score}</div>
        </div>
      )}
    </div>
  )
}
