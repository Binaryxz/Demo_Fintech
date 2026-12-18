import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Landmark, Scale, FileCheck2, ShieldCheck, Download, Send, FilePlus2, BadgeCheck } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtDate, fmtMoney } from '../../lib/i18n'
import { PageHeader, Status, Tabs, Stat, toast, Modal } from '../../components/ui'
import { JURISDICTIONS, REPORT_META, jurisdictionOf, type Jur, type ReportType } from '../../lib/jurisdictions'
import { audit, mutate, uid } from '../../lib/store'
import { convert } from '../../lib/rates'
import { isCrypto } from '../../lib/assets'
import type { RegReport } from '../../lib/types'

const refFor = (type: ReportType) => {
  const n = Math.floor(100000 + Math.random() * 899999)
  if (type.startsWith('COAF')) return `SISCOAF-${new Date().getFullYear()}-${n}`
  if (type.startsWith('RFB')) return `DECRIPTO-${n}`
  if (type === 'BCB_MED') return `MED-DICT-${n}`
  if (type.startsWith('FINCEN')) return `BSA-${new Date().getFullYear()}${n}`
  if (type === 'OFAC_BLOCKED') return `OFAC-${n}`
  if (type === 'FATCA_8966') return `IRS-8966-${n}`
  if (type === 'UK_SAR' || type === 'UK_DAML') return `UKFIU-${type === 'UK_DAML' ? 'DAML' : 'SAR'}-${n}`
  if (type === 'UK_OFSI') return `OFSI-${n}`
  if (type === 'UK_CARF') return `HMRC-CARF-${n}`
  if (type === 'DE_TRANSPARENZ') return `TR-UM-${n}`
  if (type === 'DE_BAFIN_KRYPTO') return `BAFIN-MVP-${n}`
  if (type === 'DE_VERDACHT') return `FIU-DE-goAML-${n}`
  return `goAML-${n}`
}

export default function Regulatory() {
  const { t } = useT()
  const { db } = useStaff()
  const [tab, setTab] = useState<'BR' | 'EU' | 'DE' | 'GB' | 'US' | 'reports'>('BR')
  const drafts = db.reports.filter((r) => r.status === 'draft').length
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.regulatory')} sub={t('adm.regulatorySub')} right={<Tabs value={tab} onChange={setTab} items={[{ v: 'BR', label: '🇧🇷 Brasil' }, { v: 'EU', label: '🇪🇺 Europa' }, { v: 'DE', label: '🇩🇪 Deutschland' }, { v: 'GB', label: '🇬🇧 UK' }, { v: 'US', label: '🇺🇸 USA' }, { v: 'reports', label: `${t('adm.reports')} (${drafts})` }]} />} />
      {tab === 'reports' ? <Reports /> : <JurPanel code={tab} />}
    </div>
  )
}

