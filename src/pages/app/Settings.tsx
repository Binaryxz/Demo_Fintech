import { useState } from 'react'
import { Crown, Check, Download, Trash2, Globe, User } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useMe } from './AppLayout'
import { LANGS, setLang, useT, fmtMoney } from '../../lib/i18n'
import { PageHeader, Row, toast, useStepUp, Status } from '../../components/ui'
import { audit, mutate, patchUser } from '../../lib/store'
import { logout } from '../../lib/auth'
import { countryName } from '../../lib/assets'
import type { Tier } from '../../lib/types'

const TIERS: Tier[] = ['standard', 'plus', 'premium', 'metal']

export default function Settings() {
  const { t, lang } = useT()
  const { me, db } = useMe()
  const nav = useNavigate()
  const step = useStepUp()
  const exportData = () => {
    const data = { profile: { ...me, password: '[hashed]', pin: '[hashed]', totpSecret: me.totpSecret ? '[secret]' : undefined }, transactions: db.txs.filter((x) => x.userId === me.id), cards: db.cards.filter((c) => c.userId === me.id).map((c) => ({ ...c, pan: '••••' + c.pan.slice(-4), cvv: '•••' })), kyc: db.kyc.filter((k) => k.userId === me.id).map((k) => ({ ...k, docs: k.docs.map((d) => ({ ...d, preview: undefined })) })) }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = 'veltra-my-data.json'; a.click()
    mutate((d) => audit(d, me.email, 'DATA_EXPORT_LGPD', me.id))
  }
  return (
    <div className="fade-up">
      <PageHeader title={t('nav.settings')} />
      <div className="grid xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <div className="card card-pad">
            <div className="font-bold flex items-center gap-2 mb-4"><Crown size={18} className="text-amber-300" />{t('set.plans')}</div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {TIERS.map((tier) => (
                <div key={tier} className={`rounded-3xl border p-4 flex flex-col ${me.tier === tier ? 'border-brand-500 bg-brand-500/10' : 'border-white/10'}`}>
                  <div className="font-extrabold capitalize text-lg">{tier}</div>
                  <div className="text-2xl font-extrabold mt-1">{db.fees.plans[tier] === 0 ? t('common.free') : fmtMoney(db.fees.plans[tier], 'USD')}<span className="text-xs text-ink-400 font-normal">{db.fees.plans[tier] ? '/' + t('set.month') : ''}</span></div>
                  <div className="text-[11px] text-ink-300 mt-3 space-y-1 flex-1">
                    <div>FX: {db.fees.fxSpread[tier]}%</div><div>Crypto: {db.fees.cryptoSpread[tier]}%</div><div>{t('set.tierPerk.' + tier)}</div>
                  </div>
                  {me.tier === tier ? <div className="mt-3 text-xs font-bold text-mint-400 flex items-center gap-1"><Check size={14} />{t('set.current')}</div> : <button onClick={() => step.ask(() => { mutate((d) => { patchUser(d, me.id, { tier }); audit(d, me.email, 'PLAN_CHANGED', me.id, tier) }); toast('ok', t('set.planChanged', { p: tier })) })} className="btn-ghost btn-sm mt-3">{t('set.choose')}</button>}
                </div>
              ))}
            </div>
          </div>
          <div className="card card-pad">
            <div className="font-bold flex items-center gap-2 mb-4"><Globe size={18} className="text-brand-300" />{t('set.language')}</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{LANGS.map((l) => <button key={l.code} onClick={() => setLang(l.code)} className={`rounded-2xl border p-4 text-left cursor-pointer ${lang === l.code ? 'border-brand-500 bg-brand-500/10' : 'border-white/10'}`}><div className="text-2xl">{l.flag}</div><div className="text-sm font-semibold mt-1">{l.label}</div></button>)}</div>
          </div>
        </div>
        <div className="space-y-6">
          <div className="card card-pad">
            <div className="font-bold flex items-center gap-2 mb-3"><User size={18} className="text-brand-300" />{t('set.profile')}</div>
            <Row k={t('kyc.fullName')} v={me.name} /><Row k={t('auth.email')} v={me.email} /><Row k={t('auth.phone')} v={me.phone} /><Row k={t('kyc.country')} v={countryName(me.country)} /><Row k="Tag" v={'@' + me.tag} /><Row k="KYC" v={<span className="flex gap-1 items-center"><Status s={me.kycStatus} /> L{me.kycLevel}</span>} /><Row k={t('set.limit')} v={fmtMoney(me.limitsOverrideUSD ?? db.rules.limitsByLevel[me.kycLevel] ?? 0, 'USD')} />
          </div>
          <div className="card card-pad space-y-2">
            <div className="font-bold mb-2">{t('set.privacy')}</div>
            <button onClick={exportData} className="btn-ghost w-full"><Download size={16} />{t('set.export')}</button>
            <button onClick={() => step.ask(() => { mutate((d) => { patchUser(d, me.id, { status: 'closed' }); audit(d, me.email, 'ACCOUNT_CLOSE_REQUEST', me.id) }); logout(); nav('/') })} className="btn-danger w-full"><Trash2 size={16} />{t('set.close')}</button>
            <div className="text-[11px] text-ink-400">{t('set.privacyInfo')}</div>
          </div>
        </div>
      </div>
      {step.el}
    </div>
  )
}
