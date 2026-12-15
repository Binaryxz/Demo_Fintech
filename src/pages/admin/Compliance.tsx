import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldAlert, Clock, Search, FileWarning, Check, X, UserCheck, ArrowUpCircle, Wallet, Snowflake } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtDate, fmtMoney, fmtRel } from '../../lib/i18n'
import { PageHeader, Status, Tabs, Modal, Field, toast, Row, Stat } from '../../components/ui'
import { RULES, addressRisk, screenName } from '../../lib/compliance'
import { decideTx } from '../../lib/engine'
import { audit, mutate, patchUser, uid } from '../../lib/store'
import { sarTypeFor, REPORT_META, jurisdictionOf } from '../../lib/jurisdictions'
import { TxDetail } from '../../components/Tx'
import type { Alert, Tx } from '../../lib/types'

export default function Compliance() {
  const { t } = useT()
  const { db } = useStaff()
  const [tab, setTab] = useState<'alerts' | 'holds' | 'screening' | 'risk'>('alerts')
  const open = db.alerts.filter((a) => ['open', 'investigating', 'escalated'].includes(a.status))
  const held = db.txs.filter((x) => x.status === 'pending_review')
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.compliance')} sub={t('adm.complianceSub')} right={<Tabs value={tab} onChange={setTab} items={[{ v: 'alerts', label: `${t('adm.alerts')} (${open.length})` }, { v: 'holds', label: `${t('adm.holds')} (${held.length})` }, { v: 'screening', label: t('adm.tools') }, { v: 'risk', label: t('adm.riskMap') }]} />} />
      <div className="grid sm:grid-cols-4 gap-4 mb-6">
        <Stat label={t('adm.openAlerts')} value={open.length} icon={<ShieldAlert size={18} />} tone="rose" />
        <Stat label={t('adm.critical')} value={open.filter((a) => a.severity === 'critical').length} tone="rose" />
        <Stat label={t('adm.heldTx')} value={held.length} icon={<Clock size={18} />} tone="amber" />
        <Stat label={t('adm.sars')} value={db.alerts.filter((a) => a.status === 'sar_filed').length} icon={<FileWarning size={18} />} />
      </div>
      {tab === 'alerts' && <Alerts />}
      {tab === 'holds' && <Holds />}
      {tab === 'screening' && <Tools />}
      {tab === 'risk' && <RiskMap />}
    </div>
  )
}

function Alerts() {
  const { t } = useT()
  const { db } = useStaff()
  const [status, setStatus] = useState('active')
  const [sev, setSev] = useState('')
  const [sel, setSel] = useState<Alert | null>(null)
  const list = useMemo(() => db.alerts.filter((a) => (status === 'active' ? ['open', 'investigating', 'escalated'].includes(a.status) : !status || a.status === status) && (!sev || a.severity === sev)), [db.alerts, status, sev])
  const live = sel ? db.alerts.find((a) => a.id === sel.id) ?? null : null
  return (
    <div className="card card-pad">
      <div className="flex flex-wrap gap-3 mb-4">
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}><option value="active">{t('adm.activeCases')}</option><option value="">{t('common.all')}</option>{['open', 'investigating', 'escalated', 'closed_fp', 'closed_tp', 'sar_filed'].map((s) => <option key={s} value={s}>{t('st.' + s)}</option>)}</select>
        <select className="input !w-auto" value={sev} onChange={(e) => setSev(e.target.value)}><option value="">{t('adm.severity')}</option>{['low', 'medium', 'high', 'critical'].map((s) => <option key={s} value={s}>{t('st.' + s)}</option>)}</select>
      </div>
      <div className="overflow-x-auto">
        <table className="tbl"><thead><tr><th>ID</th><th>{t('tx.date')}</th><th>{t('adm.rule')}</th><th>{t('adm.customer')}</th><th>Detail</th><th>{t('adm.severity')}</th><th>Score</th><th>{t('adm.assignee')}</th><th>Status</th></tr></thead>
          <tbody>{list.map((a) => (
            <tr key={a.id} onClick={() => setSel(a)} className="cursor-pointer">
              <td className="font-mono text-[11px]">{a.id}</td><td className="text-xs text-ink-300">{fmtRel(a.ts)}</td><td className="font-semibold">{RULES[a.rule]?.name ?? a.rule}</td>
              <td>{db.users.find((u) => u.id === a.userId)?.name}</td><td className="text-xs text-ink-300 max-w-[260px] truncate">{a.detail}</td>
              <td><Status s={a.severity} /></td><td>{a.score}</td><td className="text-xs">{a.assignee ?? '—'}</td><td><Status s={a.status} /></td>
            </tr>))}</tbody>
        </table>
      </div>
      {live && <CaseModal a={live} onClose={() => setSel(null)} />}
    </div>
  )
}