function JurPanel({ code }: { code: Exclude<Jur, 'INTL'> }) {
  const { t } = useT()
  const { db, me } = useStaff()
  const p = JURISDICTIONS[code]
  const users = db.users.filter((u) => (u.role === 'customer' || u.role === 'merchant') && jurisdictionOf(u.country) === code)
  const ids = new Set(users.map((u) => u.id))
  const alerts = db.alerts.filter((a) => ids.has(a.userId) && ['open', 'investigating', 'escalated'].includes(a.status))
  const reps = db.reports.filter((r) => r.jurisdiction === code)
  const vol = db.txs.filter((x) => ids.has(x.userId) && x.status === 'completed' && x.ts > Date.now() - 30 * 86400000).reduce((s, x) => s + x.usd, 0)
  const iof = -(db.balances['L:tax:IOF'] ? Object.entries(db.balances['L:tax:IOF']).reduce((s, [a, v]) => s + convert(v ?? 0, a as any, 'BRL'), 0) : 0)

  const generate = (kind: 'in1888' | 'dac8' | 'fatca' | 'carf' | 'bafin') => {
    let n = 0
    mutate((d) => {
      const since = Date.now() - 30 * 86400000
      for (const u of users) {
        const txs = d.txs.filter((x) => x.userId === u.id && x.ts > since && x.status === 'completed' && (isCrypto(x.asset) || (x.toAsset && isCrypto(x.toAsset))))
        const brl = txs.reduce((s, x) => s + convert(x.usd, 'USD', 'BRL'), 0)
        const push = (type: ReportType, narrative: string, usd: number) => { n++; d.reports.unshift({ id: uid('rpt'), ts: Date.now(), type, jurisdiction: code, userId: u.id, amountUSD: usd, status: 'draft', narrative }) }
        if (kind === 'in1888' && brl > 0) push('RFB_IN1888', `Declaração mensal IN 1.888 — ${u.name} (CPF ${u.docNumber ?? 'n/d'}): ${txs.length} operações, R$ ${brl.toFixed(2)}${brl > d.rules.in1888BRL ? ' (acima do limite de reporte individual)' : ''}.`, brl / convert(1, 'USD', 'BRL'))
        if (kind === 'dac8' && txs.length) push('DAC8', `DAC8/CARF annual — ${u.name}: ${txs.length} crypto-asset transactions, gross EUR ${convert(txs.reduce((s, x) => s + x.usd, 0), 'USD', 'EUR').toFixed(2)}.`, txs.reduce((s, x) => s + x.usd, 0))
        if (kind === 'carf' && txs.length) push('UK_CARF', `HMRC CARF return - ${u.name}: ${txs.length} cryptoasset transactions, gross GBP ${convert(txs.reduce((s, x) => s + x.usd, 0), 'USD', 'GBP').toFixed(2)}.`, txs.reduce((s, x) => s + x.usd, 0))
        if (kind === 'bafin' && txs.length) push('DE_BAFIN_KRYPTO', `BaFin Meldung Kryptoverwahrung - ${u.name}: ${txs.length} Transaktionen, Volumen EUR ${convert(txs.reduce((s, x) => s + x.usd, 0), 'USD', 'EUR').toFixed(2)} (MiCA/KMAG).`, txs.reduce((s, x) => s + x.usd, 0))
        if (kind === 'fatca') push('FATCA_8966', `FATCA 8966 — US person ${u.name}; account balance reported.`, 0)
      }
      audit(d, me.email, 'REG_BATCH_GENERATED', code, `${kind}: ${n}`)
    })
    toast('ok', t('adm.generated', { n }))
  }
  return (
    <div className="space-y-6">
      <div className="grid sm:grid-cols-4 gap-4">
        <Stat label={t('adm.customers')} value={users.length} />
        <Stat label={t('adm.vol30')} value={fmtMoney(vol, 'USD', { compact: true })} />
        <Stat label={t('adm.openAlerts')} value={alerts.length} tone="rose" />
        <Stat label={t('adm.reports')} value={`${reps.filter((r) => r.status === 'draft').length} / ${reps.length}`} sub={t('adm.draftTotal')} tone="amber" />
      </div>
      <div className="grid xl:grid-cols-3 gap-6">
        <div className="card card-pad">
          <div className="text-4xl">{p.flag}</div>
          <div className="text-xl font-extrabold mt-2">{p.name}</div>
          <div className="font-bold mt-5 mb-2 flex items-center gap-2 text-sm"><Landmark size={16} className="text-brand-300" />{t('adm.regulators')}</div>
          {p.regulators.map((r) => <div key={r} className="text-sm text-ink-200 py-0.5">• {r}</div>)}
          <div className="font-bold mt-5 mb-2 flex items-center gap-2 text-sm"><BadgeCheck size={16} className="text-mint-400" />{t('adm.licenses')}</div>
          {p.licenses.map((r) => <div key={r} className="text-xs text-ink-300 py-1 border-b border-white/5">{r}</div>)}
          <div className="mt-4 text-xs"><span className="chip bg-brand-500/15 text-brand-200">{t('adm.privacy')}: {p.privacy}</span></div>
        </div>
        <div className="card card-pad">
          <div className="font-bold mb-3 flex items-center gap-2"><Scale size={16} className="text-brand-300" />{t('adm.framework')}</div>
          {p.laws.map((l) => <div key={l.ref} className="py-2 border-b border-white/5"><div className="text-sm font-semibold">{l.ref}</div><div className="text-[11px] text-ink-400">{l.desc}</div></div>)}
        </div>
        <div className="space-y-6">
          <div className="card card-pad">
            <div className="font-bold mb-3">{t('adm.thresholds')}</div>
            {p.thresholds.map((x) => <div key={x.k} className="flex justify-between gap-3 py-1.5 text-sm border-b border-white/5"><span className="text-ink-300">{x.k}</span><b className="text-right">{x.v}</b></div>)}
            {code === 'BR' && <div className="flex justify-between py-1.5 text-sm"><span className="text-ink-300">{t('adm.iofCollected')}</span><b>{fmtMoney(iof, 'BRL')}</b></div>}
          </div>
          <div className="card card-pad">
            <div className="font-bold mb-3 flex items-center gap-2"><ShieldCheck size={16} className="text-mint-400" />{t('adm.controlsStatus')}</div>
            {p.controls.map((c) => <div key={c.id} className="flex justify-between gap-2 py-1.5 text-xs"><span>{c.name}</span><span className={`chip ${c.status === 'active' ? 'bg-mint-500/12 text-mint-400' : c.status === 'partial' ? 'bg-amber-500/12 text-amber-300' : 'bg-ink-600 text-ink-200'}`}>{c.status}</span></div>)}
          </div>
        </div>
      </div>
      <div className="grid xl:grid-cols-2 gap-6">
        <div className="card card-pad">
          <div className="font-bold mb-3 flex items-center gap-2"><FileCheck2 size={16} className="text-brand-300" />{t('adm.kycReq')}</div>
          <div className="grid sm:grid-cols-2 gap-2">{p.kyc.map((k) => <div key={k} className="rounded-xl bg-ink-900 px-3 py-2 text-xs">✓ {k}</div>)}</div>
        </div>
        <div className="card card-pad">
          <div className="font-bold mb-3 flex items-center gap-2"><FilePlus2 size={16} className="text-brand-300" />{t('adm.batchReports')}</div>
          <div className="space-y-2">
            {code === 'BR' && <button onClick={() => generate('in1888')} className="btn-ghost w-full justify-start">IN RFB 1.888 — {t('adm.monthlyFile')}</button>}
            {code === 'EU' && <button onClick={() => generate('dac8')} className="btn-ghost w-full justify-start">DAC8 / CARF — {t('adm.annualFile')}</button>}
            {code === 'DE' && <><button onClick={() => generate('dac8')} className="btn-ghost w-full justify-start">DAC8 → BZSt — {t('adm.annualFile')}</button><button onClick={() => generate('bafin')} className="btn-ghost w-full justify-start">BaFin · Kryptoverwahrung (KWG/KMAG) — {t('adm.quarterlyFile')}</button></>}
            {code === 'GB' && <button onClick={() => generate('carf')} className="btn-ghost w-full justify-start">HMRC CARF — {t('adm.annualFile')}</button>}
            {code === 'US' && <button onClick={() => generate('fatca')} className="btn-ghost w-full justify-start">FATCA Form 8966 — {t('adm.annualFile')}</button>}
            <div className="text-[11px] text-ink-400">{t('adm.batchInfo')}</div>
          </div>
          <div className="font-bold mt-5 mb-2 text-sm">{t('adm.recentReports')}</div>
          {reps.slice(0, 5).map((r) => <div key={r.id} className="flex justify-between text-xs py-1.5 border-b border-white/5"><span>{REPORT_META[r.type].name}</span><Status s={r.status} /></div>)}
          {reps.length === 0 && <div className="text-xs text-ink-400">{t('common.empty')}</div>}
        </div>
      </div>
      <div className="card card-pad overflow-x-auto">
        <div className="font-bold mb-3">{t('adm.openAlerts')} — {p.name}</div>
        <table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>{t('adm.customer')}</th><th>Detail</th><th>{t('adm.severity')}</th><th>Status</th></tr></thead>
          <tbody>{alerts.slice(0, 10).map((a) => <tr key={a.id}><td className="text-xs">{fmtDate(a.ts)}</td><td><Link className="text-brand-300" to={`/admin/users/${a.userId}`}>{db.users.find((u) => u.id === a.userId)?.name}</Link></td><td className="text-xs text-ink-300 max-w-[380px] truncate">{a.detail}</td><td><Status s={a.severity} /></td><td><Status s={a.status} /></td></tr>)}</tbody></table>
      </div>
    </div>
  )
}

