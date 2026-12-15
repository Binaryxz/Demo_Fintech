import { useMemo, useState } from 'react'
import { Search, Download } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtDate } from '../../lib/i18n'
import { PageHeader } from '../../components/ui'

export default function AuditLog() {
  const { t } = useT()
  const { db } = useStaff()
  const [q, setQ] = useState('')
  const [action, setAction] = useState('')
  const actions = useMemo(() => [...new Set(db.audit.map((a) => a.action))].sort(), [db.audit])
  const list = useMemo(() => db.audit.filter((a) => (!action || a.action === action) && (!q || (a.actor + a.action + a.target + a.detail + a.ip).toLowerCase().includes(q.toLowerCase()))).slice(0, 500), [db.audit, q, action])
  const exportCsv = () => {
    const rows = [['ts', 'actor', 'action', 'target', 'ip', 'detail', 'hash'], ...list.map((a) => [new Date(a.ts).toISOString(), a.actor, a.action, a.target, a.ip, `"${a.detail.replace(/"/g, "'")}"`, a.hash])]
    const el = document.createElement('a'); el.href = URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' })); el.download = 'audit-log.csv'; el.click()
  }
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.audit')} sub={t('adm.auditSub')} right={<button onClick={exportCsv} className="btn-ghost"><Download size={16} />CSV</button>} />
      <div className="card card-pad">
        <div className="grid sm:grid-cols-3 gap-3 mb-4">
          <div className="relative sm:col-span-2"><Search size={16} className="absolute left-4 top-4 text-ink-400" /><input className="input pl-10" placeholder={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input" value={action} onChange={(e) => setAction(e.target.value)}><option value="">{t('adm.allActions')}</option>{actions.map((a) => <option key={a}>{a}</option>)}</select>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>{t('adm.actor')}</th><th>{t('adm.action')}</th><th>{t('adm.target')}</th><th>IP</th><th>Detail</th><th>Hash</th></tr></thead>
            <tbody>{list.map((a) => (
              <tr key={a.id}><td className="text-xs text-ink-300">{fmtDate(a.ts)}</td><td className="text-xs">{a.actor}</td><td><span className="chip bg-ink-700 text-ink-100 font-mono">{a.action}</span></td><td className="font-mono text-[11px]">{a.target}</td><td className="font-mono text-[11px] text-ink-400">{a.ip}</td><td className="text-xs text-ink-300 max-w-[320px] truncate">{a.detail}</td><td className="font-mono text-[10px] text-ink-500">{a.hash}</td></tr>))}</tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