function CaseModal({ a, onClose }: { a: Alert; onClose: () => void }) {
  const { t } = useT()
  const { db, me } = useStaff()
  const u = db.users.find((x) => x.id === a.userId)!
  const tx = db.txs.find((x) => x.id === a.txId)
  const [note, setNote] = useState('')
  const [sar, setSar] = useState(false)
  const [txOpen, setTxOpen] = useState<Tx | null>(null)
  const related = db.alerts.filter((x) => x.userId === a.userId && x.id !== a.id).slice(0, 6)
  const upd = (p: Partial<Alert>, action: string) => mutate((d) => { d.alerts = d.alerts.map((x) => (x.id === a.id ? { ...x, ...p, notes: note ? [...x.notes, { ts: Date.now(), by: me.name, text: note }] : x.notes } : x)); audit(d, me.email, action, a.id, note) })
  const narrative = `On ${new Date(a.ts).toISOString().slice(0, 10)}, Veltra transaction monitoring generated alert ${a.id} (${RULES[a.rule]?.name}) for customer ${u.name} (ID ${u.id}, ${u.country}). ${a.detail}. Customer risk: ${u.riskLevel} (${u.riskScore}/100); KYC level ${u.kycLevel}. ${tx ? `Transaction ${tx.id} via ${tx.rail ?? tx.network ?? tx.type} to ${tx.counterparty?.name ?? 'n/a'} (${tx.counterparty?.country ?? ''}).` : ''} Total 30-day activity: USD ${db.txs.filter((x) => x.userId === u.id && x.ts > Date.now() - 30 * 86400000).reduce((s, x) => s + x.usd, 0).toFixed(0)}. Related alerts: ${related.length}. The activity is inconsistent with the customer's declared profile and is reported as suspicious.`
  const [narr, setNarr] = useState(narrative)
  return (
    <Modal open onClose={onClose} title={<span className="flex items-center gap-2">{t('adm.case')} {a.id}<Status s={a.status} /></span>} wide>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-ink-900 p-4">
          <div className="font-bold mb-2">{RULES[a.rule]?.name}</div>
          <div className="text-xs text-ink-300 mb-3">{RULES[a.rule]?.desc}</div>
          <Row k={t('adm.severity')} v={<Status s={a.severity} />} /><Row k="Score" v={a.score} /><Row k={t('tx.date')} v={fmtDate(a.ts)} /><Row k="Detail" v={<span className="text-xs">{a.detail}</span>} />
          {tx && <button onClick={() => setTxOpen(tx)} className="btn-ghost btn-sm mt-3 w-full">{t('adm.viewTx')}</button>}
        </div>
        <div className="rounded-2xl bg-ink-900 p-4">
          <div className="font-bold mb-2"><Link to={`/admin/users/${u.id}`} className="text-brand-300">{u.name}</Link></div>
          <Row k="KYC" v={<Status s={u.kycStatus} />} /><Row k="Risk" v={<Status s={u.riskLevel} />} /><Row k="Status" v={<Status s={u.status} />} /><Row k="PEP" v={u.pep ? 'YES' : 'no'} /><Row k={t('adm.relatedAlerts')} v={related.length} />
          {u.status !== 'frozen' && <button onClick={() => { mutate((d) => { patchUser(d, u.id, { status: 'frozen' }); audit(d, me.email, 'ACCOUNT_FROZEN', u.id, `case ${a.id}`) }); toast('ok', t('adm.frozenDone')) }} className="btn-danger btn-sm mt-3 w-full"><Snowflake size={14} />{t('adm.freeze')}</button>}
        </div>
      </div>
      <div className="mt-4">
        <div className="font-bold mb-2 text-sm">{t('adm.timeline')}</div>
        {a.notes.map((n, i) => <div key={i} className="text-xs py-1.5 border-b border-white/5"><b>{n.by}</b> · {fmtDate(n.ts)} — {n.text}</div>)}
        {a.sar && <div className="text-xs mt-2 rounded-xl bg-fuchsia-500/10 text-fuchsia-200 p-3">SAR {a.sar.ref} · {a.sar.agency} · {fmtDate(a.sar.filedAt)}</div>}
        <textarea className="input !h-20 py-3 mt-3" placeholder={t('adm.caseNote')} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mt-4">
        <button onClick={() => { upd({ assignee: me.name, status: 'investigating' }, 'ALERT_ASSIGNED'); setNote('') }} className="btn-ghost btn-sm"><UserCheck size={14} />{t('adm.assignMe')}</button>
        <button onClick={() => { upd({ status: 'escalated' }, 'ALERT_ESCALATED'); setNote('') }} className="btn-ghost btn-sm"><ArrowUpCircle size={14} />{t('adm.escalate')}</button>
        <button onClick={() => { if (!note) return toast('err', t('adm.noteRequired')); upd({ status: 'closed_fp' }, 'ALERT_CLOSED_FP'); onClose() }} className="btn-ghost btn-sm"><Check size={14} />{t('adm.falsePositive')}</button>
        <button onClick={() => { if (!note) return toast('err', t('adm.noteRequired')); upd({ status: 'closed_tp' }, 'ALERT_CLOSED_TP'); onClose() }} className="btn-ghost btn-sm"><X size={14} />{t('adm.truePositive')}</button>
        <button onClick={() => setSar(true)} className="btn-danger btn-sm"><FileWarning size={14} />{t('adm.fileSar')}</button>
      </div>
      <Modal open={sar} onClose={() => setSar(false)} title={t('adm.fileSar')} wide>
        <div className="text-xs text-ink-300 mb-3">{t('adm.sarInfo')} <b className="text-white">{REPORT_META[sarTypeFor(u.country)].name} · {REPORT_META[sarTypeFor(u.country)].agency}</b></div>
        <Field label={t('adm.narrative')}><textarea className="input !h-56 py-3 text-xs leading-relaxed" value={narr} onChange={(e) => setNarr(e.target.value)} /></Field>
        <div className="text-[11px] text-amber-300 mt-2">{t('adm.tippingOff')}</div>
        <button onClick={() => { const rt = sarTypeFor(u.country); const ref = `${rt.split('_')[0]}-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 899999)}`; mutate((d) => { d.alerts = d.alerts.map((x) => (x.userId === a.userId && x.txId === a.txId) || x.id === a.id ? { ...x, status: 'sar_filed', sar: { ref, filedAt: Date.now(), agency: REPORT_META[rt].agency, narrative: narr } } : x); d.reports.unshift({ id: uid('rpt'), ts: Date.now(), type: rt, jurisdiction: jurisdictionOf(u.country), userId: u.id, txId: a.txId, alertId: a.id, amountUSD: tx?.usd ?? 0, status: 'filed', ref, filedBy: me.email, filedAt: Date.now(), narrative: narr }); audit(d, me.email, 'SAR_FILED', a.id, ref) }); toast('ok', t('adm.sarFiled'), ref); setSar(false); onClose() }} className="btn-primary w-full mt-4">{t('adm.submitSar')}</button>
      </Modal>
      <TxDetail tx={txOpen} onClose={() => setTxOpen(null)} admin />
    </Modal>
  )
}

