import { useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import { useMe } from './AppLayout'
import { useT } from '../../lib/i18n'
import { PageHeader } from '../../components/ui'
import { TxList } from '../../components/Tx'
import { FIATS, CRYPTOS } from '../../lib/assets'

const TYPES = ['deposit', 'transfer_out', 'transfer_in', 'fx', 'crypto_buy', 'crypto_sell', 'crypto_send', 'crypto_receive', 'onramp', 'offramp', 'card', 'pos', 'adjustment']
const STATUSES = ['completed', 'pending_review', 'blocked', 'rejected', 'reversed']

export default function Activity() {
  const { t } = useT()
  const { me, db } = useMe()
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [asset, setAsset] = useState('')
  const [status, setStatus] = useState('')
  const [days, setDays] = useState(90)
  const list = useMemo(() => db.txs.filter((x) => x.userId === me.id && (!type || x.type === type) && (!asset || x.asset === asset || x.toAsset === asset) && (!status || x.status === status) && x.ts > Date.now() - days * 86400000 && (!q || (x.description + (x.merchant ?? '') + (x.counterparty?.name ?? '') + x.id).toLowerCase().includes(q.toLowerCase()))), [db.txs, me.id, q, type, asset, status, days])
  const exportCsv = () => {
    const rows = [['date', 'id', 'type', 'status', 'description', 'amount', 'asset', 'to_amount', 'to_asset', 'fee', 'fee_asset', 'rail', 'network', 'hash'], ...list.map((x) => [new Date(x.ts).toISOString(), x.id, x.type, x.status, `"${x.description.replace(/"/g, "'")}"`, x.amount, x.asset, x.toAmount ?? '', x.toAsset ?? '', x.fee, x.feeAsset, x.rail ?? '', x.network ?? '', x.txHash ?? ''])]
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' })); a.download = 'veltra-activity.csv'; a.click()
  }
  return (
    <div className="fade-up">
      <PageHeader title={t('nav.activity')} sub={t('act.sub', { n: list.length })} right={<button onClick={exportCsv} className="btn-ghost"><Download size={16} />CSV</button>} />
      <div className="card card-pad">
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
          <div className="relative lg:col-span-2"><Search size={16} className="absolute left-4 top-4 text-ink-400" /><input className="input pl-10" placeholder={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}><option value="">{t('common.allTypes')}</option>{TYPES.map((x) => <option key={x} value={x}>{t('tx.' + x)}</option>)}</select>
          <select className="input" value={asset} onChange={(e) => setAsset(e.target.value)}><option value="">{t('common.allAssets')}</option>{[...FIATS, ...CRYPTOS].map((x) => <option key={x}>{x}</option>)}</select>
          <div className="grid grid-cols-2 gap-2">
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Status</option>{STATUSES.map((x) => <option key={x} value={x}>{t('st.' + x)}</option>)}</select>
            <select className="input" value={days} onChange={(e) => setDays(+e.target.value)}>{[7, 30, 90, 365].map((d) => <option key={d} value={d}>{d}d</option>)}</select>
          </div>
        </div>
        <TxList txs={list} />
      </div>
    </div>
  )
}
