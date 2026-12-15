import { useStaff } from './AdminLayout'
import { useT, fmtMoney, fmtDate } from '../../lib/i18n'
import { PageHeader, Status, Stat, toast } from '../../components/ui'
import { audit, mutate } from '../../lib/store'
import { Link } from 'react-router-dom'

export default function PosAdmin() {
  const { t } = useT()
  const { db, me } = useStaff()
  const paid = db.charges.filter((c) => c.status === 'paid')
  const toggle = (id: string) => { mutate((d) => { d.merchants = d.merchants.map((m) => (m.id === id ? { ...m, status: m.status === 'active' ? 'suspended' : 'active' } : m)); audit(d, me.email, 'MERCHANT_STATUS', id) }); toast('ok', t('adm.updated')) }
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.pos')} sub={t('adm.posSub')} />
      <div className="grid sm:grid-cols-4 gap-4 mb-6">
        <Stat label={t('adm.merchants')} value={db.merchants.length} />
        <Stat label={t('adm.terminals')} value={db.merchants.reduce((s, m) => s + m.terminals.length, 0)} />
        <Stat label="TPV" value={fmtMoney(paid.reduce((s, c) => s + c.amountBRL, 0), 'BRL', { compact: true })} tone="mint" />
        <Stat label="MDR" value={fmtMoney(paid.reduce((s, c) => s + c.mdr, 0), 'BRL')} tone="amber" />
      </div>
      <div className="card card-pad mb-6 overflow-x-auto">
        <div className="font-bold mb-3">{t('adm.merchants')}</div>
        <table className="tbl"><thead><tr><th>{t('kyb.tradeName')}</th><th>{t('adm.owner')}</th><th>CNPJ</th><th>MCC</th><th>{t('pos.settlement')}</th><th>{t('adm.terminals')}</th><th>TPV</th><th>Status</th><th /></tr></thead>
          <tbody>{db.merchants.map((m) => { const tpv = paid.filter((c) => c.merchantId === m.id).reduce((s, c) => s + c.amountBRL, 0); return (
            <tr key={m.id}><td className="font-semibold">{m.name}</td><td><Link className="text-brand-300 text-xs" to={`/admin/users/${m.ownerId}`}>{db.users.find((u) => u.id === m.ownerId)?.name}</Link></td><td className="font-mono text-xs">{m.taxId}</td><td>{m.mcc}</td><td>{m.settlementAsset}</td><td>{m.terminals.length}</td><td>{fmtMoney(tpv, 'BRL')}</td><td><Status s={m.status} /></td><td><button onClick={() => toggle(m.id)} className="text-xs text-brand-300 cursor-pointer">{m.status === 'active' ? t('adm.suspend') : t('adm.reactivate')}</button></td></tr>) })}</tbody></table>
      </div>
      <div className="card card-pad overflow-x-auto">
        <div className="font-bold mb-3">{t('pos.allCharges')}</div>
        <table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>ID</th><th>Merchant</th><th>{t('pos.method')}</th><th>{t('tx.network')}</th><th>BRL</th><th>{t('pos.paid')}</th><th>{t('pos.settled')}</th><th>MDR</th><th>Status</th></tr></thead>
          <tbody>{db.charges.slice(0, 100).map((c) => <tr key={c.id}><td className="text-xs">{fmtDate(c.createdAt)}</td><td className="font-mono text-[11px]">{c.id}</td><td className="text-xs">{db.merchants.find((m) => m.id === c.merchantId)?.name}</td><td>{c.method}</td><td className="text-xs">{c.network ?? '—'}</td><td className="font-semibold">{fmtMoney(c.amountBRL, 'BRL')}</td><td className="text-xs">{fmtMoney(c.payAmount, c.payAsset)}</td><td className="text-xs">{fmtMoney(c.settleAmount, c.settleAsset)}</td><td className="text-xs">{fmtMoney(c.mdr, 'BRL')}</td><td><Status s={c.status} /></td></tr>)}</tbody></table>
      </div>
    </div>
  )
}