function Holds() {
  const { t } = useT()
  const { db, me } = useStaff()
  const held = db.txs.filter((x) => x.status === 'pending_review')
  const [sel, setSel] = useState<Tx | null>(null)
  return (
    <div className="card card-pad overflow-x-auto">
      {held.length === 0 ? <div className="text-center text-sm text-ink-400 py-10">{t('adm.noHolds')}</div> : (
        <table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>{t('adm.customer')}</th><th>Type</th><th>{t('common.amount')}</th><th>USD</th><th>{t('adm.rule')}</th><th>Score</th><th /></tr></thead>
          <tbody>{held.map((x) => (
            <tr key={x.id}>
              <td className="text-xs">{fmtDate(x.ts)}</td><td><Link to={`/admin/users/${x.userId}`} className="text-brand-300">{db.users.find((u) => u.id === x.userId)?.name}</Link></td>
              <td className="text-xs">{t('tx.' + x.type)}</td><td className="font-semibold">{fmtMoney(x.amount, x.asset)}</td><td>{fmtMoney(x.usd, 'USD')}</td>
              <td className="text-xs">{x.risk.rules.map((r) => RULES[r]?.name ?? r).join(', ')}</td><td>{x.risk.score}</td>
              <td className="flex gap-1.5">
                <button onClick={() => setSel(x)} className="btn-ghost btn-sm">{t('common.details')}</button>
                <button onClick={() => { decideTx(x.id, true, me.email); toast('ok', t('adm.released')) }} className="btn-mint btn-sm"><Check size={14} /></button>
                <button onClick={() => { decideTx(x.id, false, me.email); toast('ok', t('adm.rejectedTx')) }} className="btn-danger btn-sm"><X size={14} /></button>
              </td>
            </tr>))}</tbody>
        </table>
      )}
      <TxDetail tx={sel} onClose={() => setSel(null)} admin />
    </div>
  )
}

