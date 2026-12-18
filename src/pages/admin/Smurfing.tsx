import { useMemo, useState, type ReactElement } from 'react'
import { Link } from 'react-router-dom'
import { Network, FolderOpen, FileWarning, SlidersHorizontal, ArrowDownToLine, ArrowUpFromLine, Users2 } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtDate, fmtMoney } from '../../lib/i18n'
import { PageHeader, Stat, Status, Tabs, toast, Field } from '../../components/ui'
import { detectSmurfing, paramsFrom, clusterAlerts, openSmurfCase, draftSmurfSar, type SmurfCluster, type SmurfKind } from '../../lib/smurfing'
import { mutate } from '../../lib/store'

const KIND_ICON: Record<SmurfKind, ReactElement> = { fan_in: <ArrowDownToLine size={16} />, fan_out: <ArrowUpFromLine size={16} />, convergence: <Users2 size={16} /> }
const KIND_COLOR: Record<SmurfKind, string> = { fan_in: '#6fbafc', fan_out: '#f0a35e', convergence: '#d06978' }

export default function Smurfing() {
  const { t } = useT()
  const { db, me } = useStaff()
  const [p, setP] = useState(paramsFrom(db))
  const [kind, setKind] = useState<'all' | SmurfKind>('all')
  const [days, setDays] = useState(30)
  const clusters = useMemo(() => detectSmurfing(db, p, days), [db, p, days])
  const list = clusters.filter((c) => kind === 'all' || c.kind === kind)
  const [selId, setSelId] = useState<string | null>(null)
  const sel = list.find((c) => c.id === selId) ?? list[0]
  const exposed = clusters.reduce((s, c) => s + c.totalUSD, 0)
  const subjects = new Set(clusters.flatMap((c) => (c.kind === 'convergence' ? c.parties.map((x) => x.userId) : [c.userId]))).size
  const num = (k: keyof typeof p, label: string, unit: string) => (
    <Field label={`${label} (${unit})`}><input className="input !h-10" inputMode="numeric" value={p[k]} onChange={(e) => setP({ ...p, [k]: +e.target.value.replace(/\D/g, '') || 0 })} /></Field>
  )
  return (
    <div className="fade-up">
      <PageHeader title={<span className="flex items-center gap-3"><Network className="text-brand-300" />{t('smf.title')}</span>} sub={t('smf.sub')}
        right={<Tabs value={kind} onChange={setKind} items={[{ v: 'all', label: t('smf.all') }, { v: 'fan_in', label: t('smf.fan_in') }, { v: 'fan_out', label: t('smf.fan_out') }, { v: 'convergence', label: t('smf.convergence') }]} />} />
      <div className="grid sm:grid-cols-4 gap-4 mb-6">
        <Stat label={t('smf.clusters')} value={clusters.length} tone="rose" />
        <Stat label={t('smf.subjects')} value={subjects} tone="amber" />
        <Stat label={t('smf.exposure')} value={fmtMoney(exposed, 'USD', { compact: true })} />
        <Stat label={t('smf.highRisk')} value={clusters.filter((c) => c.score >= 70).length} sub="score ≥ 70" tone="rose" />
      </div>
      <div className="grid xl:grid-cols-[1fr_1.35fr] gap-6">
        <div className="space-y-6">
          <div className="card card-pad">
            <div className="font-bold mb-3 flex items-center gap-2"><SlidersHorizontal size={16} className="text-brand-300" />{t('smf.params')}</div>
            <div className="grid grid-cols-2 gap-3">
              {num('windowH', t('smf.window'), 'h')}
              {num('minParties', t('smf.minParties'), '#')}
              {num('maxUSD', t('smf.maxTicket'), 'USD')}
              {num('aggUSD', t('smf.aggregate'), 'USD')}
            </div>
            <div className="flex items-center gap-2 mt-3 text-xs text-ink-300">{t('smf.lookback')}
              {[7, 30, 90].map((n) => <button key={n} onClick={() => setDays(n)} className={`chip cursor-pointer ${days === n ? 'bg-brand-500 text-white' : 'bg-ink-700 text-ink-200'}`}>{n}d</button>)}
              <button onClick={() => setP(paramsFrom(db))} className="ml-auto text-brand-300 cursor-pointer">{t('smf.resetParams')}</button>
            </div>
          </div>
          <div className="card card-pad">
            <div className="font-bold mb-3">{t('smf.detected')} ({list.length})</div>
            <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
              {list.map((c) => {
                const open = clusterAlerts(db, c).length
                return (
                  <button key={c.id} onClick={() => setSelId(c.id)} className={`w-full text-left rounded-2xl border p-3 cursor-pointer transition ${sel?.id === c.id ? 'border-brand-500 bg-brand-500/10' : 'border-white/10 hover:border-white/25'}`}>
                    <div className="flex items-center gap-2">
                      <span className="grid place-items-center size-8 rounded-xl" style={{ background: KIND_COLOR[c.kind] + '26', color: KIND_COLOR[c.kind] }}>{KIND_ICON[c.kind]}</span>
                      <div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">{c.hub}</div><div className="text-[11px] text-ink-400">{t('smf.' + c.kind)} · {c.parties.length} {t('smf.parties')} · {c.count} tx</div></div>
                      <ScoreBadge s={c.score} />
                    </div>
                    <div className="flex justify-between text-[11px] text-ink-300 mt-2"><span>{fmtMoney(c.totalUSD, 'USD')}</span><span>{open ? <span className="text-amber-300">{t('smf.caseOpen')}</span> : t('smf.noCase')}</span></div>
                  </button>
                )
              })}
              {list.length === 0 && <div className="text-sm text-ink-400 text-center py-8">{t('smf.none')}</div>}
            </div>
          </div>
        </div>
        {sel ? <ClusterDetail c={sel} actor={me.email} /> : <div className="card card-pad text-ink-400 text-sm">{t('smf.none')}</div>}
      </div>
    </div>
  )
}

