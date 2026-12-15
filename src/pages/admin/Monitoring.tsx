import { useMemo, useState } from 'react'
import { Search, Download, Undo2 } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtDate, fmtMoney } from '../../lib/i18n'
import { PageHeader, Status, toast } from '../../components/ui'
import { TxDetail } from '../../components/Tx'
import { reverseTx } from '../../lib/engine'
import type { Tx } from '../../lib/types'

export default function Monitoring() {
  const { t } = useT()
  const { db, me, can } = useStaff()
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [minUsd, setMinUsd] = useState('')
  const [flagged, setFlagged] = useState(false)
  const [sel, setSel] = useState<Tx | null>(null)
  const [page, setPage] = useState(0)
  const list = useMemo(() => db.txs.filter((x) => (!type || x.type === type) && (!status || x.status === status) && (!minUsd || x.usd >= +minUsd) && (!flagged || x.risk.rules.length > 0) && (!q || (x.id + x.description + (x.counterparty?.name ?? '') + (x.address ?? '') + (x.txHash ?? '') + (db.users.find((u) => u.id === x.userId)?.name ?? '')).toLowerCase().includes(q.toLowerCase()))), [db, q, type, status, minUsd, flagged])
  const pageList = list.slice(page * 50, page * 50 + 50)
  const vol = list.filter((x) => x.status === 'completed').reduce((s, x) => s + x.usd, 0)
  const exportCsv = () => {
    const rows = [['id', 'ts', 'user', 'type', 'status', 'amount', 'asset', 'usd', 'fee', 'rail', 'network', 'counterparty', 'cp_country', 'risk', 'rules'], ...list.map((x) => [x.id, new Date(x.ts).toISOString(), x.userId, x.type, x.status, x.amount, x.asset, x.usd.toFixed(2), x.fee, x.rail ?? '', x.network ?? '', `"${x.counterparty?.name ?? ''}"`, x.counterparty?.country ?? '', x.risk.score, x.risk.rules.join('|')])]
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' })); a.download = 'transactions.csv'; a.click()
  }
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.monitoring')} sub={t('adm.monitoringSub', { n: list.length, v: fmtMoney(vol, 'USD', { compact: true }) })} right={<button onClick={exportCsv} className="btn-ghost"><Download size={16} />CSV</button>} />
      <div className="card card-pad">
        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3 mb-4">
          <div className="relative lg:col-span-2"><Search size={16} className="absolute left-4 top-4 text-ink-400" /><input className="input pl-10" placeholder={t('adm.searchTx')} value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} /></div>
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}><option value="">{t('common.allTypes')}</option>{['deposit', 'transfer_out', 'transfer_in', 'fx', 'crypto_buy', 'crypto_sell', 'crypto_send', 'crypto_receive', 'onramp', 'offramp', 'card', 'pos', 'adjustment'].map((x) => <option key={x} value={x}>{t('tx.' + x)}</option>)}</select>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Status</option>{['completed', 'pending_review', 'blocked', 'rejected', 'reversed'].map((x) => <option key={x} value={x}>{t('st.' + x)}</option>)}</select>
          <input className="input" placeholder="Min USD" value={minUsd} onChange={(e) => setMinUsd(e.target.value.replace(/\D/g, ''))} />
          <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" className="accent-brand-500" checked={flagged} onChange={(e) => setFlagged(e.target.checked)} />{t('adm.flaggedOnly')}</label>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>ID</th><th>{t('adm.customer')}</th><th>Type</th><th className="text-right">{t('common.amount')}</th><th className="text-right">USD</th><th>{t('tx.rail')}</th><th>{t('tx.counterparty')}</th><th>Risk</th><th>Status</th><th /></tr></thead>
            <tbody>{pageList.map((x) => (
              <tr key={x.id} className="cursor-pointer" onClick={() => setSel(x)}>
                <td className="text-xs text-ink-300">{fmtDate(x.ts)}</td><td className="font-mono text-[11px]">{x.id}</td>
                <td className="text-xs">{db.users.find((u) => u.id === x.userId)?.name}</td><td className="text-xs">{t('tx.' + x.type)}</td>
                <td className="text-right font-semibold">{fmtMoney(x.amount, x.asset)}</td><td className="text-right text-xs">{fmtMoney(x.usd, 'USD')}</td>
                <td className="text-xs">{x.rail ?? x.network ?? '—'}</td><td className="text-xs max-w-[160px] truncate">{x.counterparty?.name ?? x.merchant ?? '—'}</td>
                <td><span className={`text-xs font-bold ${x.risk.score >= 80 ? 'text-rose-300' : x.risk.score >= 40 ? 'text-amber-300' : 'text-ink-300'}`}>{x.risk.score}</span>{x.risk.rules.length > 0 && <span className="text-[10px] text-ink-400 ml-1">({x.risk.rules.length})</span>}</td>
                <td><Status s={x.status} /></td>
                <td onClick={(e) => e.stopPropagation()}>{can('*') && x.status === 'completed' && x.type !== 'adjustment' && <button title="Reverse" onClick={() => { if (confirm(t('adm.reverseConfirm'))) { try { reverseTx(x.id, me.email); toast('ok', t('adm.reversed')) } catch (e: any) { toast('err', e.message) } } }} className="text-ink-400 hover:text-white cursor-pointer"><Undo2 size={14} /></button>}</td>
              </tr>))}</tbody>
          </table>
        </div>
        <div className="flex justify-between items-center mt-4 text-xs text-ink-400"><span>{page * 50 + 1}–{Math.min(list.length, page * 50 + 50)} / {list.length}</span><div className="flex gap-2"><button disabled={page === 0} onClick={() => setPage(page - 1)} className="btn-ghost btn-sm">‹</button><button disabled={(page + 1) * 50 >= list.length} onClick={() => setPage(page + 1)} className="btn-ghost btn-sm">›</button></div></div>
      </div>
      <TxDetail tx={sel} onClose={() => setSel(null)} admin />
    </div>
  )
}
