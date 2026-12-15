import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Send, UserCheck, Snowflake, ShieldAlert, Lock, Bot, Headphones, Clock, Star, Inbox, AlertTriangle } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtRel, fmtMoney, fmtDate } from '../../lib/i18n'
import { PageHeader, Status, Stat, toast, Row, Toggle } from '../../components/ui'
import { addMessage, updateTicket, MACROS } from '../../lib/support'
import { audit, mutate, uid, userAssets } from '../../lib/store'
import { jurisdictionOf } from '../../lib/jurisdictions'
import { convert } from '../../lib/rates'
import type { Ticket } from '../../lib/types'

export default function SupportDesk() {
  const { t } = useT()
  const { db, me } = useStaff()
  const [status, setStatus] = useState('active')
  const [prio, setPrio] = useState('')
  const [mine, setMine] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const [, tick] = useState(0)
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(i) }, [])
  const list = useMemo(() => db.tickets.filter((x) => (status === 'active' ? !['resolved', 'closed'].includes(x.status) : !status || x.status === status) && (!prio || x.priority === prio) && (!mine || x.assignee === me.name)).sort((a, b) => a.slaDue - b.slaDue), [db.tickets, status, prio, mine, me.name])
  const active = db.tickets.filter((x) => !['resolved', 'closed'].includes(x.status))
  const breached = active.filter((x) => x.slaDue < Date.now())
  const rated = db.tickets.filter((x) => x.csat)
  const csat = rated.reduce((s, x) => s + (x.csat ?? 0), 0) / (rated.length || 1)
  const frt = db.tickets.map((x) => { const a = x.messages.find((m) => m.from === 'agent'); return a ? (a.ts - x.createdAt) / 60000 : null }).filter((x): x is number => x !== null)
  const tk = db.tickets.find((x) => x.id === sel) ?? list[0]
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.support')} sub={t('adm.supportSub')} />
      <div className="grid sm:grid-cols-4 gap-4 mb-6">
        <Stat label={t('adm.openTickets')} value={active.length} icon={<Inbox size={18} />} />
        <Stat label={t('adm.slaBreached')} value={breached.length} icon={<AlertTriangle size={18} />} tone="rose" />
        <Stat label={t('adm.frt')} value={frt.length ? `${Math.round(frt.reduce((a, b) => a + b, 0) / frt.length)} min` : '—'} icon={<Clock size={18} />} tone="amber" />
        <Stat label="CSAT" value={rated.length ? `${csat.toFixed(1)} / 5` : '—'} icon={<Star size={18} />} tone="mint" />
      </div>
      <div className="grid xl:grid-cols-5 gap-6">
        <div className="xl:col-span-2 card p-3">
          <div className="flex flex-wrap gap-2 mb-3">
            <select className="input !h-9 !w-auto !text-xs" value={status} onChange={(e) => setStatus(e.target.value)}><option value="active">{t('adm.activeCases')}</option><option value="">{t('common.all')}</option>{['pending_agent', 'pending_customer', 'open', 'resolved', 'closed'].map((s) => <option key={s} value={s}>{t('st.' + s)}</option>)}</select>
            <select className="input !h-9 !w-auto !text-xs" value={prio} onChange={(e) => setPrio(e.target.value)}><option value="">{t('sup.priority')}</option>{['urgent', 'high', 'normal', 'low'].map((p) => <option key={p} value={p}>{t('sup.prio.' + p)}</option>)}</select>
            <label className="flex items-center gap-2 text-xs"><Toggle on={mine} onChange={setMine} />{t('adm.mine')}</label>
          </div>
          <div className="max-h-[64vh] overflow-y-auto">
            {list.map((x) => {
              const u = db.users.find((y) => y.id === x.userId)
              const late = x.slaDue < Date.now() && !['resolved', 'closed'].includes(x.status)
              return (
                <button key={x.id} onClick={() => setSel(x.id)} className={`w-full text-left rounded-2xl p-3 cursor-pointer ${tk?.id === x.id ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}`}>
                  <div className="flex justify-between gap-2"><div className="text-sm font-semibold truncate">{x.subject}</div><span className={`chip ${x.priority === 'urgent' ? 'bg-rose-500/15 text-rose-300' : x.priority === 'high' ? 'bg-orange-500/15 text-orange-300' : 'bg-ink-700 text-ink-200'}`}>{t('sup.prio.' + x.priority)}</span></div>
                  <div className="text-[11px] text-ink-400 flex justify-between mt-0.5"><span>{x.id} · {u?.name} · {jurisdictionOf(u?.country ?? '')}</span><span className={late ? 'text-rose-300 font-bold' : ''}>SLA {fmtRel(x.slaDue)}</span></div>
                  <div className="mt-1"><Status s={x.status} /></div>
                </button>
              )
            })}
            {list.length === 0 && <div className="text-sm text-ink-400 text-center py-10">{t('common.empty')}</div>}
          </div>
        </div>
        <div className="xl:col-span-3">{tk && <Agent tk={tk} />}</div>
      </div>
    </div>
  )
}

