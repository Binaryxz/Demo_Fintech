import { Fragment, useMemo, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Snowflake, Lock, UserCog, Wrench, StickyNote, ShieldOff, Unlock, Ban, Plus, FileText, ScanFace, Check, X, ArrowRight, Download } from 'lucide-react'
import { BankCard } from '../../components/BankCard'
import { IssueCardModal } from './CardsAdmin'
import { Avatar } from '../app/AppLayout'
import { decideTx } from '../../lib/engine'
import type { Tx } from '../../lib/types'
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
  const [tab, setTab] = useState<'overview' | 'docs' | 'approvals' | 'txs' | 'cards' | 'fees' | 'ledger' | 'fx' | 'alerts' | 'security'>('overview')
  const [issue, setIssue] = useState(false)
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
  const docCount = kyc.reduce((s, k) => s + k.docs.length, 0)
  const pendingTx = txs.filter((x) => x.status === 'pending_review')
  const fxTxs = txs.filter((x) => x.type === 'fx' || x.type === 'crypto_buy' || x.type === 'crypto_sell' || ((x.type === 'card' || x.type === 'onramp' || x.type === 'offramp') && !!x.toAsset && x.toAsset !== x.asset))
  const impersonate = () => {
    if (!confirm(t('adm.impersonateConfirm'))) return
    completeLogin(u.id, `${me.email}|${me.id}`)
    nav('/app')
  }
  return (
    <div className="fade-up">
      <Link to="/admin/users" className="text-sm text-ink-300 flex items-center gap-1 mb-4"><ArrowLeft size={14} />{t('adm.users')}</Link>
      <PageHeader title={<span className="flex items-center gap-3 flex-wrap"><Avatar name={u.name} size={44} ring />{u.name}<Status s={u.status} /><Status s={u.riskLevel} />{u.pep && <span className="chip bg-amber-500/15 text-amber-300">PEP</span>}</span>} sub={`${u.email} · @${u.tag} · ${u.id}`} />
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
      <Tabs value={tab} onChange={setTab} items={[{ v: 'overview', label: t('adm.overview') }, { v: 'docs', label: `${t('adm.documents')} (${docCount})` }, { v: 'approvals', label: `${t('adm.approvals')}${pendingTx.length ? ` · ${pendingTx.length}` : ''}` }, { v: 'txs', label: `${t('adm.monitoring')} (${txs.length})` }, { v: 'cards', label: `${t('adm.issuedCards')} (${cards.length})` }, { v: 'fees', label: t('adm.fees') }, { v: 'ledger', label: t('adm.ledger') }, { v: 'fx', label: `${t('adm.fxOps')} (${fxTxs.length})` }, { v: 'alerts', label: `${t('adm.alerts')} (${alerts.length})` }, { v: 'security', label: t('nav.security') }]} />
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
        {tab === 'txs' && <TxsTab txs={txs} name={u.name} />}
        {tab === 'docs' && <DocsTab userId={u.id} />}
        {tab === 'approvals' && <ApprovalsTab userId={u.id} actor={me.email} canDecide={can('*') || me.role === 'compliance'} />}
        {tab === 'cards' && (
          <div>
            {can('*') && <button onClick={() => setIssue(true)} className="btn-primary mb-5"><Plus size={16} />{t('adm.issueCard')}</button>}
            <div className="grid md:grid-cols-2 2xl:grid-cols-3 gap-5">
              {cards.map((c) => (
                <div key={c.id} className="card card-pad">
                  <BankCard card={c} small />
                  <div className="mt-4 space-y-0.5">
                    <Row k={t('cards.type')} v={`${t('cards.kind.' + c.kind)} · ${c.form}`} /><Row k={t('cards.funding')} v={c.fundingAsset} /><Row k="Status" v={<Status s={c.status} />} />
                    <Row k={t('cards.lim.perTxUSD')} v={fmtMoney(c.limits.perTxUSD, 'USD')} /><Row k={t('cards.lim.dailyUSD')} v={fmtMoney(c.limits.dailyUSD, 'USD')} /><Row k={t('cards.spentToday')} v={fmtMoney(c.spentToday, 'USD')} /><Row k={t('adm.issued')} v={fmtDate(c.createdAt)} />
                    <Row k={t('cards.txs')} v={txs.filter((x) => x.cardId === c.id).length} />
                  </div>
                  {c.status !== 'cancelled' && <div className="flex gap-2 mt-4">
                    {c.status === 'shipping' ? <button onClick={() => updateCard(c.id, { status: 'active' }, me.email)} className="btn-ghost btn-sm flex-1">{t('adm.markDelivered')}</button>
                      : <button onClick={() => updateCard(c.id, { status: c.status === 'frozen' ? 'active' : 'frozen' }, me.email)} className="btn-ghost btn-sm flex-1"><Snowflake size={14} />{c.status === 'frozen' ? t('cards.unfreeze') : t('cards.freeze')}</button>}
                    {can('*') && <button onClick={() => { if (confirm(t('adm.cancelCardConfirm'))) updateCard(c.id, { status: 'cancelled' }, me.email) }} className="btn-danger btn-sm"><Ban size={14} /></button>}
                  </div>}
                </div>
              ))}
              {!cards.length && <div className="card card-pad text-sm text-ink-400">{t('cards.none')}</div>}
            </div>
          </div>
        )}
        {tab === 'fees' && <FeesTab userId={u.id} />}
        {tab === 'ledger' && <LedgerTab userId={u.id} />}
        {tab === 'fx' && <FxTab txs={fxTxs} />}
        {tab === 'alerts' && <div className="card card-pad overflow-x-auto"><table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>{t('adm.rule')}</th><th>Detail</th><th>{t('adm.severity')}</th><th>Status</th></tr></thead><tbody>{alerts.map((a) => <tr key={a.id}><td className="text-xs">{fmtDate(a.ts)}</td><td className="font-semibold">{RULES[a.rule]?.name}</td><td className="text-xs text-ink-300">{a.detail}</td><td><Status s={a.severity} /></td><td><Status s={a.status} /></td></tr>)}</tbody></table></div>}
        {tab === 'security' && (
          <div className="grid md:grid-cols-2 gap-6">
            <div className="card card-pad"><div className="font-bold mb-3">{t('sec.devices')}</div>{u.devices.map((d) => <div key={d.id} className="text-sm py-2 border-b border-white/5">{d.label} <span className="text-[11px] text-ink-400">· {d.ip} · {fmtRel(d.lastSeen)} {d.trusted && '· trusted'}</span></div>)}<Row k="2FA" v={u.twoFA ? 'ON' : 'OFF'} /><Row k={t('adm.failedLogins')} v={u.failedLogins} /></div>
            <div className="card card-pad"><div className="font-bold mb-3">{t('sec.events')}</div>{u.security.slice(0, 20).map((e) => <div key={e.id} className="text-xs py-1.5 border-b border-white/5"><b>{e.type}</b> · {e.detail} <span className="text-ink-400">· {fmtRel(e.ts)}</span></div>)}</div>
          </div>
        )}
      </div>
      {issue && <IssueCardModal userId={u.id} onClose={() => setIssue(false)} />}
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

// ---------------------------------------------------------------- Profile tabs
function DocThumb({ type }: { type: string }) {
  const id = /passport|national_id|driver_license/.test(type)
  const selfie = type === 'selfie'
  return (
    <div className="relative h-28 rounded-xl overflow-hidden border border-white/10" style={{ background: id ? 'linear-gradient(135deg,#2a3346,#1a1f2b)' : selfie ? 'radial-gradient(circle at 50% 40%,#3a4257,#151820)' : 'linear-gradient(180deg,#e9ecf2,#cfd5df)' }}>
      {id && <><div className="absolute left-3 top-3 w-14 h-[72px] rounded-md bg-gradient-to-b from-[#6fbafc55] to-[#305bf322] grid place-items-center"><ScanFace size={26} className="text-white/50" /></div>
        <div className="absolute left-20 right-3 top-4 space-y-1.5">{[70, 90, 55, 80].map((w, i) => <div key={i} className="h-1.5 rounded bg-white/20" style={{ width: `${w}%` }} />)}</div>
        <div className="absolute inset-x-3 bottom-2 font-mono text-[7px] text-white/40 tracking-widest truncate">P&lt;BRA&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</div></>}
      {selfie && <div className="absolute inset-0 grid place-items-center"><div className="size-16 rounded-full border-2 border-dashed border-brand-300/60 grid place-items-center"><ScanFace className="text-brand-300" /></div></div>}
      {!id && !selfie && <div className="absolute inset-3 space-y-1.5"><div className="h-2 w-1/3 rounded bg-[#305bf3]/50" />{[95, 80, 88, 60, 92, 70].map((w, i) => <div key={i} className="h-1 rounded bg-black/15" style={{ width: `${w}%` }} />)}<FileText size={16} className="absolute right-0 bottom-0 text-black/30" /></div>}
    </div>
  )
}

function DocsTab({ userId }: { userId: string }) {
  const { t } = useT()
  const { db } = useStaff()
  const apps = db.kyc.filter((k) => k.userId === userId)
  if (!apps.length) return <div className="card card-pad text-sm text-ink-400">{t('adm.noDocs')}</div>
  return (
    <div className="space-y-6">
      {apps.map((k) => (
        <div key={k.id} className="card card-pad">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-3"><span className="icon-bubble size-10 text-brand-300"><FileText size={18} /></span><div><div className="font-bold">{k.kind} · L{k.level} <span className="text-ink-400 font-normal text-xs">{k.id}</span></div><div className="text-xs text-ink-400">{t('adm.submitted')} {fmtDate(k.submittedAt)}{k.reviewer && ` · ${t('adm.decidedBy')} ${k.reviewer}`}</div></div></div>
            <div className="flex items-center gap-2"><Status s={k.status} /><Status s={k.riskLevel} /><span className="chip bg-white/5 text-ink-200">score {k.riskScore}</span></div>
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {k.docs.map((d) => (
              <div key={d.type + d.name} className="rounded-2xl glass p-3">
                <DocThumb type={d.type} />
                <div className="flex justify-between items-center mt-3"><div className="text-sm font-medium">{t('doc.' + d.type)}</div><Status s={d.status} /></div>
                <div className="text-[11px] text-ink-400 mb-2 truncate">{d.name}</div>
                <div className="flex flex-wrap gap-1">{Object.entries(d.checks).map(([c, ok]) => <span key={c} className={`chip ${ok ? 'bg-mint-500/10 text-mint-400' : 'bg-rose-500/12 text-rose-300'}`}>{ok ? '✓' : '✕'} {t('chk.' + c) !== 'chk.' + c ? t('chk.' + c) : c}</span>)}</div>
              </div>
            ))}
          </div>
          <div className="grid md:grid-cols-3 gap-4 mt-5">
            <div className="rounded-2xl glass p-4"><div className="text-sm font-bold mb-2">{t('kyc.liveness')}</div>{k.liveness ? <><Row k="Score" v={`${(k.liveness.score * 100).toFixed(0)}%`} /><Row k="Face match" v={`${(k.liveness.faceMatch * 100).toFixed(0)}%`} /><Row k="Anti-spoof" v={k.liveness.spoofCheck ? '✓' : '✕'} /><Row k="Status" v={<Status s={k.liveness.passed ? 'ok' : 'fail'} />} /></> : <div className="text-xs text-ink-400">—</div>}</div>
            <div className="rounded-2xl glass p-4"><div className="text-sm font-bold mb-2">{t('adm.screening')}</div><Row k={t('scr.sanctions')} v={k.screening.sanctions.length ? <span className="text-rose-300">{k.screening.sanctions.join(', ')}</span> : t('scr.clear')} /><Row k="PEP" v={k.screening.pep ? <span className="text-amber-300">PEP</span> : t('scr.clear')} /><Row k={t('scr.adverse')} v={k.screening.adverseMedia.length || t('scr.clear')} /><Row k={t('adm.lists')} v={k.screening.watchlists} /></div>
            <div className="rounded-2xl glass p-4"><div className="text-sm font-bold mb-2">{t('adm.declaredData')}</div>{Object.entries(k.data).slice(0, 8).map(([key, v]) => <Row key={key} k={key} v={<span className="truncate max-w-40 inline-block align-bottom">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>} />)}</div>
          </div>
          {!!k.riskFactors.length && <div className="flex flex-wrap gap-1.5 mt-4">{k.riskFactors.map((f) => <span key={f} className="chip bg-rose-500/12 text-rose-300">{f}</span>)}</div>}
          {k.ubos && <div className="mt-4 text-sm"><div className="font-bold mb-2">{t('kyb.ubos')}</div>{k.ubos.map((b) => <Row key={b.name} k={`${b.name} · ${b.country}${b.pep ? ' · PEP' : ''}`} v={`${b.pct}%`} />)}</div>}
        </div>
      ))}
    </div>
  )
}

function ApprovalsTab({ userId, actor, canDecide }: { userId: string; actor: string; canDecide: boolean }) {
  const { t } = useT()
  const { db } = useStaff()
  const txs = db.txs.filter((x) => x.userId === userId)
  const pending = txs.filter((x) => x.status === 'pending_review')
  const kycPending = db.kyc.filter((k) => k.userId === userId && (k.status === 'review' || k.status === 'pending' || k.status === 'info_requested'))
  const ids = new Set<string>([userId, ...txs.map((x) => x.id), ...db.cards.filter((c) => c.userId === userId).map((c) => c.id), ...db.kyc.filter((k) => k.userId === userId).map((k) => k.id), ...db.alerts.filter((a) => a.userId === userId).map((a) => a.id)])
  const history = db.audit.filter((a) => ids.has(a.target)).slice(0, 80)
  const tone = (a: string) => /APPROV|RELEASE|UNFROZEN|ISSUED|DELIVER/.test(a) ? 'text-mint-400' : /REJECT|BLOCK|FROZEN|CLOSED|SAR|REVERS|CANCEL/.test(a) ? 'text-rose-400' : 'text-brand-300'
  return (
    <div className="grid xl:grid-cols-3 gap-6">
      <div className="space-y-6">
        <div className="card card-pad">
          <div className="font-bold mb-3">{t('adm.pendingApprovals')}</div>
          {pending.map((x) => (
            <div key={x.id} className="rounded-2xl glass p-3 mb-2">
              <div className="flex justify-between text-sm"><span className="font-medium">{t('tx.' + x.type)}</span><b>{fmtMoney(x.amount, x.asset)}</b></div>
              <div className="text-[11px] text-ink-400">{x.description} · {fmtDate(x.ts)}</div>
              <div className="flex flex-wrap gap-1 mt-2">{x.risk.rules.map((r) => <span key={r} className="chip bg-amber-500/12 text-amber-300">{r}</span>)}</div>
              {canDecide && <div className="flex gap-2 mt-3"><button onClick={() => { decideTx(x.id, true, actor); toast('ok', t('adm.released')) }} className="btn-primary btn-sm flex-1"><Check size={14} />{t('adm.approve')}</button><button onClick={() => { decideTx(x.id, false, actor); toast('ok', t('st.rejected')) }} className="btn-danger btn-sm flex-1"><X size={14} />{t('adm.reject')}</button></div>}
            </div>
          ))}
          {kycPending.map((k) => <Link key={k.id} to="/admin/kyc" className="flex items-center justify-between rounded-2xl glass p-3 mb-2 text-sm"><span>{k.kind} · L{k.level}</span><span className="flex items-center gap-2"><Status s={k.status} /><ArrowRight size={14} /></span></Link>)}
          {!pending.length && !kycPending.length && <div className="text-sm text-ink-400">{t('adm.noPending')}</div>}
        </div>
        <div className="card card-pad">
          <div className="font-bold mb-3">{t('adm.kycDecisions')}</div>
          {db.kyc.filter((k) => k.userId === userId).map((k) => <div key={k.id} className="py-2 border-b border-white/[0.05] last:border-0 text-sm"><div className="flex justify-between"><span>{k.kind} · L{k.level}</span><Status s={k.status} /></div><div className="text-[11px] text-ink-400">{fmtDate(k.submittedAt)}{k.decidedAt && ` → ${fmtDate(k.decidedAt)}`} · {k.reviewer ?? 'auto'}</div>{k.notes.slice(-2).map((n, i) => <div key={i} className="text-[11px] text-ink-300 mt-1">“{n.text}” — {n.by}</div>)}</div>)}
        </div>
      </div>
      <div className="card card-pad xl:col-span-2">
        <div className="font-bold mb-4">{t('adm.decisionHistory')}</div>
        <div className="relative pl-5">
          <div className="absolute left-[7px] top-1 bottom-1 w-px bg-white/10" />
          {history.map((a) => (
            <div key={a.id} className="relative pb-4">
              <span className={`absolute -left-[18px] top-1 size-3 rounded-full border-2 border-current bg-ink-900 ${tone(a.action)}`} />
              <div className="flex flex-wrap items-center gap-2 text-sm"><b className={tone(a.action)}>{a.action}</b><span className="text-ink-400 text-xs">{fmtDate(a.ts)}</span></div>
              <div className="text-xs text-ink-300">{a.actor}{a.detail && ` · ${a.detail}`}</div>
            </div>
          ))}
          {!history.length && <div className="text-sm text-ink-400">{t('common.empty')}</div>}
        </div>
      </div>
    </div>
  )
}

function TxsTab({ txs, name }: { txs: Tx[]; name: string }) {
  const { t } = useT()
  const [type, setType] = useState('all')
  const [st, setSt] = useState('all')
  const [q, setQ] = useState('')
  const list = txs.filter((x) => (type === 'all' || x.type === type) && (st === 'all' || x.status === st) && (!q || `${x.description} ${x.id} ${x.counterparty?.name ?? ''}`.toLowerCase().includes(q.toLowerCase())))
  const types = [...new Set(txs.map((x) => x.type))]
  const exportCsv = () => {
    const rows = [['id', 'date', 'type', 'status', 'amount', 'asset', 'fee', 'usd', 'description'], ...list.map((x) => [x.id, new Date(x.ts).toISOString(), x.type, x.status, x.amount, x.asset, x.fee, x.usd.toFixed(2), `"${x.description}"`])]
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' })); a.download = `${name.replace(/\s+/g, '_')}_transactions.csv`; a.click()
  }
  const vol = list.filter((x) => x.status === 'completed').reduce((s, x) => s + x.usd, 0)
  return (
    <div className="card card-pad">
      <div className="flex flex-wrap gap-3 mb-4 items-center">
        <input className="input !w-64" placeholder={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input !w-48" value={type} onChange={(e) => setType(e.target.value)}><option value="all">{t('common.allTypes')}</option>{types.map((x) => <option key={x} value={x}>{t('tx.' + x)}</option>)}</select>
        <select className="input !w-44" value={st} onChange={(e) => setSt(e.target.value)}><option value="all">Status</option>{['completed', 'pending_review', 'blocked', 'rejected', 'reversed', 'failed'].map((x) => <option key={x} value={x}>{t('st.' + x)}</option>)}</select>
        <span className="text-xs text-ink-300 ml-auto">{list.length} · {fmtMoney(vol, 'USD')}</span>
        <button onClick={exportCsv} className="btn-ghost btn-sm"><Download size={14} />CSV</button>
      </div>
      <TxList txs={list} />
    </div>
  )
}

function FeesTab({ userId }: { userId: string }) {
  const { t } = useT()
  const { db } = useStaff()
  const paid = db.txs.filter((x) => x.userId === userId && x.fee > 0 && x.status !== 'rejected' && x.status !== 'blocked')
  const byType: Record<string, number> = {}
  paid.forEach((x) => { byType[x.type] = (byType[x.type] ?? 0) + convert(x.fee, x.feeAsset, 'USD') })
  const total = Object.values(byType).reduce((a, b) => a + b, 0)
  const iof = db.journal.filter((e) => e.lines.some((l) => l.acct.includes(`:${userId}:`)) && e.lines.some((l) => l.acct === 'L:tax:IOF')).map((e) => ({ e, v: e.lines.filter((l) => l.acct === 'L:tax:IOF').reduce((s, l) => s + l.cr - l.dr, 0), a: e.lines.find((l) => l.acct === 'L:tax:IOF')!.asset }))
  const iofTotal = iof.reduce((s, x) => s + convert(x.v, x.a, 'USD'), 0)
  const u = db.users.find((x) => x.id === userId)!
  return (
    <div className="grid xl:grid-cols-3 gap-6">
      <div className="space-y-6">
        <div className="card card-pad">
          <div className="text-xs text-ink-300">{t('adm.feesPaid')}</div>
          <div className="text-3xl font-bold mt-1">{fmtMoney(total, 'USD')}</div>
          <div className="text-xs text-ink-400 mt-1">{paid.length} {t('adm.feeEvents')}</div>
          <div className="mt-4">{Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, v]) => <div key={k} className="mb-2"><div className="flex justify-between text-xs mb-1"><span>{t('tx.' + k)}</span><span className="text-ink-300">{fmtMoney(v, 'USD')}</span></div><div className="h-1.5 rounded-full bg-white/[0.05]"><div className="h-full rounded-full bg-brand-500 shadow-[0_0_8px_#305bf3]" style={{ width: `${(v / (total || 1)) * 100}%` }} /></div></div>)}</div>
        </div>
        <div className="card card-pad">
          <div className="font-bold mb-2">{t('adm.pricingPlan')}</div>
          <Row k={t('set.plans')} v={<span className="capitalize">{u.tier}</span>} />
          <Row k="FX spread" v={`${db.fees.fxSpread[u.tier]}%`} />
          <Row k="Crypto spread" v={`${db.fees.cryptoSpread[u.tier]}%`} />
          <Row k={t('adm.weekendMarkup')} v={`${db.fees.fxWeekendMarkup}%`} />
          {u.country === 'BR' && <><Row k="IOF FX" v={`${db.fees.iof.fxPct}%`} /><Row k="IOF card intl." v={`${db.fees.iof.cardIntlPct}%`} /></>}
          <Row k={t('adm.iofCollected')} v={fmtMoney(iofTotal, 'USD')} />
        </div>
      </div>
      <div className="card card-pad xl:col-span-2 overflow-x-auto">
        <table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>{t('tx.type')}</th><th>{t('tx.desc')}</th><th>{t('common.amount')}</th><th>{t('tx.fee')}</th><th>USD</th></tr></thead>
          <tbody>
            {paid.map((x) => <tr key={x.id}><td className="text-xs text-ink-300">{fmtDate(x.ts)}</td><td>{t('tx.' + x.type)}</td><td className="text-xs max-w-64 truncate">{x.description}</td><td>{fmtMoney(x.amount, x.asset)}</td><td className="text-brand-300 font-medium">{fmtMoney(x.fee, x.feeAsset)}</td><td className="text-xs">{fmtMoney(convert(x.fee, x.feeAsset, 'USD'), 'USD')}</td></tr>)}
            {iof.map(({ e, v, a }) => <tr key={e.id}><td className="text-xs text-ink-300">{fmtDate(e.ts)}</td><td>IOF</td><td className="text-xs max-w-64 truncate">{e.memo}</td><td>—</td><td className="text-rose-300 font-medium">{fmtMoney(v, a)}</td><td className="text-xs">{fmtMoney(convert(v, a, 'USD'), 'USD')}</td></tr>)}
          </tbody>
        </table>
        {!paid.length && !iof.length && <div className="text-sm text-ink-400 py-6 text-center">{t('common.empty')}</div>}
      </div>
    </div>
  )
}

