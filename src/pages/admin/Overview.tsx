import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Users, Wallet, Activity, DollarSign, ShieldAlert, ScanFace, Clock, CheckCircle2, XCircle } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtMoney, fmtRel } from '../../lib/i18n'
import { PageHeader, Stat, Bars, Status, Donut, AreaChart } from '../../components/ui'
import { convert, useRates } from '../../lib/rates'
import { verifyLedger } from '../../lib/store'
import type { Asset } from '../../lib/assets'
import { RULES } from '../../lib/compliance'

export function revenueByType(balances: Record<string, Partial<Record<Asset, number>>>) {
  const out: Record<string, number> = {}
  for (const [acct, bal] of Object.entries(balances)) if (acct.startsWith('R:fees:')) {
    const k = acct.slice(7)
    for (const [a, v] of Object.entries(bal)) out[k] = (out[k] ?? 0) + convert(-(v ?? 0), a as Asset, 'USD')
  }
  return out
}
export function custLiabilitiesUSD(balances: Record<string, Partial<Record<Asset, number>>>) {
  let s = 0
  for (const [acct, bal] of Object.entries(balances)) if (acct.startsWith('L:cust:') || acct.startsWith('L:hold:')) for (const [a, v] of Object.entries(bal)) s += convert(-(v ?? 0), a as Asset, 'USD')
  return s
}

