import { useState } from 'react'
import { Building2, Upload, KeyRound, Users, Check, Copy as CopyIcon, Trash2, FileSpreadsheet } from 'lucide-react'
import { useMe } from './AppLayout'
import { useT, fmtMoney, fmtDate } from '../../lib/i18n'
import { PageHeader, Status, Modal, toast, useStepUp, Row, Field, Copy } from '../../components/ui'
import { KycWizard } from '../auth/Kyc'
import { sendFiat } from '../../lib/engine'
import { custBal, audit, mutate } from '../../lib/store'
import { randomHex, sha256 } from '../../lib/crypto'

type ApiKey = { id: string; label: string; prefix: string; hash: string; scopes: string[]; createdAt: number }

export default function Business() {
  const { t } = useT()
  const { me, db } = useMe()
  const [kyb, setKyb] = useState(false)
  const app = db.kyc.filter((k) => k.userId === me.id && k.kind === 'KYB').sort((a, b) => b.submittedAt - a.submittedAt)[0]
  return (
    <div className="fade-up">
      <PageHeader title={t('nav.business')} sub={t('biz.sub')} />
      <div className="grid xl:grid-cols-3 gap-6">
        <div className="card card-pad">
          <div className="flex items-center gap-3"><div className="grid place-items-center size-11 rounded-2xl bg-brand-500/15 text-brand-300"><Building2 /></div><div><div className="font-bold">{app?.data.legalName ?? me.businessName ?? t('biz.noCompany')}</div><div className="text-xs text-ink-400">KYB · {app ? <Status s={app.status} /> : t('biz.notStarted')}</div></div></div>
          {app && <div className="mt-4 rounded-2xl bg-ink-900 p-4 text-sm"><Row k={t('kyb.regNumber')} v={app.data.taxId} /><Row k={t('kyb.industry')} v={app.data.industry} /><Row k="Risk" v={<Status s={app.riskLevel} />} /><Row k="UBOs" v={app.ubos?.length ?? 0} /><Row k={t('tx.date')} v={fmtDate(app.submittedAt, false)} /></div>}
          {(!app || app.status === 'rejected') && <button onClick={() => setKyb(true)} className="btn-primary w-full mt-5">{t('biz.startKyb')}</button>}
          {app?.ubos && <div className="mt-4"><div className="text-xs font-semibold text-ink-300 mb-2">{t('kyb.ubos')}</div>{app.ubos.map((u) => <div key={u.name} className="flex justify-between text-xs py-1"><span>{u.name} {u.pep && <span className="chip bg-amber-500/12 text-amber-300">PEP</span>}</span><span>{u.pct}% · {u.country}</span></div>)}</div>}
        </div>
        <div className="xl:col-span-2 space-y-6">
          <BulkPayments />
          <ApiKeys />
          <Team />
        </div>
      </div>
      <Modal open={kyb} onClose={() => setKyb(false)} title="KYB" wide><KycWizard mode="KYB" onDone={() => setKyb(false)} /></Modal>
    </div>
  )
}

function BulkPayments() {
  const { t } = useT()
  const { me, db } = useMe()
  const [csv, setCsv] = useState('Ana Souza,ana@email.com,150.00\nBruno Lima,+5511988887777,320.50\nCarla Dias,12345678909,89.90')
  const [res, setRes] = useState<{ name: string; status: string }[] | null>(null)
  const step = useStepUp()
  const rows = csv.split('\n').map((l) => l.split(',').map((x) => x.trim())).filter((r) => r.length >= 3 && +r[2] > 0)
  const total = rows.reduce((s, r) => s + +r[2], 0)
  const bal = custBal(db, me.id, 'BRL')
  const run = () => {
    const out = rows.map(([name, key, amt]) => {
      try { const tx = sendFiat({ userId: me.id, asset: 'BRL', amount: +amt, rail: 'PIX', beneficiary: { name, account: key, country: 'BR' }, reference: 'Bulk payout' }); return { name, status: tx.status } } catch (e: any) { return { name, status: 'failed' } }
    })
    setRes(out)
    toast('ok', t('biz.bulkDone', { n: out.filter((x) => x.status === 'completed').length }))
  }
  return (
    <div className="card card-pad">
      <div className="flex items-center gap-2 font-bold mb-1"><FileSpreadsheet size={18} className="text-brand-300" />{t('biz.bulk')}</div>
      <div className="text-xs text-ink-400 mb-3">{t('biz.bulkSub')}</div>
      <textarea className="input !h-28 py-3 font-mono text-xs" value={csv} onChange={(e) => { setCsv(e.target.value); setRes(null) }} />
      <div className="flex items-center justify-between mt-3 text-sm"><span className="text-ink-300">{rows.length} {t('biz.payees')} · {fmtMoney(total, 'BRL')}</span><span className="text-xs text-ink-400">{t('acct.balance')}: {fmtMoney(bal, 'BRL')}</span></div>
      {res && <div className="mt-3 space-y-1">{res.map((r, i) => <div key={i} className="flex justify-between text-xs"><span>{r.name}</span><Status s={r.status} /></div>)}</div>}
      <button disabled={rows.length === 0 || total > bal} onClick={() => step.ask(run, <><Row k={t('biz.payees')} v={rows.length} /><Row k={t('pay.total')} v={fmtMoney(total, 'BRL')} strong /></>)} className="btn-primary w-full mt-4"><Upload size={16} />{t('biz.bulkRun')}</button>
      {step.el}
    </div>
  )
}