function Tools() {
  const { t } = useT()
  const { db, me } = useStaff()
  const [name, setName] = useState('')
  const [addr, setAddr] = useState('')
  const hits = name.length > 2 ? screenName(name, db.rules.sanctionsList) : []
  const internal = name.length > 2 ? db.users.filter((u) => screenName(u.name, [name]).length) : []
  const risk = addr ? addressRisk(addr, db.rules.blacklistedAddresses) : null
  const rescreen = () => {
    let n = 0
    mutate((d) => {
      for (const u of d.users) { const h = screenName(u.name, d.rules.sanctionsList); if (h.length) { n++; d.alerts.unshift({ id: 'alr_' + Math.random().toString(16).slice(2, 12), ts: Date.now(), userId: u.id, rule: 'SANCTIONS', severity: 'critical', status: 'open', score: 100, detail: `Batch re-screening: ${h[0].entry} (${h[0].score}%)`, notes: [] }) } }
      audit(d, me.email, 'BATCH_RESCREEN', 'all_customers', `${n} hits`)
    })
    toast('ok', t('adm.rescreenDone', { n }))
  }
  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="card card-pad">
        <div className="font-bold flex items-center gap-2 mb-3"><Search size={18} className="text-brand-300" />{t('adm.nameScreening')}</div>
        <input className="input" placeholder={t('adm.nameScreeningPh')} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="mt-4 space-y-2">
          {name.length > 2 && hits.length === 0 && <div className="text-sm text-mint-400">✓ {t('scr.clear')} — {db.rules.sanctionsList.length} entries</div>}
          {hits.map((h) => <div key={h.entry} className="flex justify-between rounded-xl bg-rose-500/10 px-3 py-2 text-sm"><span className="text-rose-200">{h.entry}</span><b className="text-rose-300">{h.score}%</b></div>)}
          {internal.length > 0 && <div className="text-xs text-ink-300 mt-2">{t('adm.internalMatches')}: {internal.map((u) => <Link key={u.id} to={`/admin/users/${u.id}`} className="text-brand-300 mr-2">{u.name}</Link>)}</div>}
        </div>
        <button onClick={rescreen} className="btn-ghost w-full mt-5">{t('adm.rescreen')}</button>
      </div>
      <div className="card card-pad">
        <div className="font-bold flex items-center gap-2 mb-3"><Wallet size={18} className="text-brand-300" />{t('adm.walletScreening')}</div>
        <input className="input font-mono text-xs" placeholder="0x… / T… / bc1…" value={addr} onChange={(e) => setAddr(e.target.value.trim())} />
        {risk && (
          <div className="mt-4">
            <div className="flex items-center gap-4">
              <div className={`text-4xl font-extrabold ${risk.score > 60 ? 'text-rose-300' : risk.score > 30 ? 'text-amber-300' : 'text-mint-400'}`}>{risk.score}</div>
              <div className="text-sm">{risk.category}</div>
            </div>
            <div className="h-2 rounded-full bg-ink-700 mt-3"><div className="h-full rounded-full" style={{ width: `${risk.score}%`, background: risk.score > 60 ? '#d06978' : risk.score > 30 ? '#fbbf24' : '#6fbafc' }} /></div>
            <div className="grid grid-cols-2 gap-2 mt-4 text-xs">{[['Exchange', 100 - risk.score], ['Mixer', risk.score > 90 ? 60 : 0], ['Gambling', risk.score > 60 ? 25 : 2], ['Darknet', risk.score >= 100 ? 30 : 0]].map(([k, v]) => <div key={k as string} className="rounded-xl bg-ink-900 px-3 py-2 flex justify-between"><span>{k}</span><b>{v}%</b></div>)}</div>
          </div>
        )}
        <div className="text-[11px] text-ink-400 mt-4">{t('adm.walletInfo')}</div>
      </div>
    </div>
  )
}

