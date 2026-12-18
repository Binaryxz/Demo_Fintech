import { useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Ban, CalendarCheck } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtDate, fmtMoney, fmtNum } from '../../lib/i18n'
import { PageHeader, Stat, Status, Tabs, toast, Donut } from '../../components/ui'
import { loanState, refreshLoanStatuses, writeOff, settleMatured, creditScore } from '../../lib/credit'
import { convert } from '../../lib/rates'

export default function CreditAdmin() {
  const { t } = useT()
  const { db, me, can } = useStaff()
  const [tab, setTab] = useState<'loans' | 'receivables'>('loans')
  const [filter, setFilter] = useState('')
  const loans = db.loans.filter((l) => !filter || l.product === filter || l.status === filter)
  const book = db.loans.filter((l) => l.status === 'active' || l.status === 'overdue')
  const usd = (v: number, a: string) => convert(v, a as any, 'USD')
  const outstanding = book.reduce((s, l) => s + usd(loanState(l).outstanding, l.asset), 0)
  const buckets = [
    { k: t('cra.current'), c: '#3ddc97', v: 0 }, { k: '1–30', c: '#f2c94c', v: 0 }, { k: '31–60', c: '#f0a35e', v: 0 }, { k: '61–90', c: '#e07a5f', v: 0 }, { k: '90+', c: '#d06978', v: 0 },
  ]
  for (const l of book) { const s = loanState(l); const v = usd(s.outstanding, l.asset); buckets[s.dpd === 0 ? 0 : s.dpd <= 30 ? 1 : s.dpd <= 60 ? 2 : s.dpd <= 90 ? 3 : 4].v += v }
  const npl = outstanding ? ((buckets[4].v + buckets[3].v) / outstanding) * 100 : 0
  const wRate = outstanding ? book.reduce((s, l) => s + l.rate * usd(loanState(l).outstanding, l.asset), 0) / outstanding : 0
  const rev = ['credit_interest', 'credit_origination', 'credit_late', 'anticipation'].reduce((s, k) => s + Object.entries(db.balances[`R:fees:${k}`] ?? {}).reduce((a, [as, v]) => a - convert(v ?? 0, as as any, 'USD'), 0), 0)
  const rcv = db.receivables
  const purchased = rcv.filter((r) => r.status === 'anticipated').reduce((s, r) => s + r.gross, 0)
  const matured = rcv.filter((r) => (r.status === 'scheduled' || r.status === 'anticipated') && r.due <= Date.now()).length
  return (
    <div className="fade-up">
      <PageHeader title={t('cra.title')} sub={t('cra.sub')} right={<div className="flex gap-2"><Tabs value={tab} onChange={setTab} items={[{ v: 'loans', label: t('cra.loans') }, { v: 'receivables', label: t('cra.receivables') }]} />{can('credit.write') && (tab === 'loans' ? <button onClick={() => { refreshLoanStatuses(me.email); toast('ok', t('cra.refreshed')) }} className="btn-ghost"><RefreshCw size={16} /></button> : <button onClick={() => { const n = settleMatured(me.email); toast('ok', t('cra.settled', { n })) }} className="btn-ghost"><CalendarCheck size={16} />{t('cra.settleMatured')} ({matured})</button>)}</div>} />
      {tab === 'loans' ? (<>
        <div className="grid sm:grid-cols-5 gap-4 mb-6">
          <Stat label={t('cra.book')} value={fmtMoney(outstanding, 'USD', { compact: true })} sub={`${book.length} ${t('cr.contracts')}`} />
          <Stat label="NPL 60+" value={`${fmtNum(npl)}%`} tone={npl > 5 ? 'rose' : 'amber'} />
          <Stat label={t('cra.avgRate')} value={`${fmtNum(wRate)}% ${t('cr.perMonth')}`} />
          <Stat label={t('cra.revenue')} value={fmtMoney(rev, 'USD')} tone="mint" />
          <Stat label={t('cra.rejected')} value={db.loans.filter((l) => l.status === 'rejected').length} tone="rose" />
        </div>
        <div className="space-y-6">
          <div className="card card-pad flex flex-wrap items-center gap-8">
            <div className="font-bold w-full -mb-4">{t('cra.aging')}</div>
            <Donut parts={buckets.map((b) => ({ v: b.v, c: b.c }))} size={120} />
            <div className="flex-1 grid sm:grid-cols-5 gap-3">{buckets.map((b) => <div key={b.k} className="rounded-xl bg-ink-900 px-3 py-2"><div className="flex items-center gap-2 text-[11px] text-ink-300"><span className="size-2.5 rounded-full" style={{ background: b.c }} />{b.k} {b.k !== t('cra.current') && t('cra.dpd')}</div><div className="font-bold mt-1">{fmtMoney(b.v, 'USD')}</div></div>)}</div>
          </div>
          <div className="card card-pad overflow-x-auto">
            <div className="flex gap-2 mb-3"><select className="input !w-auto !h-10" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">{t('smf.all')}</option>{['micro', 'personal', 'working_capital'].map((p) => <option key={p} value={p}>{t('cr.p.' + p)}</option>)}{['active', 'overdue', 'paid', 'rejected', 'written_off'].map((s) => <option key={s} value={s}>{t('st.' + s)}</option>)}</select></div>
            <table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>{t('adm.customer')}</th><th>{t('cra.product')}</th><th className="text-right">{t('cra.principal')}</th><th>{t('cr.term')}</th><th className="text-right">{t('cr.rate')} · CET</th><th className="text-right">{t('cr.outstanding')}</th><th>DPD</th><th>Status</th><th /></tr></thead>
              <tbody>{loans.map((l) => { const s = loanState(l); const u = db.users.find((x) => x.id === l.userId); return (
                <tr key={l.id}>
                  <td className="text-xs whitespace-nowrap">{fmtDate(l.createdAt, false)}</td>
                  <td className="text-xs"><Link className="text-brand-300" to={`/admin/users/${l.userId}`}>{u?.name}</Link><div className="text-[10px] text-ink-500">{u?.country} · score {l.score}{u ? ` → ${creditScore(db, u).score}` : ''}</div></td>
                  <td className="text-xs">{t('cr.p.' + l.product)}</td>
                  <td className="text-right text-xs font-semibold">{fmtMoney(l.principal, l.asset)}</td>
                  <td className="text-xs">{s.paid}/{l.term}</td>
                  <td className="text-right text-xs whitespace-nowrap">{fmtNum(l.rate)}%<div className="text-[10px] text-ink-500">CET {fmtNum(l.cet)}%</div></td>
                  <td className="text-right text-xs">{l.status === 'rejected' ? '—' : fmtMoney(s.outstanding, l.asset)}</td>
                  <td className={`text-xs ${s.dpd > 30 ? 'text-rose-300 font-bold' : s.dpd ? 'text-amber-300' : ''}`}>{l.status === 'active' || l.status === 'overdue' ? s.dpd : '—'}</td>
                  <td><Status s={l.status === 'active' && s.overdue ? 'overdue' : l.status} />{l.status === 'rejected' && <div className="text-[10px] text-rose-200 max-w-[200px] truncate" title={l.decision?.join('; ')}>{l.decision?.[0]}</div>}</td>
                  <td>{can('credit.write') && (l.status === 'overdue' || (l.status === 'active' && s.dpd > 90)) && <button title={t('cra.writeOff')} onClick={() => { if (confirm(t('cra.writeOffConfirm'))) { writeOff(l.id, me.email); toast('ok', t('cra.writtenOff')) } }} className="text-rose-300 cursor-pointer"><Ban size={14} /></button>}</td>
                </tr>) })}</tbody></table>
            {loans.length === 0 && <div className="text-sm text-ink-400 text-center py-8">{t('common.empty')}</div>}
          </div>
        </div>
      </>) : (<>
        <div className="grid sm:grid-cols-4 gap-4 mb-6">
          <Stat label={t('cra.purchased')} value={fmtMoney(purchased, 'BRL')} sub={t('cra.purchasedSub')} />
          <Stat label={t('cra.scheduledBook')} value={fmtMoney(rcv.filter((r) => r.status === 'scheduled').reduce((s, r) => s + r.gross, 0), 'BRL')} />
          <Stat label={t('cra.discountRev')} value={fmtMoney(-(db.balances['R:fees:anticipation']?.BRL ?? 0), 'BRL')} tone="mint" />
          <Stat label={t('cra.boletoDefault')} value={rcv.filter((r) => r.status === 'overdue').length} tone="rose" />
        </div>
        <div className="card card-pad overflow-x-auto">
          <table className="tbl"><thead><tr><th>{t('cr.due')}</th><th>{t('cra.merchant')}</th><th>{t('cra.type')}</th><th>{t('rcv.origin')}</th><th>{t('rcv.registry')}</th><th className="text-right">{t('rcv.gross')}</th><th className="text-right">{t('rcv.discount')}</th><th>Status</th></tr></thead>
            <tbody>{[...rcv].sort((a, b) => a.due - b.due).map((r) => <tr key={r.id}><td className="text-xs">{fmtDate(r.due, false)}</td><td className="text-xs"><Link className="text-brand-300" to={`/admin/users/${r.ownerId}`}>{db.users.find((u) => u.id === r.ownerId)?.businessName ?? db.users.find((u) => u.id === r.ownerId)?.name}</Link></td><td className="text-xs">{r.kind === 'card' ? `${r.brand} ${r.installment}` : 'Boleto'}</td><td className="text-xs text-ink-300">{r.kind === 'card' ? `${t('rcv.card')} ${r.source}` : r.payer}</td><td className="text-xs text-ink-300">{r.registry}</td><td className="text-right text-xs font-semibold">{fmtMoney(r.gross, 'BRL')}</td><td className="text-right text-xs">{r.discount ? fmtMoney(r.discount, 'BRL') : '—'}</td><td><Status s={r.status} /></td></tr>)}</tbody></table>
        </div>
      </>)}
    </div>
  )
}
