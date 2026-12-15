import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, Download } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtMoney, fmtDate } from '../../lib/i18n'
import { PageHeader, Status } from '../../components/ui'
import { userAssets } from '../../lib/store'
import { convert, useRates } from '../../lib/rates'
import { countryName } from '../../lib/assets'

export default function Users() {
  const { t } = useT()
  const { db } = useStaff()
  useRates()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [kyc, setKyc] = useState('')
  const [risk, setRisk] = useState('')
  const [status, setStatus] = useState('')
  const rows = useMemo(() => db.users.filter((u) => (!q || (u.name + u.email + u.tag + u.id + (u.docNumber ?? '')).toLowerCase().includes(q.toLowerCase())) && (!role || u.role === role) && (!kyc || u.kycStatus === kyc) && (!risk || u.riskLevel === risk) && (!status || u.status === status)).map((u) => ({ u, bal: userAssets(db, u.id).reduce((s, a) => s + convert(a.amount, a.asset, 'USD'), 0), alerts: db.alerts.filter((a) => a.userId === u.id && a.status === 'open').length })), [db, q, role, kyc, risk, status])
  const exportCsv = () => {
    const out = [['id', 'name', 'email', 'country', 'role', 'status', 'kyc', 'level', 'risk', 'tier', 'balance_usd', 'created'], ...rows.map(({ u, bal }) => [u.id, u.name, u.email, u.country, u.role, u.status, u.kycStatus, u.kycLevel, u.riskLevel, u.tier, bal.toFixed(2), new Date(u.createdAt).toISOString()])]
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out.map((r) => r.join(',')).join('\n')], { type: 'text/csv' })); a.download = 'users.csv'; a.click()
  }
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.users')} sub={t('adm.usersSub', { n: rows.length })} right={<button onClick={exportCsv} className="btn-ghost"><Download size={16} />CSV</button>} />
      <div className="card card-pad">
        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3 mb-4">
          <div className="relative lg:col-span-2"><Search size={16} className="absolute left-4 top-4 text-ink-400" /><input className="input pl-10" placeholder={t('adm.searchUsers')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input" value={role} onChange={(e) => setRole(e.target.value)}><option value="">{t('adm.role')}</option>{['customer', 'merchant', 'admin', 'compliance', 'support'].map((r) => <option key={r} value={r}>{t('role.' + r)}</option>)}</select>
          <select className="input" value={kyc} onChange={(e) => setKyc(e.target.value)}><option value="">KYC</option>{['approved', 'review', 'pending', 'rejected', 'none'].map((r) => <option key={r} value={r}>{t('st.' + r)}</option>)}</select>
          <select className="input" value={risk} onChange={(e) => setRisk(e.target.value)}><option value="">Risk</option>{['low', 'medium', 'high', 'critical'].map((r) => <option key={r} value={r}>{t('st.' + r)}</option>)}</select>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Status</option>{['active', 'pending', 'frozen', 'closed'].map((r) => <option key={r} value={r}>{t('st.' + r)}</option>)}</select>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl"><thead><tr><th>{t('adm.customer')}</th><th>{t('kyc.country')}</th><th>{t('adm.role')}</th><th>Status</th><th>KYC</th><th>Risk</th><th>{t('set.plans')}</th><th className="text-right">{t('acct.balance')} (USD)</th><th>{t('adm.alerts')}</th><th>{t('adm.since')}</th></tr></thead>
            <tbody>{rows.map(({ u, bal, alerts }) => (
              <tr key={u.id}>
                <td><Link to={`/admin/users/${u.id}`} className="flex items-center gap-2.5"><div className="grid place-items-center size-8 rounded-full bg-ink-600 text-xs font-bold">{u.name[0]}</div><div><div className="font-semibold text-white">{u.name}</div><div className="text-[11px] text-ink-400">{u.email}</div></div></Link></td>
                <td className="text-xs">{countryName(u.country)}</td>
                <td className="text-xs">{t('role.' + u.role)}</td>
                <td><Status s={u.status} /></td>
                <td><span className="flex items-center gap-1"><Status s={u.kycStatus} /><span className="text-[10px] text-ink-400">L{u.kycLevel}</span></span></td>
                <td><Status s={u.riskLevel} /></td>
                <td className="text-xs capitalize">{u.tier}</td>
                <td className="text-right font-semibold">{fmtMoney(bal, 'USD')}</td>
                <td>{alerts > 0 ? <span className="chip bg-rose-500/15 text-rose-300">{alerts}</span> : <span className="text-ink-500">—</span>}</td>
                <td className="text-xs text-ink-400">{fmtDate(u.createdAt, false)}</td>
              </tr>))}</tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
