import { useMemo, useState } from 'react'
import { LifeBuoy, Search, Plus, Send, ShieldAlert, Undo2, CreditCard, ChevronDown, Bot, Headphones, Star, MessageSquare, Phone, Mail } from 'lucide-react'
import { useMe } from './AppLayout'
import { useT, fmtRel, fmtMoney, fmtDate } from '../../lib/i18n'
import { PageHeader, Modal, Field, Status, toast, Tabs } from '../../components/ui'
import { mutate, audit } from '../../lib/store'
import { createTicket, botReply, addMessage, updateTicket } from '../../lib/support'
import { jurisdictionOf } from '../../lib/jurisdictions'
import type { Ticket } from '../../lib/types'

const CATS: Ticket['category'][] = ['card', 'transfer', 'pix_med', 'dispute', 'crypto', 'kyc', 'fraud', 'account', 'pos', 'other']
const FAQ = ['faq.1', 'faq.2', 'faq.3', 'faq.4', 'faq.5', 'faq.6', 'faq.7', 'faq.8', 'faq.9', 'faq.10']

export default function Support() {
  const { t } = useT()
  const { me, db } = useMe()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [newT, setNewT] = useState<{ cat: Ticket['category']; txId?: string } | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [tab, setTab] = useState<'help' | 'tickets'>('help')
  const tickets = db.tickets.filter((x) => x.userId === me.id)
  const faqs = FAQ.filter((k) => !q || (t(k + '.q') + t(k + '.a')).toLowerCase().includes(q.toLowerCase()))
  const jur = jurisdictionOf(me.country)
  const reportFraud = () => {
    if (!confirm(t('sup.fraudConfirm'))) return
    mutate((d) => {
      d.cards = d.cards.map((c) => (c.userId === me.id && c.status === 'active' ? { ...c, status: 'frozen' } : c))
      const tk = createTicket(d, me.id, { subject: t('sup.fraudSubject'), category: 'fraud', text: t('sup.fraudText') }, Date.now(), t('bot.fraud'))
      audit(d, me.email, 'FRAUD_SELF_REPORT', tk.id, 'all cards frozen')
    })
    toast('ok', t('sup.fraudDone'))
    setTab('tickets')
  }
  const selected = tickets.find((x) => x.id === sel)
  return (
    <div className="fade-up">
      <PageHeader title={t('nav.support')} sub={t('sup.sub')} right={<Tabs value={tab} onChange={setTab} items={[{ v: 'help', label: t('sup.help') }, { v: 'tickets', label: `${t('sup.tickets')} (${tickets.length})` }]} />} />
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <button onClick={reportFraud} className="card card-pad text-left hover:border-rose-500/40 transition cursor-pointer"><ShieldAlert className="text-rose-300" /><div className="font-bold mt-3">{t('sup.qa.fraud')}</div><div className="text-xs text-ink-400 mt-1">{t('sup.qa.fraud.d')}</div></button>
        {jur === 'BR' && <button onClick={() => setNewT({ cat: 'pix_med' })} className="card card-pad text-left hover:border-brand-500/40 transition cursor-pointer"><Undo2 className="text-brand-300" /><div className="font-bold mt-3">{t('sup.qa.med')}</div><div className="text-xs text-ink-400 mt-1">{t('sup.qa.med.d')}</div></button>}
        <button onClick={() => setNewT({ cat: 'dispute' })} className="card card-pad text-left hover:border-brand-500/40 transition cursor-pointer"><CreditCard className="text-brand-300" /><div className="font-bold mt-3">{t('sup.qa.dispute')}</div><div className="text-xs text-ink-400 mt-1">{t(jur === 'US' ? 'sup.qa.dispute.us' : jur === 'EU' || jur === 'DE' ? 'sup.qa.dispute.eu' : jur === 'GB' ? 'sup.qa.dispute.uk' : 'sup.qa.dispute.d')}</div></button>
        <button onClick={() => setNewT({ cat: 'other' })} className="card card-pad text-left hover:border-brand-500/40 transition cursor-pointer"><MessageSquare className="text-mint-400" /><div className="font-bold mt-3">{t('sup.qa.chat')}</div><div className="text-xs text-ink-400 mt-1">{t('sup.qa.chat.d')}</div></button>
      </div>
      {tab === 'help' ? (
        <div className="grid xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 card card-pad">
            <div className="relative mb-4"><Search size={16} className="absolute left-4 top-4 text-ink-400" /><input className="input pl-10" placeholder={t('sup.searchHelp')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
            {faqs.map((k) => (
              <div key={k} className="border-b border-white/5">
                <button onClick={() => setOpen(open === k ? null : k)} className="w-full flex items-center justify-between py-4 text-left text-sm font-semibold cursor-pointer">{t(k + '.q')}<ChevronDown size={16} className={`transition ${open === k ? 'rotate-180' : ''}`} /></button>
                {open === k && <div className="pb-4 text-sm text-ink-300 leading-relaxed">{t(k + '.a')}</div>}
              </div>
            ))}
          </div>
          <div className="space-y-6">
            <div className="card card-pad">
              <div className="font-bold mb-3 flex items-center gap-2"><Headphones size={18} className="text-brand-300" />{t('sup.contact')}</div>
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-3 rounded-xl bg-ink-900 p-3"><MessageSquare size={16} className="text-mint-400" /><div><div className="font-semibold">{t('sup.chat247')}</div><div className="text-[11px] text-ink-400">{t('sup.chatSla')}</div></div></div>
                <div className="flex items-center gap-3 rounded-xl bg-ink-900 p-3"><Phone size={16} className="text-mint-400" /><div><div className="font-semibold">{jur === 'BR' ? '0800 000 0000 · SAC' : jur === 'US' ? '+1 (800) 000-0000' : jur === 'GB' ? '+44 800 000 0000' : jur === 'DE' ? '+49 800 000 0000' : '+351 800 000 000'}</div><div className="text-[11px] text-ink-400">{t('sup.phoneInfo')}</div></div></div>
                <div className="flex items-center gap-3 rounded-xl bg-ink-900 p-3"><Mail size={16} className="text-mint-400" /><div><div className="font-semibold">{jur === 'BR' ? 'ouvidoria@veltra.one' : 'complaints@veltra.one'}</div><div className="text-[11px] text-ink-400">{t(jur === 'BR' ? 'sup.ombudsman.br' : jur === 'US' ? 'sup.ombudsman.us' : jur === 'GB' ? 'sup.ombudsman.uk' : jur === 'DE' ? 'sup.ombudsman.de' : 'sup.ombudsman.eu')}</div></div></div>
              </div>
            </div>
            <div className="card card-pad text-xs text-ink-300">{t('sup.phishing', { c: me.antiPhishing ?? '—' })}</div>
          </div>
        </div>
      ) : (
        <div className="grid xl:grid-cols-5 gap-6">
          <div className="xl:col-span-2 card p-2">
            <button onClick={() => setNewT({ cat: 'other' })} className="btn-primary w-full mb-2"><Plus size={16} />{t('sup.new')}</button>
            {tickets.length === 0 && <div className="text-sm text-ink-400 text-center py-8">{t('common.empty')}</div>}
            {tickets.map((x) => (
              <button key={x.id} onClick={() => setSel(x.id)} className={`w-full text-left rounded-2xl p-3 cursor-pointer ${sel === x.id ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}`}>
                <div className="flex justify-between gap-2"><div className="text-sm font-semibold truncate">{x.subject}</div><Status s={x.status} /></div>
                <div className="text-[11px] text-ink-400">{x.id} · {t('sup.cat.' + x.category)} · {fmtRel(x.updatedAt)}</div>
              </button>
            ))}
          </div>
          <div className="xl:col-span-3">{selected ? <Thread tk={selected} /> : <div className="card card-pad text-center text-ink-400 py-16"><LifeBuoy className="mx-auto mb-3" />{t('sup.pick')}</div>}</div>
        </div>
      )}
      {newT && <NewTicket initial={newT} onClose={() => setNewT(null)} onCreated={(id) => { setSel(id); setTab('tickets') }} />}
    </div>
  )
}

function Thread({ tk }: { tk: Ticket }) {
  const { t } = useT()
  const { me, db } = useMe()
  const [text, setText] = useState('')
  const tx = tk.txId ? db.txs.find((x) => x.id === tk.txId) : undefined
  const send = () => {
    if (!text.trim()) return
    addMessage(tk.id, { ts: Date.now(), from: 'customer', author: me.name, text }, { status: 'pending_agent' })
    setText('')
  }
  const closed = tk.status === 'resolved' || tk.status === 'closed'
  return (
    <div className="card card-pad flex flex-col h-[70vh]">
      <div className="flex justify-between items-start gap-3 pb-3 border-b border-white/5">
        <div><div className="font-bold">{tk.subject}</div><div className="text-[11px] text-ink-400">{tk.id} · {t('sup.cat.' + tk.category)} · {t('sup.prio.' + tk.priority)} · SLA {fmtDate(tk.slaDue)}</div></div>
        <Status s={tk.status} />
      </div>
      {tx && <div className="mt-3 rounded-xl bg-ink-900 px-3 py-2 text-xs flex justify-between"><span>{tx.description}</span><b>{fmtMoney(tx.amount, tx.asset)}</b></div>}
      <div className="flex-1 overflow-y-auto py-4 space-y-3">
        {tk.messages.filter((m) => !m.internal).map((m, i) => (
          <div key={i} className={`flex ${m.from === 'customer' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${m.from === 'customer' ? 'bg-brand-500 text-white rounded-br-md' : m.from === 'system' ? 'bg-ink-700 text-ink-200 text-xs' : 'bg-ink-900 border border-white/5 rounded-bl-md'}`}>
              {m.from !== 'customer' && <div className="text-[10px] font-bold mb-1 flex items-center gap-1 text-ink-300">{m.from === 'bot' ? <Bot size={11} /> : <Headphones size={11} />}{m.author}</div>}
              <div className="whitespace-pre-wrap">{m.text.startsWith('bot.') || m.text.startsWith('macro.') ? t(m.text) : m.text}</div>
              <div className="text-[10px] opacity-60 mt-1 text-right">{fmtRel(m.ts)}</div>
            </div>
          </div>
        ))}
      </div>
      {closed ? (
        <div className="border-t border-white/5 pt-4 text-center">
          <div className="text-sm mb-2">{t('sup.rate')}</div>
          <div className="flex justify-center gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => updateTicket(tk.id, { csat: n }, me.email, 'CSAT')} className="cursor-pointer"><Star size={24} className={(tk.csat ?? 0) >= n ? 'fill-amber-300 text-amber-300' : 'text-ink-500'} /></button>)}</div>
        </div>
      ) : (
        <div className="flex gap-2 border-t border-white/5 pt-4"><input className="input" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder={t('sup.typeMsg')} /><button onClick={send} className="btn-primary !px-4"><Send size={16} /></button></div>
      )}
    </div>
  )
}

function NewTicket({ initial, onClose, onCreated }: { initial: { cat: Ticket['category']; txId?: string }; onClose: () => void; onCreated: (id: string) => void }) {
  const { t } = useT()
  const { me, db } = useMe()
  const [cat, setCat] = useState<Ticket['category']>(initial.cat)
  const [subject, setSubject] = useState(initial.cat === 'other' ? '' : t('sup.cat.' + initial.cat))
  const [text, setText] = useState('')
  const [txId, setTxId] = useState(initial.txId ?? '')
  const eligible = useMemo(() => db.txs.filter((x) => x.userId === me.id && (cat === 'pix_med' ? x.rail === 'PIX' && x.type === 'transfer_out' : cat === 'dispute' ? x.type === 'card' : true)).slice(0, 30), [db.txs, me.id, cat])
  const needTx = cat === 'pix_med' || cat === 'dispute'
  const create = () => {
    const id = mutate((d) => createTicket(d, me.id, { subject, category: cat, text, txId: txId || undefined }, Date.now(), botReply(cat)).id)
    toast('ok', t('sup.created'), id)
    onCreated(id)
    onClose()
  }
  return (
    <Modal open onClose={onClose} title={t('sup.new')}>
      <div className="space-y-4">
        <Field label={t('sup.category')}><select className="input" value={cat} onChange={(e) => setCat(e.target.value as any)}>{CATS.map((c) => <option key={c} value={c}>{t('sup.cat.' + c)}</option>)}</select></Field>
        {(needTx || cat === 'transfer' || cat === 'card' || cat === 'crypto') && (
          <Field label={t('sup.relatedTx')}><select className="input" value={txId} onChange={(e) => setTxId(e.target.value)}><option value="">—</option>{eligible.map((x) => <option key={x.id} value={x.id}>{fmtDate(x.ts, false)} · {x.merchant ?? x.counterparty?.name ?? x.description} · {fmtMoney(x.amount, x.asset)}</option>)}</select></Field>
        )}
        {cat === 'pix_med' && <div className="text-[11px] text-ink-300 rounded-xl bg-ink-900 p-3">{t('sup.medInfo')}</div>}
        {cat === 'dispute' && <div className="text-[11px] text-ink-300 rounded-xl bg-ink-900 p-3">{t('sup.disputeInfo')}</div>}
        <Field label={t('sup.subject')}><input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
        <Field label={t('sup.describe')}><textarea className="input !h-28 py-3" value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <button disabled={subject.length < 3 || text.length < 5 || (needTx && !txId)} onClick={create} className="btn-primary w-full">{t('sup.send')}</button>
      </div>
    </Modal>
  )
}
