import { useMemo } from 'react'
import { useStaff } from './AdminLayout'
import { useT, fmtMoney, fmtNum } from '../../lib/i18n'
import { PageHeader, Stat, AssetIcon } from '../../components/ui'
import { convert, useRates } from '../../lib/rates'
import { FIATS, CRYPTOS, type Asset, isCrypto } from '../../lib/assets'
import { revenueByType } from './Overview'

export default function Treasury() {
  const { t } = useT()
  const { db } = useStaff()
  useRates()
  const rows = useMemo(() => [...FIATS, ...CRYPTOS].map((a: Asset) => {
    let custody = 0, liab = 0, pos = 0, scheme = 0
    for (const [acct, bal] of Object.entries(db.balances)) {
      const v = bal[a] ?? 0
      if (acct === (isCrypto(a) ? `A:wallet:hot:${a}` : `A:bank:${a}`)) custody += v
      if (acct.startsWith('L:cust:') || acct.startsWith('L:hold:')) liab += -v
      if (acct === `E:fx_position:${a}`) pos += -v
      if (acct === `L:card_scheme:${a}`) scheme += -v
    }
    return { a, custody, liab, pos, scheme, cover: liab > 0 ? custody / liab : Infinity }
  }), [db.balances])
  const rev = revenueByType(db.balances)
  const custodyUSD = rows.reduce((s, r) => s + convert(r.custody, r.a, 'USD'), 0)
  const liabUSD = rows.reduce((s, r) => s + convert(r.liab, r.a, 'USD'), 0)
  const posUSD = rows.reduce((s, r) => s + convert(r.pos, r.a, 'USD'), 0)
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.treasury')} sub={t('adm.treasurySub')} />
      <div className="grid sm:grid-cols-4 gap-4 mb-6">
        <Stat label={t('adm.custody')} value={fmtMoney(custodyUSD, 'USD', { compact: true })} tone="mint" />
        <Stat label={t('adm.liabilities')} value={fmtMoney(liabUSD, 'USD', { compact: true })} />
        <Stat label={t('adm.safeguarding')} value={`${fmtNum((custodyUSD / (liabUSD || 1)) * 100, 0)}%`} sub={t('adm.safeguardingSub')} tone={custodyUSD >= liabUSD ? 'mint' : 'rose'} />
        <Stat label={t('adm.fxPos')} value={fmtMoney(posUSD, 'USD', { compact: true, sign: true })} sub={t('adm.fxPosSub')} tone="amber" />
      </div>
      <div className="card card-pad overflow-x-auto">
        <table className="tbl"><thead><tr><th>Asset</th><th className="text-right">{t('adm.custody')}</th><th className="text-right">{t('adm.liabilities')}</th><th className="text-right">{t('adm.coverage')}</th><th className="text-right">{t('adm.fxPos')}</th><th className="text-right">{t('adm.schemePayable')}</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.a}><td><div className="flex items-center gap-2"><AssetIcon a={r.a} size={24} /><b>{r.a}</b></div></td><td className="text-right">{fmtMoney(r.custody, r.a, { compact: true })}</td><td className="text-right">{fmtMoney(r.liab, r.a)}</td><td className={`text-right font-bold ${r.cover >= 1 ? 'text-mint-400' : 'text-rose-300'}`}>{r.cover === Infinity ? '∞' : fmtNum(r.cover * 100, 0) + '%'}</td><td className={`text-right ${r.pos >= 0 ? '' : 'text-amber-300'}`}>{fmtMoney(r.pos, r.a, { sign: true })}</td><td className="text-right text-xs">{r.scheme ? fmtMoney(r.scheme, r.a) : '—'}</td></tr>))}</tbody>
        </table>
      </div>
      <div className="card card-pad mt-6">
        <div className="font-bold mb-3">{t('adm.revByType')}</div>
        <div className="grid sm:grid-cols-3 lg:grid-cols-5 gap-3">{Object.entries(rev).map(([k, v]) => <div key={k} className="rounded-2xl bg-ink-900 p-4"><div className="text-xs text-ink-400">{k}</div><div className="text-lg font-bold">{fmtMoney(v, 'USD')}</div></div>)}</div>
      </div>
    </div>
  )
}
