import { useState } from 'react'
import { Save, RotateCcw, Plus, X } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtMoney } from '../../lib/i18n'
import { PageHeader, toast, Toggle, Status } from '../../components/ui'
import { audit, mutate } from '../../lib/store'
import { RULES } from '../../lib/compliance'
import type { RulesConfig } from '../../lib/types'

function ListEditor({ label, items, onChange, mono }: { label: string; items: string[]; onChange: (v: string[]) => void; mono?: boolean }) {
  const [v, setV] = useState('')
  return (
    <div className="card card-pad">
      <div className="font-bold mb-3">{label} <span className="text-ink-400 font-normal text-sm">({items.length})</span></div>
      <div className="flex flex-wrap gap-1.5 mb-3 max-h-48 overflow-y-auto">{items.map((x) => <span key={x} className={`chip bg-ink-700 text-ink-100 !py-1 ${mono ? 'font-mono !text-[10px]' : ''}`}>{x}<button onClick={() => onChange(items.filter((y) => y !== x))} className="cursor-pointer text-ink-400 hover:text-rose-300"><X size={11} /></button></span>)}</div>
      <div className="flex gap-2"><input className="input !h-10" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && v) { onChange([...items, v.trim()]); setV('') } }} /><button onClick={() => { if (v) { onChange([...items, v.trim()]); setV('') } }} className="btn-ghost btn-sm"><Plus size={14} /></button></div>
    </div>
  )
}

export default function Rules() {
  const { t } = useT()
  const { db, me } = useStaff()
  const [r, setR] = useState<RulesConfig>(structuredClone(db.rules))
  const dirty = JSON.stringify(r) !== JSON.stringify(db.rules)
  const save = () => { mutate((d) => { d.rules = r; audit(d, me.email, 'AML_RULES_UPDATED', 'rules', '') }); toast('ok', t('adm.saved')) }
  const num = (k: keyof RulesConfig, label: string, suffix = '') => (
    <div className="flex items-center justify-between py-2 border-b border-white/5"><span className="text-sm text-ink-300">{label}</span><div className="relative w-36"><input type="number" className="input !h-10 text-right pr-10 font-semibold" value={r[k] as number} onChange={(e) => setR({ ...r, [k]: +e.target.value })} /><span className="absolute right-3 top-2.5 text-xs text-ink-400">{suffix}</span></div></div>
  )
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.rules')} sub={t('adm.rulesSub')} right={<div className="flex gap-2"><button disabled={!dirty} onClick={() => setR(structuredClone(db.rules))} className="btn-ghost"><RotateCcw size={16} /></button><button disabled={!dirty} onClick={save} className="btn-primary"><Save size={16} />{t('common.save')}</button></div>} />
      <div className="grid xl:grid-cols-2 gap-6">
        <div className="card card-pad">
          <div className="font-bold mb-3">{t('adm.ruleEngine')}</div>
          {Object.entries(RULES).map(([k, v]) => (
            <div key={k} className="flex items-center gap-3 py-2.5 border-b border-white/5">
              <div className="flex-1"><div className="text-sm font-semibold flex items-center gap-2">{v.name}<Status s={v.severity} /></div><div className="text-[11px] text-ink-400">{v.desc} · weight {v.weight}</div></div>
              <Toggle disabled={['FROZEN', 'KYC_REQUIRED', 'LIMIT', 'SANCTIONED_COUNTRY'].includes(k)} on={r.enabled[k] !== false} onChange={(on) => setR({ ...r, enabled: { ...r.enabled, [k]: on } })} />
            </div>
          ))}
        </div>
        <div className="space-y-6">
          <div className="card card-pad">
            <div className="font-bold mb-2">{t('adm.thresholds')}</div>
            {num('largeTxUSD', 'Large transaction (CTR)', 'USD')}
            {num('holdUSD', 'Auto-hold for manual review', 'USD')}
            {num('velocityCount', 'Velocity: max tx in window', '#')}
            {num('velocityWindowMin', 'Velocity window', 'min')}
            {num('structuringLowUSD', 'Structuring band (low)', 'USD')}
            {num('structuringHighUSD', 'Structuring band (high)', 'USD')}
            {num('structuringCount', 'Structuring count / 24h', '#')}
            {num('newAccountDays', 'New account age', 'days')}
            {num('newAccountUSD', 'New account value', 'USD')}
            {num('travelRuleUSD', 'Travel Rule threshold', 'USD')}
            {num('passThroughPct', 'Pass-through ratio', '%')}
            <div className="font-bold mt-5 mb-1">Smurfing</div>
            {num('smurfWindowH', 'Smurfing window', 'h')}
            {num('smurfMinParties', 'Min. distinct counterparties', '#')}
            {num('smurfMaxUSD', 'Sub-threshold ticket (max)', 'USD')}
            {num('smurfAggUSD', 'Aggregate volume (min)', 'USD')}
            <div className="font-bold mt-5 mb-1">🇧🇷 🇪🇺 🇩🇪 🇬🇧 🇺🇸</div>
            {num('pixNightLimitBRL', 'BR · PIX noturno (20h–6h)', 'R$')}
            {num('coeBRL', 'BR · COAF COE', 'R$')}
            {num('in1888BRL', 'BR · IN 1.888 mensal', 'R$')}
            {num('euUnhostedEUR', 'EU · TFR unhosted wallet', '€')}
            {num('deCashEUR', 'DE · GwG Bargeld-Identifizierung', '€')}
            {num('ukAppGBP', 'UK · APP scam review (new payee)', '£')}
            {num('ctrUSD', 'US · FinCEN CTR', 'USD')}
            {num('usTravelUSD', 'US · Travel Rule', 'USD')}
          </div>
          <div className="card card-pad">
            <div className="font-bold mb-2">{t('adm.kycLimits')}</div>
            {[0, 1, 2, 3].map((l) => <div key={l} className="flex items-center justify-between py-2 border-b border-white/5"><span className="text-sm">Level {l} <span className="text-ink-400 text-xs">{t('adm.level.' + l)}</span></span><div className="w-40"><input type="number" className="input !h-10 text-right font-semibold" value={r.limitsByLevel[l]} onChange={(e) => setR({ ...r, limitsByLevel: { ...r.limitsByLevel, [l]: +e.target.value } })} /></div></div>)}
            <div className="text-[11px] text-ink-400 mt-2">USD / 24h · {fmtMoney(r.limitsByLevel[3], 'USD')} max</div>
          </div>
        </div>
        <ListEditor label={t('adm.sanctionsList')} items={r.sanctionsList} onChange={(v) => setR({ ...r, sanctionsList: v })} />
        <ListEditor label={t('adm.highRiskCountries')} items={r.highRiskCountries} onChange={(v) => setR({ ...r, highRiskCountries: v })} />
        <ListEditor label={t('adm.embargoed')} items={r.sanctionedCountries} onChange={(v) => setR({ ...r, sanctionedCountries: v })} />
        <ListEditor label={t('adm.blacklist')} items={r.blacklistedAddresses} onChange={(v) => setR({ ...r, blacklistedAddresses: v })} mono />
      </div>
    </div>
  )
}