function ScoreBadge({ s }: { s: number }) {
  const c = s >= 80 ? 'bg-rose-500/20 text-rose-200' : s >= 60 ? 'bg-orange-500/20 text-orange-200' : 'bg-amber-500/15 text-amber-200'
  return <span className={`chip ${c} font-bold`}>{s}</span>
}

function ClusterDetail({ c, actor }: { c: SmurfCluster; actor: string }) {
  const { t } = useT()
  const { db } = useStaff()
  const alerts = clusterAlerts(db, c)
  const txs = c.txIds.map((id) => db.txs.find((x) => x.id === id)!).filter(Boolean).sort((a, b) => a.ts - b.ts)
  const open = () => { const n = mutate((d) => openSmurfCase(d, c, actor)); toast('ok', t('smf.caseOpened', { n })) }
  const sar = () => { const n = mutate((d) => draftSmurfSar(d, c, actor)); toast('ok', t('smf.sarDrafted', { n })) }
  return (
    <div className="space-y-6">
      <div className="card card-pad">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs text-ink-400">{t('smf.' + c.kind)} · {fmtDate(c.from)} → {fmtDate(c.to)}</div>
            <div className="text-xl font-extrabold mt-1">{c.userId ? <Link to={`/admin/users/${c.userId}`} className="hover:text-brand-300">{c.hub}</Link> : c.hub}</div>
          </div>
          <div className="text-right"><div className="text-[11px] text-ink-400">{t('smf.score')}</div><div className={`text-3xl font-extrabold ${c.score >= 80 ? 'text-rose-300' : c.score >= 60 ? 'text-orange-300' : 'text-amber-300'}`}>{c.score}</div></div>
        </div>
        <Graph c={c} />
        <div className="grid sm:grid-cols-4 gap-3 text-sm mt-2">
          <Kv k={t('smf.total')} v={fmtMoney(c.totalUSD, 'USD')} />
          <Kv k={t('smf.avgTicket')} v={fmtMoney(c.avgTicket, 'USD')} />
          <Kv k={t('smf.maxTicketShort')} v={fmtMoney(c.maxTicket, 'USD')} />
          <Kv k="CV" v={c.cv.toFixed(2)} />
        </div>
        <div className="font-bold mt-5 mb-2 text-sm">{t('smf.indicators')}</div>
        <ul className="space-y-1">{c.reasons.map((r) => <li key={r} className="text-xs text-ink-200 flex gap-2"><span className="text-rose-300">▲</span>{r}</li>)}</ul>
        <div className="flex flex-wrap gap-2 mt-5">
          <button onClick={open} disabled={alerts.length > 0} className="btn-primary"><FolderOpen size={16} />{alerts.length ? t('smf.caseOpen') : t('smf.openCase')}</button>
          <button onClick={sar} className="btn-ghost"><FileWarning size={16} />{t('smf.draftSar')}</button>
          {alerts.length > 0 && <Link to="/admin/compliance" className="btn-ghost">{t('adm.compliance')} ({alerts.length})</Link>}
        </div>
      </div>
      <div className="card card-pad overflow-x-auto">
        <div className="font-bold mb-3">{t('smf.parties')} ({c.parties.length})</div>
        <table className="tbl"><thead><tr><th>{t('smf.party')}</th><th className="text-right">Tx</th><th className="text-right">USD</th></tr></thead>
          <tbody>{c.parties.map((x) => <tr key={x.key}><td className="text-sm">{x.userId ? <Link className="text-brand-300" to={`/admin/users/${x.userId}`}>{x.name}</Link> : x.name}<div className="text-[10px] text-ink-500 font-mono">{x.key}</div></td><td className="text-right">{x.count}</td><td className="text-right font-semibold">{fmtMoney(x.usd, 'USD')}</td></tr>)}</tbody></table>
      </div>
      <div className="card card-pad overflow-x-auto">
        <div className="font-bold mb-3">{t('smf.timeline')}</div>
        <table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>{t('adm.customer')}</th><th>{t('tx.type')}</th><th>{t('smf.party')}</th><th className="text-right">{t('common.amount')}</th><th>Status</th></tr></thead>
          <tbody>{txs.map((x) => <tr key={x.id}><td className="text-xs">{fmtDate(x.ts)}</td><td className="text-xs">{db.users.find((u) => u.id === x.userId)?.name}</td><td className="text-xs">{t('tx.' + x.type)}</td><td className="text-xs text-ink-300">{x.counterparty?.name ?? x.address}</td><td className="text-right text-xs font-semibold">{fmtMoney(x.amount, x.asset)}</td><td><Status s={x.status} /></td></tr>)}</tbody></table>
      </div>
    </div>
  )
}