export default function Overview() {
  const { t } = useT()
  const { db } = useStaff()
  useRates()
  const customers = db.users.filter((u) => u.role === 'customer' || u.role === 'merchant')
  const aum = custLiabilitiesUSD(db.balances)
  const day = Date.now() - 86400000
  const vol24 = db.txs.filter((x) => x.ts > day && x.status === 'completed').reduce((s, x) => s + x.usd, 0)
  const rev = revenueByType(db.balances)
  const revTotal = Object.values(rev).reduce((a, b) => a + b, 0)
  const openAlerts = db.alerts.filter((a) => ['open', 'investigating', 'escalated'].includes(a.status))
  const pendingKyc = db.kyc.filter((k) => k.status === 'review' || k.status === 'pending')
  const held = db.txs.filter((x) => x.status === 'pending_review')
  const ledger = useMemo(() => verifyLedger(db), [db.journal.length])
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => { const d0 = new Date(); d0.setHours(0, 0, 0, 0); const s = d0.getTime() - (13 - i) * 86400000; return { label: String(new Date(s).getDate()), v: db.txs.filter((x) => x.ts >= s && x.ts < s + 86400000 && x.status === 'completed').reduce((a, x) => a + x.usd, 0) } }), [db.txs])
  const mix = useMemo(() => { const m: Record<string, number> = {}; db.txs.forEach((x) => { m[x.type] = (m[x.type] ?? 0) + 1 }); return Object.entries(m).sort((a, b) => b[1] - a[1]) }, [db.txs])
  const colors = ['#7b61ff', '#00e0c6', '#f472b6', '#fbbf24', '#60a5fa', '#a78bfa', '#34d399', '#fb7185', '#22d3ee', '#facc15']
  const kycDist = ['approved', 'review', 'pending', 'rejected', 'none'].map((s) => ({ s, n: customers.filter((u) => u.kycStatus === s).length }))
  return (
    <div className="fade-up space-y-6">
      <PageHeader title={t('adm.overview')} sub={t('adm.overviewSub')} />
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Stat label={t('adm.customers')} value={customers.length} sub={`${customers.filter((u) => u.status === 'active').length} ${t('st.active')}`} icon={<Users size={18} />} />
        <Stat label={t('adm.aum')} value={fmtMoney(aum, 'USD', { compact: true })} sub={t('adm.aumSub')} icon={<Wallet size={18} />} tone="mint" />
        <Stat label={t('adm.vol24')} value={fmtMoney(vol24, 'USD', { compact: true })} sub={`${db.txs.filter((x) => x.ts > day).length} txs`} icon={<Activity size={18} />} />
        <Stat label={t('adm.revenue')} value={fmtMoney(revTotal, 'USD', { compact: true })} sub={t('adm.revenueSub')} icon={<DollarSign size={18} />} tone="amber" />
      </div>
      <div className="grid sm:grid-cols-3 gap-4">
        <Link to="/admin/compliance" className="card card-pad hover:border-rose-500/40 transition"><div className="flex items-center gap-3"><ShieldAlert className="text-rose-300" /><div><div className="text-2xl font-extrabold">{openAlerts.length}</div><div className="text-xs text-ink-300">{t('adm.openAlerts')}</div></div></div></Link>
        <Link to="/admin/kyc" className="card card-pad hover:border-amber-500/40 transition"><div className="flex items-center gap-3"><ScanFace className="text-amber-300" /><div><div className="text-2xl font-extrabold">{pendingKyc.length}</div><div className="text-xs text-ink-300">{t('adm.pendingKyc')}</div></div></div></Link>
        <Link to="/admin/compliance" className="card card-pad hover:border-sky-500/40 transition"><div className="flex items-center gap-3"><Clock className="text-sky-300" /><div><div className="text-2xl font-extrabold">{held.length}</div><div className="text-xs text-ink-300">{t('adm.heldTx')}</div></div></div></Link>
      </div>
      <div className="grid xl:grid-cols-3 gap-6">
        <div className="card card-pad xl:col-span-2"><div className="font-bold mb-4">{t('adm.volume14')}</div><Bars data={days} h={180} /></div>
        <div className="card card-pad">
          <div className="font-bold mb-4">{t('adm.revByType')}</div>
          {Object.entries(rev).sort((a, b) => b[1] - a[1]).map(([k, v], i) => (
            <div key={k} className="mb-2.5"><div className="flex justify-between text-xs mb-1"><span>{k}</span><span className="text-ink-300">{fmtMoney(v, 'USD')}</span></div><div className="h-1.5 rounded-full bg-ink-700"><div className="h-full rounded-full" style={{ width: `${(v / (revTotal || 1)) * 100}%`, background: colors[i % colors.length] }} /></div></div>
          ))}
        </div>
      </div>
      <div className="grid xl:grid-cols-3 gap-6">
        <div className="card card-pad">
          <div className="font-bold mb-4">{t('adm.txMix')}</div>
          <div className="flex items-center gap-4"><Donut parts={mix.map(([, n], i) => ({ v: n, c: colors[i % colors.length] }))} size={130} /><div className="text-xs space-y-1 flex-1">{mix.slice(0, 8).map(([k, n], i) => <div key={k} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: colors[i % colors.length] }} /><span className="flex-1">{t('tx.' + k)}</span><span className="text-ink-300">{n}</span></div>)}</div></div>
        </div>
        <div className="card card-pad">
          <div className="font-bold mb-4">{t('adm.kycFunnel')}</div>
          {kycDist.map((k) => <div key={k.s} className="flex items-center justify-between py-1.5"><Status s={k.s} /><span className="font-bold">{k.n}</span></div>)}
        </div>
        <div className="card card-pad">
          <div className="font-bold mb-4">{t('adm.health')}</div>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between"><span>{t('adm.chain')}</span>{ledger.chainOk ? <CheckCircle2 className="text-mint-400" size={18} /> : <XCircle className="text-rose-400" size={18} />}</div>
            <div className="flex items-center justify-between"><span>{t('adm.trialBalance')}</span>{ledger.balanced ? <CheckCircle2 className="text-mint-400" size={18} /> : <XCircle className="text-rose-400" size={18} />}</div>
            <div className="flex items-center justify-between"><span>{t('adm.entries')}</span><b>{ledger.entries}</b></div>
            <div className="flex items-center justify-between"><span>{t('adm.auditEvents')}</span><b>{db.audit.length}</b></div>
            <div className="flex items-center justify-between"><span>{t('adm.feed')}</span><span className="chip bg-mint-500/12 text-mint-400">LIVE</span></div>
          </div>
        </div>
      </div>
      <div className="card card-pad">
        <div className="flex justify-between mb-3"><div className="font-bold">{t('adm.latestAlerts')}</div><Link to="/admin/compliance" className="text-xs text-brand-300 font-semibold">{t('common.seeAll')}</Link></div>
        <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>{t('adm.rule')}</th><th>{t('adm.customer')}</th><th>{t('adm.severity')}</th><th>Score</th><th>Status</th></tr></thead>
          <tbody>{db.alerts.slice(0, 8).map((a) => <tr key={a.id}><td className="text-xs text-ink-300">{fmtRel(a.ts)}</td><td className="font-semibold">{RULES[a.rule]?.name ?? a.rule}</td><td><Link to={`/admin/users/${a.userId}`} className="text-brand-300">{db.users.find((u) => u.id === a.userId)?.name}</Link></td><td><Status s={a.severity} /></td><td>{a.score}</td><td><Status s={a.status} /></td></tr>)}</tbody></table></div>
      </div>
    </div>
  )
}