function ApiKeys() {
  const { t } = useT()
  const { me } = useMe()
  const storeKey = 'veltra.apikeys.' + me.id
  const [keys, setKeys] = useState<ApiKey[]>(() => JSON.parse(localStorage.getItem(storeKey) || '[]'))
  const [shown, setShown] = useState<string | null>(null)
  const [scopes, setScopes] = useState<string[]>(['read'])
  const step = useStepUp()
  const save = (k: ApiKey[]) => { setKeys(k); localStorage.setItem(storeKey, JSON.stringify(k)) }
  const create = () => {
    const secret = 'vk_live_' + randomHex(24)
    save([...keys, { id: randomHex(4), label: 'Key ' + (keys.length + 1), prefix: secret.slice(0, 12), hash: sha256(secret), scopes, createdAt: Date.now() }])
    mutate((d) => audit(d, me.email, 'API_KEY_CREATED', me.id, scopes.join(',')))
    setShown(secret)
  }
  return (
    <div className="card card-pad">
      <div className="flex items-center justify-between mb-1"><div className="flex items-center gap-2 font-bold"><KeyRound size={18} className="text-brand-300" />{t('biz.api')}</div></div>
      <div className="text-xs text-ink-400 mb-4">{t('biz.apiSub')}</div>
      <div className="flex flex-wrap gap-2 mb-3">{['read', 'payments', 'cards', 'crypto', 'pos', 'webhooks'].map((s) => <label key={s} className={`chip !py-1.5 cursor-pointer ${scopes.includes(s) ? 'bg-brand-500/20 text-brand-200' : 'bg-ink-700 text-ink-300'}`}><input type="checkbox" className="hidden" checked={scopes.includes(s)} onChange={(e) => setScopes(e.target.checked ? [...scopes, s] : scopes.filter((x) => x !== s))} />{s}</label>)}</div>
      <button onClick={() => step.ask(create)} className="btn-ghost btn-sm mb-4">{t('biz.newKey')}</button>
      {keys.map((k) => <div key={k.id} className="flex items-center gap-3 py-2 border-t border-white/5 text-sm"><span className="font-mono text-xs">{k.prefix}••••••••</span><span className="flex-1 text-[11px] text-ink-400">{k.scopes.join(' · ')}</span><span className="text-[11px] text-ink-400">{fmtDate(k.createdAt, false)}</span><button onClick={() => save(keys.filter((x) => x.id !== k.id))} className="text-rose-300 cursor-pointer"><Trash2 size={14} /></button></div>)}
      <Modal open={!!shown} onClose={() => setShown(null)} title={t('biz.keyCreated')}>
        <div className="text-xs text-amber-300 mb-3">{t('biz.keyOnce')}</div>
        <div className="rounded-xl bg-ink-900 p-3 font-mono text-xs break-all flex justify-between gap-2">{shown}<Copy text={shown ?? ''} /></div>
        <div className="text-[11px] text-ink-400 mt-3">{t('biz.keyHash')}</div>
      </Modal>
      {step.el}
    </div>
  )
}

function Team() {
  const { t } = useT()
  const [members, setMembers] = useState([{ name: 'Você', role: 'Owner', email: '—' }, { name: 'Marcos Nunes', role: 'Admin', email: 'marcos@cafeaurora.com.br' }, { name: 'Júlia Prado', role: 'Finance (approver)', email: 'julia@cafeaurora.com.br' }])
  const [email, setEmail] = useState('')
  return (
    <div className="card card-pad">
      <div className="flex items-center gap-2 font-bold mb-1"><Users size={18} className="text-brand-300" />{t('biz.team')}</div>
      <div className="text-xs text-ink-400 mb-4">{t('biz.teamSub')}</div>
      {members.map((m) => <div key={m.name} className="flex justify-between py-2 border-t border-white/5 text-sm"><span>{m.name} <span className="text-[11px] text-ink-400">{m.email}</span></span><span className="chip bg-ink-700 text-ink-200">{m.role}</span></div>)}
      <div className="flex gap-2 mt-3"><input className="input" placeholder="email@empresa.com" value={email} onChange={(e) => setEmail(e.target.value)} /><button onClick={() => { if (email.includes('@')) { setMembers([...members, { name: email.split('@')[0], role: 'Viewer', email }]); setEmail(''); toast('ok', t('biz.invited')) } }} className="btn-ghost">{t('biz.invite')}</button></div>
    </div>
  )
}