const Kv = ({ k, v }: { k: string; v: string }) => <div className="rounded-xl bg-ink-900 px-3 py-2"><div className="text-[10px] text-ink-400">{k}</div><div className="font-semibold">{v}</div></div>

/** radial network: hub in the centre, counterparties around, edge width ~ volume */
function Graph({ c }: { c: SmurfCluster }) {
  const W = 520, H = 300, cx = W / 2, cy = H / 2
  const n = c.parties.length
  const max = Math.max(...c.parties.map((x) => x.usd))
  const col = KIND_COLOR[c.kind]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto my-4">
      <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill={col} /></marker></defs>
      {c.parties.map((x, i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2
        const px = cx + Math.cos(a) * 120 * 1.65, py = cy + Math.sin(a) * 120
        const inbound = c.kind !== 'fan_out'
        const [x1, y1, x2, y2] = inbound ? [px, py, cx + (px - cx) * 0.18, cy + (py - cy) * 0.18] : [cx + (px - cx) * 0.18, cy + (py - cy) * 0.18, px - (px - cx) * 0.08, py - (py - cy) * 0.08]
        return (
          <g key={x.key}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeOpacity={0.55} strokeWidth={1 + (x.usd / max) * 3.5} markerEnd="url(#arr)" />
            <circle cx={px} cy={py} r={9} fill="#16181e" stroke={x.userId ? '#6fbafc' : '#8a90a2'} strokeWidth={1.5} />
            <text x={px} y={py + 22} textAnchor="middle" fontSize="9" fill="#aab0c0">{x.name.length > 16 ? x.name.slice(0, 15) + '…' : x.name}</text>
          </g>
        )
      })}
      <circle cx={cx} cy={cy} r={24} fill={col + '33'} stroke={col} strokeWidth={2} />
      <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">{c.hub.split(' ')[0].slice(0, 10)}</text>
    </svg>
  )
}