function LedgerTab({ userId }: { userId: string }) {
  const { t } = useT()
  const { db } = useStaff()
  const [open, setOpen] = useState<string | null>(null)
  const accts = Object.entries(db.balances).filter(([k]) => k.includes(`:${userId}:`)).flatMap(([k, v]) => Object.entries(v).map(([a, n]) => ({ acct: k, asset: a as Asset, bal: -(n ?? 0) }))).filter((x) => Math.abs(x.bal) > 1e-9)
  const entries = db.journal.filter((e) => e.lines.some((l) => l.acct.includes(`:${userId}:`))).slice().sort((a, b) => b.ts - a.ts)
  return (
    <div className="grid xl:grid-cols-3 gap-6">
      <div className="card card-pad">
        <div className="font-bold mb-3">{t('adm.subledger')}</div>
        {accts.map((x) => <div key={x.acct + x.asset} className="py-2 border-b border-white/[0.05] last:border-0"><div className="font-mono text-[11px] text-ink-300">{x.acct}</div><div className="flex justify-between text-sm"><span className="text-ink-400 text-xs">{x.acct.startsWith('L:hold') ? t('acct.held') : t('acct.balance')}</span><b>{fmtMoney(x.bal, x.asset)}</b></div></div>)}
        <div className="text-[11px] text-ink-400 mt-3">{t('adm.ledgerInfo')}</div>
      </div>
      <div className="card card-pad xl:col-span-2 overflow-x-auto">
        <div className="font-bold mb-3">{t('adm.journal')} · {entries.length}</div>
        <table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>Entry</th><th>Memo</th><th>Hash</th></tr></thead>
          <tbody>
            {entries.slice(0, 120).map((e) => (
              <Fragment key={e.id}>
                <tr onClick={() => setOpen(open === e.id ? null : e.id)} className="cursor-pointer"><td className="text-xs text-ink-300">{fmtDate(e.ts)}</td><td className="font-mono text-xs">{e.id}</td><td className="text-xs max-w-72 truncate">{e.memo}</td><td className="font-mono text-[10px] text-ink-400">{e.hash.slice(0, 12)}…</td></tr>
                {open === e.id && <tr key={e.id + 'l'}><td colSpan={4} className="!py-2 bg-white/[0.02]"><table className="w-full text-xs"><tbody>{e.lines.map((l, i) => <tr key={i} className={l.acct.includes(`:${userId}:`) ? 'text-brand-200' : 'text-ink-300'}><td className="font-mono py-1">{l.acct}</td><td className="text-right">{l.dr ? `Dr ${fmtMoney(l.dr, l.asset)}` : ''}</td><td className="text-right">{l.cr ? `Cr ${fmtMoney(l.cr, l.asset)}` : ''}</td></tr>)}</tbody></table></td></tr>}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function FxTab({ txs }: { txs: Tx[] }) {
  const { t } = useT()
  const vol = txs.filter((x) => x.status === 'completed').reduce((s, x) => s + x.usd, 0)
  const fees = txs.reduce((s, x) => s + convert(x.fee, x.feeAsset, 'USD'), 0)
  const pairs: Record<string, number> = {}
  txs.forEach((x) => { const k = `${x.asset}→${x.toAsset ?? x.asset}`; pairs[k] = (pairs[k] ?? 0) + x.usd })
  return (
    <div className="grid xl:grid-cols-3 gap-6">
      <div className="card card-pad">
        <Row k={t('adm.fxVolume')} v={fmtMoney(vol, 'USD')} strong /><Row k={t('adm.fxCount')} v={txs.length} /><Row k={t('adm.fxFees')} v={fmtMoney(fees, 'USD')} />
        <div className="font-bold mt-5 mb-2 text-sm">{t('adm.topPairs')}</div>
        {Object.entries(pairs).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => <Row key={k} k={k} v={fmtMoney(v, 'USD', { compact: true })} />)}
      </div>
      <div className="card card-pad xl:col-span-2 overflow-x-auto">
        <table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>{t('tx.type')}</th><th>{t('fx.youSell')}</th><th /><th>{t('fx.youGet')}</th><th>{t('fx.rate')}</th><th>{t('tx.fee')}</th><th>Status</th></tr></thead>
          <tbody>{txs.map((x) => <tr key={x.id}><td className="text-xs text-ink-300">{fmtDate(x.ts)}</td><td className="text-xs">{t('tx.' + x.type)}</td><td>{fmtMoney(x.amount, x.asset)}</td><td><ArrowRight size={14} className="text-ink-400" /></td><td className="text-brand-300">{x.toAmount !== undefined && x.toAsset ? fmtMoney(x.toAmount, x.toAsset) : '—'}</td><td className="text-xs font-mono">{x.rate ? x.rate.toPrecision(6) : '—'}</td><td className="text-xs">{fmtMoney(x.fee, x.feeAsset)}</td><td><Status s={x.status} /></td></tr>)}</tbody>
        </table>
        {!txs.length && <div className="text-sm text-ink-400 py-6 text-center">{t('common.empty')}</div>}
      </div>
    </div>
  )
}