function RiskMap() {
  const { t } = useT()
  const { db } = useStaff()
  const cust = db.users.filter((u) => u.role === 'customer' || u.role === 'merchant')
  const levels = ['low', 'medium', 'high', 'critical'] as const
  const byCountry = Object.entries(cust.reduce((m, u) => ({ ...m, [u.country]: (m[u.country] ?? 0) + 1 }), {} as Record<string, number>)).sort((a, b) => b[1] - a[1])
  const byRule = Object.entries(db.alerts.reduce((m, a) => ({ ...m, [a.rule]: (m[a.rule] ?? 0) + 1 }), {} as Record<string, number>)).sort((a, b) => b[1] - a[1])
  return (
    <div className="grid md:grid-cols-3 gap-6">
      <div className="card card-pad"><div className="font-bold mb-4">{t('adm.custRisk')}</div>{levels.map((l) => { const n = cust.filter((u) => u.riskLevel === l).length; return <div key={l} className="mb-3"><div className="flex justify-between text-xs mb-1"><Status s={l} /><b>{n}</b></div><div className="h-2 rounded-full bg-ink-700"><div className="h-full rounded-full" style={{ width: `${(n / cust.length) * 100}%`, background: { low: '#6fbafc', medium: '#fbbf24', high: '#fb923c', critical: '#d06978' }[l] }} /></div></div> })}</div>
      <div className="card card-pad"><div className="font-bold mb-4">{t('adm.byCountry')}</div>{byCountry.map(([c, n]) => <div key={c} className="flex justify-between text-sm py-1"><span className={db.rules.highRiskCountries.includes(c) ? 'text-rose-300' : ''}>{c}{db.rules.highRiskCountries.includes(c) && ' ⚠'}</span><b>{n}</b></div>)}</div>
      <div className="card card-pad"><div className="font-bold mb-4">{t('adm.alertsByRule')}</div>{byRule.map(([r, n]) => <div key={r} className="flex justify-between text-sm py-1"><span>{RULES[r]?.name ?? r}</span><b>{n}</b></div>)}</div>
    </div>
  )
}
