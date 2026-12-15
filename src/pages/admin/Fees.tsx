import { useState } from 'react'
import { Save, RotateCcw } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT } from '../../lib/i18n'
import { PageHeader, toast } from '../../components/ui'
import { audit, mutate } from '../../lib/store'
import type { FeeConfig, Tier } from '../../lib/types'

const TIERS: Tier[] = ['standard', 'plus', 'premium', 'metal']

function Num({ v, on, suffix }: { v: number; on: (n: number) => void; suffix?: string }) {
  return <div className="relative"><input type="number" step="0.01" className="input !h-10 pr-10 text-right font-semibold" value={v} onChange={(e) => on(+e.target.value)} />{suffix && <span className="absolute right-3 top-2.5 text-xs text-ink-400">{suffix}</span>}</div>
}

export default function Fees() {
  const { t } = useT()
  const { db, me, can } = useStaff()
  const [f, setF] = useState<FeeConfig>(structuredClone(db.fees))
  const dirty = JSON.stringify(f) !== JSON.stringify(db.fees)
  const save = () => { mutate((d) => { d.fees = f; audit(d, me.email, 'FEES_UPDATED', 'fee_schedule', JSON.stringify(f).slice(0, 300)) }); toast('ok', t('adm.saved')) }
  const ro = !can('fees')
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.fees')} sub={t('adm.feesSub')} right={<div className="flex gap-2"><button disabled={!dirty} onClick={() => setF(structuredClone(db.fees))} className="btn-ghost"><RotateCcw size={16} /></button><button disabled={!dirty || ro} onClick={save} className="btn-primary"><Save size={16} />{t('common.save')}</button></div>} />
      <fieldset disabled={ro} className="grid xl:grid-cols-2 gap-6">
        <div className="card card-pad">
          <div className="font-bold mb-4">{t('adm.feeTiers')}</div>
          <table className="tbl"><thead><tr><th>Plan</th><th>FX spread</th><th>Crypto spread</th><th>{t('adm.monthly')}</th></tr></thead>
            <tbody>{TIERS.map((tier) => <tr key={tier}><td className="capitalize font-semibold">{tier}</td><td><Num v={f.fxSpread[tier]} suffix="%" on={(n) => setF({ ...f, fxSpread: { ...f.fxSpread, [tier]: n } })} /></td><td><Num v={f.cryptoSpread[tier]} suffix="%" on={(n) => setF({ ...f, cryptoSpread: { ...f.cryptoSpread, [tier]: n } })} /></td><td><Num v={f.plans[tier]} suffix="$" on={(n) => setF({ ...f, plans: { ...f.plans, [tier]: n } })} /></td></tr>)}</tbody></table>
          <div className="flex items-center justify-between mt-4"><span className="text-sm text-ink-300">{t('adm.weekendMarkup')}</span><div className="w-32"><Num v={f.fxWeekendMarkup} suffix="%" on={(n) => setF({ ...f, fxWeekendMarkup: n })} /></div></div>
          <div className="font-bold mt-6 mb-1">{t('adm.fxCcy')}</div>
          <div className="text-[11px] text-ink-400 mb-3">{t('adm.fxCcyD')}</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{Object.entries(f.fxCcy ?? {}).map(([k, v]) => <div key={k} className="flex items-center gap-2"><span className="text-xs text-ink-300 w-9">{k}</span><div className="flex-1"><Num v={v} suffix="%" on={(n) => setF({ ...f, fxCcy: { ...f.fxCcy, [k]: n } })} /></div></div>)}</div>
        </div>
        <div className="card card-pad">
          <div className="font-bold mb-4">{t('adm.railFees')}</div>
          <table className="tbl"><thead><tr><th>Rail</th><th>{t('adm.fixed')} (USD)</th><th>%</th></tr></thead>
            <tbody>{Object.entries(f.rails).map(([k, v]) => <tr key={k}><td className="font-semibold">{k}</td><td><Num v={v.fixedUSD} on={(n) => setF({ ...f, rails: { ...f.rails, [k]: { ...v, fixedUSD: n } } })} /></td><td><Num v={v.pct} suffix="%" on={(n) => setF({ ...f, rails: { ...f.rails, [k]: { ...v, pct: n } } })} /></td></tr>)}</tbody></table>
        </div>
        <div className="card card-pad">
          <div className="font-bold mb-4">{t('adm.rampPos')}</div>
          {([['ramp', 'onPct', 'On-ramp %'], ['ramp', 'offPct', 'Off-ramp %'], ['ramp', 'minUSD', 'Ramp min (USD)'], ['pos', 'mdrPix', 'POS MDR PIX %'], ['pos', 'mdrDebit', 'POS MDR Debit %'], ['pos', 'mdrCredit', 'POS MDR Credit 1x %'], ['pos', 'mdrInstallment', 'POS MDR per extra installment %'], ['pos', 'conversionPct', 'POS conversion %']] as const).map(([g, k, label]) => (
            <div key={k} className="flex items-center justify-between py-1.5"><span className="text-sm text-ink-300">{label}</span><div className="w-32"><Num v={(f as any)[g][k]} on={(n) => setF({ ...f, [g]: { ...(f as any)[g], [k]: n } })} /></div></div>
          ))}
        </div>
        <div className="card card-pad">
          <div className="font-bold mb-4">{t('adm.cardFees')}</div>
          {([['intlFxPct', 'Intl FX markup %'], ['atmFreeUSD', 'Free ATM / month (USD)'], ['atmPct', 'ATM fee above free %'], ['cryptoCardPct', 'Crypto card conversion %'], ['physicalIssueUSD', 'Physical card issuance (USD)'], ['cryptoIssueUSD', t('adm.cryptoIssueUSD')], ['topUpPct', t('adm.topUpPct')], ['monthlyUSD', t('adm.monthlyUSD')]] as const).map(([k, label]) => (
            <div key={k} className="flex items-center justify-between py-1.5"><span className="text-sm text-ink-300">{label}</span><div className="w-32"><Num v={f.card[k]} on={(n) => setF({ ...f, card: { ...f.card, [k]: n } })} /></div></div>
          ))}
          <div className="font-bold mt-6 mb-3">IOF (BR)</div>
          {([['fxPct', 'IOF câmbio %'], ['cardIntlPct', 'IOF cartão internacional %']] as const).map(([k, label]) => (
            <div key={k} className="flex items-center justify-between py-1.5"><span className="text-sm text-ink-300">{label}</span><div className="w-32"><Num v={f.iof[k]} on={(n) => setF({ ...f, iof: { ...f.iof, [k]: n } })} /></div></div>
          ))}
          <div className="font-bold mt-6 mb-3">{t('adm.networkFees')}</div>
          <div className="grid grid-cols-2 gap-2">{Object.entries(f.network).map(([k, v]) => <div key={k} className="flex items-center gap-2"><span className="text-xs text-ink-300 flex-1 truncate">{k}</span><div className="w-24"><Num v={v} on={(n) => setF({ ...f, network: { ...f.network, [k]: n } })} /></div></div>)}</div>
        </div>
      </fieldset>
    </div>
  )
}