function Reports() {
  const { t } = useT()
  const { db, me } = useStaff()
  const [jur, setJur] = useState('')
  const [status, setStatus] = useState('')
  const [sel, setSel] = useState<RegReport | null>(null)
  const list = useMemo(() => db.reports.filter((r) => (!jur || r.jurisdiction === jur) && (!status || r.status === status)), [db.reports, jur, status])
  const file = (r: RegReport) => {
    const ref = refFor(r.type)
    mutate((d) => { d.reports = d.reports.map((x) => (x.id === r.id ? { ...x, status: 'filed', ref, filedBy: me.email, filedAt: Date.now() } : x)); audit(d, me.email, 'REG_REPORT_FILED', r.id, `${r.type} ${ref}`) })
    toast('ok', t('adm.filed'), ref)
    setSel(null)
  }
  const exportXml = (r: RegReport) => {
    const u = db.users.find((x) => x.id === r.userId)
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<report type="${r.type}" agency="${REPORT_META[r.type].agency}" jurisdiction="${r.jurisdiction}" id="${r.id}">\n  <reportingEntity>Veltra Financial Technologies (SIMULATED)</reportingEntity>\n  <subject id="${u?.id ?? ''}" name="${u?.name ?? ''}" country="${u?.country ?? ''}" taxId="${u?.docNumber ?? ''}"/>\n  <transaction id="${r.txId ?? ''}" amountUSD="${r.amountUSD.toFixed(2)}"/>\n  <narrative><![CDATA[${r.narrative}]]></narrative>\n  <status>${r.status}</status>${r.ref ? `\n  <reference>${r.ref}</reference>` : ''}\n</report>\n`
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' })); a.download = `${r.type}-${r.id}.xml`; a.click()
  }
  return (
    <div className="card card-pad">
      <div className="flex flex-wrap gap-3 mb-4">
        <select className="input !w-auto" value={jur} onChange={(e) => setJur(e.target.value)}><option value="">{t('adm.jurisdiction')}</option>{['BR', 'EU', 'DE', 'GB', 'US', 'INTL'].map((j) => <option key={j}>{j}</option>)}</select>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Status</option>{['draft', 'filed', 'acknowledged'].map((s) => <option key={s} value={s}>{t('st.' + s)}</option>)}</select>
      </div>
      <div className="overflow-x-auto">
        <table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>{t('adm.jurisdiction')}</th><th>{t('adm.reportType')}</th><th>{t('adm.agency')}</th><th>{t('adm.customer')}</th><th className="text-right">USD</th><th>Ref</th><th>Status</th><th /></tr></thead>
          <tbody>{list.map((r) => (
            <tr key={r.id} className="cursor-pointer" onClick={() => setSel(r)}>
              <td className="text-xs">{fmtDate(r.ts)}</td><td>{r.jurisdiction}</td><td className="text-xs font-semibold">{REPORT_META[r.type].name}</td><td className="text-xs text-ink-300">{REPORT_META[r.type].agency}</td>
              <td className="text-xs">{db.users.find((u) => u.id === r.userId)?.name ?? '—'}</td><td className="text-right text-xs">{fmtMoney(r.amountUSD, 'USD')}</td><td className="font-mono text-[11px]">{r.ref ?? '—'}</td><td><Status s={r.status} /></td>
              <td onClick={(e) => e.stopPropagation()}><button onClick={() => exportXml(r)} className="text-ink-400 hover:text-white cursor-pointer"><Download size={14} /></button></td>
            </tr>))}</tbody>
        </table>
        {list.length === 0 && <div className="text-sm text-ink-400 text-center py-8">{t('common.empty')}</div>}
      </div>
      {sel && (
        <Modal open onClose={() => setSel(null)} title={REPORT_META[sel.type].name} wide>
          <div className="text-xs text-ink-300 mb-3">{REPORT_META[sel.type].agency} · {t('adm.deadline')}: {REPORT_META[sel.type].deadline} · {sel.id}</div>
          <div className="rounded-2xl bg-ink-900 p-4 text-sm leading-relaxed whitespace-pre-wrap">{sel.narrative}</div>
          {sel.ref && <div className="text-xs mt-3">Ref: <b className="font-mono">{sel.ref}</b> · {sel.filedBy} · {sel.filedAt && fmtDate(sel.filedAt)}</div>}
          <div className="flex gap-2 mt-5">
            <button onClick={() => exportXml(sel)} className="btn-ghost flex-1"><Download size={16} />XML</button>
            {sel.status === 'draft' && <button onClick={() => file(sel)} className="btn-primary flex-[2]"><Send size={16} />{t('adm.fileReport')}</button>}
          </div>
        </Modal>
      )}
    </div>
  )
}
