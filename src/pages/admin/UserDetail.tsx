import { useMemo, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Snowflake, Lock, UserCog, Wrench, StickyNote, ShieldOff, Unlock, Ban } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtMoney, fmtDate, fmtRel } from '../../lib/i18n'
import { PageHeader, Status, Row, Modal, Field, toast, AssetIcon, Tabs } from '../../components/ui'
import { audit, custBal, heldBal, mutate, patchUser, userAssets } from '../../lib/store'
import { convert, useRates } from '../../lib/rates'
import { TxList } from '../../components/Tx'
import { adminAdjust, updateCard } from '../../lib/engine'
import { completeLogin } from '../../lib/auth'
import { FIATS, CRYPTOS, countryName, type Asset } from '../../lib/assets'
import { RULES } from '../../lib/compliance'
import type { Tier, User } from '../../lib/types'

export default function UserDetail() {
  const { id } = useParams()
  const { t } = useT()
  const { me, db, can } = useStaff()
  const nav = useNavigate()
  useRates()
  const u = db.users.find((x) => x.id === id)
  const [tab, setTab] = useState<'overview' | 'txs' | 'kyc' | 'cards' | 'security' | 'alerts'>('overview')
  const [adj, setAdj] = useState(false)
  const [note, setNote] = useState('')
  const assets = useMemo(() => (u ? userAssets(db, u.id).filter((a) => Math.abs(a.amount) > 1e-9) : []), [db, u])
  if (!u) return <div>Not found</div>
  const upd = (p: Partial<User>, action: string, detail = '') => { mutate((d) => { patchUser(d, u.id, p); audit(d, me.email, action, u.id, detail) }); toast('ok', t('adm.updated')) }
  const total = assets.reduce((s, a) => s + convert(a.amount, a.asset, 'USD'), 0)
  const txs = db.txs.filter((x) => x.userId === u.id)
  const kyc = db.kyc.filter((k) => k.userId === u.id)
  const cards = db.cards.filter((c) => c.userId === u.id)
  const alerts = db.alerts.filter((a) => a.userId === u.id)
  const impersonate = () => {
    if (!confirm(t('adm.impersonateConfirm'))) return
    completeLogin(u.id, `${me.email}|${me.id}`)
    nav('/app')
  }
  return (
    <div className="fade-up">
      <Link to="/admin/users" className="text-sm text-ink-300 flex items-center gap-1 mb-4"><ArrowLeft size={14} />{t('adm.users')}</Link>
      <PageHeader title={<span className="flex items-center gap-3 flex-wrap">{u.name}<Status s={u.status} /><Status s={u.riskLevel} />{u.pep && <span className="chip bg-amber-500/15 text-amber-300">PEP</span>}</span>} sub={`${u.email} · @${u.tag} · ${u.id}`} />
      {can('*') || me.role === 'compliance' ? (
        <div className="flex flex-wrap gap-2 mb-6">
          {u.status !== 'frozen' ? <button onClick={() => { const r = prompt(t('adm.reason')); if (r) upd({ status: 'frozen' }, 'ACCOUNT_FROZEN', r) }} className="btn-ghost btn-sm"><Snowflake size={14} />{t('adm.freeze')}</button>
            : <button onClick={() => upd({ status: 'active' }, 'ACCOUNT_UNFROZEN')} className="btn-ghost btn-sm"><Unlock size={14} />{t('adm.unfreeze')}</button>}
          <button onClick={() => { const r = prompt(t('adm.reason')); if (r) upd({ status: 'closed' }, 'ACCOUNT_CLOSED', r) }} className="btn-danger btn-sm"><Ban size={14} />{t('adm.close')}</button>
          {u.lockedUntil && u.lockedUntil > Date.now() && <button onClick={() => upd({ lockedUntil: undefined, failedLogins: 0 }, 'LOGIN_UNLOCKED')} className="btn-ghost btn-sm"><Lock size={14} />{t('adm.unlockLogin')}</button>}
          {u.twoFA && <button onClick={() => upd({ twoFA: false, totpSecret: undefined }, '2FA_RESET')} className="btn-ghost btn-sm"><ShieldOff size={14} />{t('adm.reset2fa')}</button>}
          {can('*') && <button onClick={() => setAdj(true)} className="btn-ghost btn-sm"><Wrench size={14} />{t('adm.adjust')}</button>}
          {(u.role === 'customer' || u.role === 'merchant') && <button onClick={impersonate} className="btn-ghost btn-sm"><UserCog size={14} />{t('adm.impersonate')}</button>}
        </div>
      ) : null}
      <Tabs value={tab} onChange={setTab} items={[{ v: 'overview', label: t('adm.overview') }, { v: 'txs', label: `${t('nav.activity')} (${txs.length})` }, { v: 'kyc', label: `KYC/KYB (${kyc.length})` }, { v: 'cards', label: `${t('nav.cards')} (${cards.length})` }, { v: 'alerts', label: `${t('adm.alerts')} (${alerts.length})` }, { v: 'security', label: t('nav.security') }]} />
      <div className="mt-6">
        {tab === 'overview' && (
          <div className="grid xl:grid-cols-3 gap-6">
            <div className="card card-pad">
              <div className="font-bold mb-3">{t('set.profile')}</div>
              <Row k={t('adm.role')} v={t('role.' + u.role)} /><Row k="Type" v={u.type} /><Row k={t('kyc.country')} v={countryName(u.country)} /><Row k={t('auth.phone')} v={u.phone} /><Row k={t('kyc.dob')} v={u.dob ?? '—'} /><Row k={t('kyc.taxId')} v={u.docNumber ?? '—'} /><Row k={t('adm.since')} v={fmtDate(u.createdAt, false)} /><Row k="Risk score" v={`${u.riskScore}/100`} />
              {u.businessName && <Row k={t('kyb.legalName')} v={u.businessName} />}
            </div>
            <div className="card card-pad">
              <div className="font-bold mb-3">{t('adm.controls')}</div>
              <Field label="KYC level"><select className="input" value={u.kycLevel} disabled={!can('*') && me.role !== 'compliance'} onChange={(e) => upd({ kycLevel: +e.target.value as any }, 'KYC_LEVEL_SET', e.target.value)}>{[0, 1, 2, 3].map((l) => <option key={l} value={l}>L{l} · {fmtMoney(db.rules.limitsByLevel[l], 'USD')}/day</option>)}</select></Field>
              <div className="mt-3"><Field label={t('set.plans')}><select className="input" value={u.tier} disabled={!can('*')} onChange={(e) => upd({ tier: e.target.value as Tier }, 'TIER_SET', e.target.value)}>{['standard', 'plus', 'premium', 'metal'].map((x) => <option key={x}>{x}</option>)}</select></Field></div>
              <div className="mt-3"><Field label={t('adm.limitOverride')}><input className="input" type="number" defaultValue={u.limitsOverrideUSD ?? ''} placeholder={t('adm.default')} onBlur={(e) => upd({ limitsOverrideUSD: e.target.value ? +e.target.value : undefined }, 'LIMIT_OVERRIDE', e.target.value)} /></Field></div>
              <div className="mt-3"><Field label="Risk"><select className="input" value={u.riskLevel} onChange={(e) => upd({ riskLevel: e.target.value as any, riskScore: { low: 10, medium: 40, high: 65, critical: 90 }[e.target.value as 'low'] }, 'RISK_OVERRIDE', e.target.value)}>{['low', 'medium', 'high', 'critical'].map((x) => <option key={x}>{x}</option>)}</select></Field></div>
              <label className="flex items-center gap-2 mt-3 text-sm cursor-pointer"><input type="checkbox" className="accent-brand-500" checked={u.pep} onChange={(e) => upd({ pep: e.target.checked }, 'PEP_FLAG', String(e.target.checked))} />PEP</label>
              {can('*') && <div className="mt-3"><Field label={t('adm.role')}><select className="input" value={u.role} onChange={(e) => upd({ role: e.target.value as any }, 'ROLE_SET', e.target.value)}>{['customer', 'merchant', 'support', 'compliance', 'admin'].map((x) => <option key={x} value={x}>{t('role.' + x)}</option>)}</select></Field></div>}
            </div>
            <div className="card card-pad">
              <div className="font-bold mb-1">{t('nav.accounts')}</div>
              <div className="text-2xl font-extrabold mb-3">{fmtMoney(total, 'USD')}</div>
              {assets.map((a) => <div key={a.asset} className="flex items-center gap-3 py-1.5"><AssetIcon a={a.asset} size={26} /><span className="flex-1 text-sm">{a.asset}</span><div className="text-right"><div className="text-sm font-semibold">{fmtMoney(a.amount, a.asset)}</div>{heldBal(db, u.id, a.asset) > 0 && <div className="text-[10px] text-amber-300">held {fmtMoney(heldBal(db, u.id, a.asset), a.asset)}</div>}</div></div>)}
            </div>
            <div className="card card-pad xl:col-span-3">
              <div className="font-bold flex items-center gap-2 mb-3"><StickyNote size={16} />{t('adm.notes')}</div>
              {(u.notes ?? []).map((n, i) => <div key={i} className="text-sm py-1.5 border-b border-white/5">{n}</div>)}
              <div className="flex gap-2 mt-3"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('adm.addNote')} /><button onClick={() => { if (note) { upd({ notes: [...(u.notes ?? []), `${new Date().toISOString().slice(0, 16)} · ${me.name}: ${note}`] }, 'NOTE_ADDED', note); setNote('') } }} className="btn-primary">{t('common.add')}</button></div>
            </div>
          </div>
        )}
        {tab === 'txs' && <div className="card card-pad"><TxList txs={txs} /></div>}
        {tab === 'kyc' && <div className="card card-pad"><table className="tbl"><thead><tr><th>Type</th><th>Status</th><th>Level</th><th>Risk</th><th>{t('tx.date')}</th><th>Reviewer</th></tr></thead><tbody>{kyc.map((k) => <tr key={k.id}><td>{k.kind}</td><td><Status s={k.status} /></td><td>L{k.level}</td><td><Status s={k.riskLevel} /> {k.riskScore}</td><td className="text-xs">{fmtDate(k.submittedAt)}</td><td className="text-xs">{k.reviewer ?? '—'}</td></tr>)}</tbody></table><Link to="/admin/kyc" className="btn-ghost btn-sm mt-4">{t('adm.kyc')}</Link></div>}
        {tab === 'cards' && <div className="card card-pad overflow-x-auto"><table className="tbl"><thead><tr><th>Card</th><th>Type</th><th>Funding</th><th>Status</th><th>{t('cards.spentToday')}</th><th /></tr></thead><tbody>{cards.map((c) => <tr key={c.id}><td className="font-mono text-xs">{c.brand} •••• {c.pan.slice(-4)}</td><td className="text-xs">{c.kind}/{c.form}</td><td>{c.fundingAsset}</td><td><Status s={c.status} /></td><td>{fmtMoney(c.spentToday, 'USD')}</td><td>{c.status !== 'cancelled' && <button onClick={() => updateCard(c.id, { status: c.status === 'frozen' ? 'active' : 'frozen' }, me.email)} className="text-xs text-brand-300 cursor-pointer">{c.status === 'frozen' ? t('cards.unfreeze') : t('cards.freeze')}</button>}</td></tr>)}</tbody></table></div>}
        {tab === 'alerts' && <div className="card card-pad overflow-x-auto"><table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>{t('adm.rule')}</th><th>Detail</th><th>{t('adm.severity')}</th><th>Status</th></tr></thead><tbody>{alerts.map((a) => <tr key={a.id}><td className="text-xs">{fmtDate(a.ts)}</td><td className="font-semibold">{RULES[a.rule]?.name}</td><td className="text-xs text-ink-300">{a.detail}</td><td><Status s={a.severity} /></td><td><Status s={a.status} /></td></tr>)}</tbody></table></div>}
        {tab === 'security' && (
          <div className="grid md:grid-cols-2 gap-6">
            <div className="card card-pad"><div className="font-bold mb-3">{t('sec.devices')}</div>{u.devices.map((d) => <div key={d.id} className="text-sm py-2 border-b border-white/5">{d.label} <span className="text-[11px] text-ink-400">· {d.ip} · {fmtRel(d.lastSeen)} {d.trusted && '· trusted'}</span></div>)}<Row k="2FA" v={u.twoFA ? 'ON' : 'OFF'} /><Row k={t('adm.failedLogins')} v={u.failedLogins} /></div>
            <div className="card card-pad"><div className="font-bold mb-3">{t('sec.events')}</div>{u.security.slice(0, 20).map((e) => <div key={e.id} className="text-xs py-1.5 border-b border-white/5"><b>{e.type}</b> · {e.detail} <span className="text-ink-400">· {fmtRel(e.ts)}</span></div>)}</div>
          </div>
        )}
      </div>
      <AdjustModal open={adj} onClose={() => setAdj(false)} userId={u.id} actor={me.email} />
    </div>
  )
}

function AdjustModal({ open, onClose, userId, actor }: { open: boolean; onClose: () => void; userId: string; actor: string }) {
  const { t } = useT()
  const [asset, setAsset] = useState<Asset>('BRL')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  return (
    <Modal open={open} onClose={onClose} title={t('adm.adjust')}>
      <div className="space-y-4">
        <div className="text-xs text-amber-300">{t('adm.adjustWarn')}</div>
        <Field label={t('common.asset')}><select className="input" value={asset} onChange={(e) => setAsset(e.target.value as Asset)}>{[...FIATS, ...CRYPTOS].map((a) => <option key={a}>{a}</option>)}</select></Field>
        <Field label={t('adm.adjustAmount')}><input className="input" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="+100 / -50" /></Field>
        <Field label={t('adm.reason')}><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <button disabled={!+amount || reason.length < 5} onClick={() => { try { adminAdjust(userId, asset, +amount, reason, actor); toast('ok', t('adm.updated')); onClose() } catch (e: any) { toast('err', e.message) } }} className="btn-primary w-full">{t('common.confirm')}</button>
      </div>
    </Modal>
  )
}