function Agent({ tk }: { tk: Ticket }) {
  const { t } = useT()
  const { db, me, can } = useStaff()
  const [text, setText] = useState('')
  const [internal, setInternal] = useState(false)
  const u = db.users.find((x) => x.id === tk.userId)!
  const tx = tk.txId ? db.txs.find((x) => x.id === tk.txId) : undefined
  const bal = userAssets(db, u.id).reduce((s, a) => s + convert(a.amount, a.asset, 'USD'), 0)
  const verified = tk.tags.includes('verified')
  const send = (msg = text) => {
    if (!msg.trim()) return
    addMessage(tk.id, { ts: Date.now(), from: 'agent', author: me.name, text: msg, internal }, internal ? {} : { status: 'pending_customer', assignee: tk.assignee ?? me.name })
    mutate((d) => audit(d, me.email, internal ? 'TICKET_NOTE' : 'TICKET_REPLY', tk.id))
    setText('')
  }
  const freezeCards = () => {
    mutate((d) => { d.cards = d.cards.map((c) => (c.userId === u.id && c.status === 'active' ? { ...c, status: 'frozen' } : c)); audit(d, me.email, 'SUPPORT_FREEZE_CARDS', u.id, tk.id) })
    addMessage(tk.id, { ts: Date.now(), from: 'system', author: 'System', text: t('adm.sysCardsFrozen') })
    toast('ok', t('adm.sysCardsFrozen'))
  }
  const escalate = () => {
    mutate((d) => { d.alerts.unshift({ id: uid('alr'), ts: Date.now(), userId: u.id, txId: tk.txId, rule: 'FRAUD_REPORT', severity: 'high', status: 'escalated', score: 75, detail: `Escalated from support ${tk.id}: ${tk.subject}`, notes: [{ ts: Date.now(), by: me.name, text: 'Escalated by support' }] }); audit(d, me.email, 'TICKET_ESCALATED_COMPLIANCE', tk.id) })
    updateTicket(tk.id, { tags: [...tk.tags, 'compliance'], priority: 'urgent' }, me.email)
    toast('ok', t('adm.escalated'))
  }
  return (
    <div className="space-y-4">
      <div className="card card-pad">
        <div className="flex justify-between items-start gap-3 flex-wrap">
          <div><div className="font-bold text-lg">{tk.subject}</div><div className="text-[11px] text-ink-400">{tk.id} · {t('sup.cat.' + tk.category)} · {tk.channel} · {fmtDate(tk.createdAt)} · {t('adm.assignee')}: {tk.assignee ?? '—'}</div></div>
          <div className="flex gap-2 flex-wrap">
            <select className="input !h-9 !w-auto !text-xs" value={tk.status} onChange={(e) => updateTicket(tk.id, { status: e.target.value as any }, me.email, 'TICKET_STATUS')}>{['open', 'pending_agent', 'pending_customer', 'resolved', 'closed'].map((s) => <option key={s} value={s}>{t('st.' + s)}</option>)}</select>
            <select className="input !h-9 !w-auto !text-xs" value={tk.priority} onChange={(e) => updateTicket(tk.id, { priority: e.target.value as any }, me.email, 'TICKET_PRIORITY')}>{['urgent', 'high', 'normal', 'low'].map((p) => <option key={p} value={p}>{t('sup.prio.' + p)}</option>)}</select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          <button onClick={() => updateTicket(tk.id, { assignee: me.name }, me.email, 'TICKET_ASSIGNED')} className="btn-ghost btn-sm"><UserCheck size={14} />{t('adm.assignMe')}</button>
          <button onClick={() => updateTicket(tk.id, { tags: verified ? tk.tags : [...tk.tags, 'verified'] }, me.email, 'CALLER_VERIFIED')} className={`btn-sm ${verified ? 'btn-mint' : 'btn-ghost'}`}><Lock size={14} />{verified ? t('adm.idVerified') : t('adm.verifyId')}</button>
          <button disabled={!verified} onClick={freezeCards} className="btn-ghost btn-sm"><Snowflake size={14} />{t('adm.freezeCards')}</button>
          <button onClick={escalate} className="btn-danger btn-sm"><ShieldAlert size={14} />{t('adm.escalateCompliance')}</button>
        </div>
        {!verified && <div className="text-[11px] text-amber-300 mt-2">{t('adm.verifyFirst')}</div>}
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="md:col-span-2 card card-pad flex flex-col h-[52vh]">
          <div className="flex-1 overflow-y-auto space-y-3">
            {tk.messages.map((m, i) => (
              <div key={i} className={`flex ${m.from === 'agent' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.internal ? 'bg-amber-500/10 border border-amber-500/30 text-amber-100' : m.from === 'agent' ? 'bg-brand-500 text-white' : m.from === 'system' ? 'bg-ink-700 text-xs' : 'bg-ink-900 border border-white/5'}`}>
                  <div className="text-[10px] font-bold mb-1 opacity-80 flex items-center gap-1">{m.from === 'bot' ? <Bot size={11} /> : m.from === 'agent' ? <Headphones size={11} /> : null}{m.author}{m.internal && ' · ' + t('adm.internal')}</div>
                  <div className="whitespace-pre-wrap">{m.text.startsWith('bot.') || m.text.startsWith('macro.') ? t(m.text) : m.text}</div>
                  <div className="text-[10px] opacity-60 mt-1 text-right">{fmtRel(m.ts)}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 pt-3 border-t border-white/5">{MACROS.filter((m) => m.tags.includes('all') || m.tags.includes(tk.category)).map((m) => <button key={m.k} onClick={() => setText(t(m.k).replace('{n}', u.name.split(' ')[0]).replace('{a}', me.name.split(' ')[0]))} className="chip bg-ink-700 text-ink-200 !py-1 cursor-pointer">{t(m.k + '.t')}</button>)}</div>
          <div className="flex gap-2 pt-3 items-center">
            <label className="text-[11px] flex items-center gap-1.5 shrink-0"><Toggle on={internal} onChange={setInternal} />{t('adm.internal')}</label>
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder={internal ? t('adm.internalPh') : t('sup.typeMsg')} />
            <button onClick={() => send()} className="btn-primary !px-4"><Send size={16} /></button>
          </div>
        </div>
        <div className="card card-pad text-sm">
          <div className="font-bold mb-2">{t('adm.customer')}</div>
          {can('users') ? <Link to={`/admin/users/${u.id}`} className="text-brand-300 font-semibold">{u.name}</Link> : <b>{u.name}</b>}
          <div className="text-[11px] text-ink-400 mb-2">{verified ? u.email : u.email.replace(/^(.{2}).*(@.*)$/, '$1•••$2')}</div>
          <Row k="KYC" v={<Status s={u.kycStatus} />} /><Row k="Status" v={<Status s={u.status} />} /><Row k="Risk" v={<Status s={u.riskLevel} />} /><Row k={t('adm.jurisdiction')} v={jurisdictionOf(u.country)} /><Row k={t('set.plans')} v={<span className="capitalize">{u.tier}</span>} />
          <Row k={t('acct.balance')} v={verified ? fmtMoney(bal, 'USD') : '••••'} />
          <Row k={t('sup.tickets')} v={db.tickets.filter((x) => x.userId === u.id).length} />
          {tx && <div className="mt-3 rounded-xl bg-ink-900 p-3 text-xs"><div className="font-semibold mb-1">{t('sup.relatedTx')}</div>{tx.description}<div className="flex justify-between mt-1"><b>{fmtMoney(tx.amount, tx.asset)}</b><Status s={tx.status} /></div><div className="text-ink-400 mt-1">{fmtDate(tx.ts)} · {tx.rail ?? tx.network}</div></div>}
          {tk.csat && <div className="mt-3 text-xs">CSAT: {'★'.repeat(tk.csat)}</div>}
        </div>
      </div>
    </div>
  )
}
