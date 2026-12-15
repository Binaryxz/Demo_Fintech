import type { DB, Ticket, TicketMsg } from './types'
import { audit, mutate, uid } from './store'
import { jurisdictionOf } from './jurisdictions'

export const SLA_HOURS: Record<Ticket['priority'], number> = { urgent: 1, high: 4, normal: 24, low: 72 }
export const CATEGORY_PRIORITY: Record<Ticket['category'], Ticket['priority']> = { fraud: 'urgent', pix_med: 'high', dispute: 'high', card: 'normal', transfer: 'normal', crypto: 'normal', kyc: 'normal', account: 'normal', pos: 'normal', other: 'low' }

const BOT: Record<Ticket['category'], string> = {
  fraud: 'bot.fraud', pix_med: 'bot.med', dispute: 'bot.dispute', card: 'bot.card', transfer: 'bot.transfer',
  crypto: 'bot.crypto', kyc: 'bot.kyc', account: 'bot.account', pos: 'bot.pos', other: 'bot.other',
}

export function botReply(category: Ticket['category']) { return BOT[category] }

export function createTicket(d: DB, userId: string, data: { subject: string; category: Ticket['category']; text: string; txId?: string; channel?: Ticket['channel'] }, ts = Date.now(), botText?: string) {
  const priority = CATEGORY_PRIORITY[data.category]
  const msgs: TicketMsg[] = [{ ts, from: 'customer', author: d.users.find((u) => u.id === userId)?.name ?? 'Customer', text: data.text }]
  if (botText) msgs.push({ ts: ts + 1000, from: 'bot', author: 'Veltra Assistant', text: botText })
  const tk: Ticket = { id: 'TCK-' + String(10000 + d.tickets.length + Math.floor(Math.random() * 900)), userId, subject: data.subject, category: data.category, priority, status: 'pending_agent', channel: data.channel ?? 'app', createdAt: ts, updatedAt: ts, slaDue: ts + SLA_HOURS[priority] * 3600_000, txId: data.txId, messages: msgs, tags: [] }
  d.tickets.unshift(tk)
  // regulatory side effects
  const u = d.users.find((x) => x.id === userId)
  const tx = data.txId ? d.txs.find((x) => x.id === data.txId) : undefined
  if (data.category === 'pix_med' && tx) d.reports.unshift({ id: uid('rpt'), ts, type: 'BCB_MED', jurisdiction: 'BR', userId, txId: tx.id, amountUSD: tx.usd, status: 'draft', narrative: `Solicitação MED: PIX ${tx.id} de ${tx.amount} ${tx.asset} para ${tx.counterparty?.name ?? ''} contestado por suspeita de fraude/golpe. Ticket ${tk.id}.` })
  if (data.category === 'fraud' || data.category === 'pix_med') d.alerts.unshift({ id: uid('alr'), ts, userId, txId: data.txId, rule: 'FRAUD_REPORT', severity: 'high', status: 'open', score: 70, detail: `Customer fraud report via support (${tk.id})`, notes: [] })
  audit(d, u?.email ?? userId, 'TICKET_CREATED', tk.id, `${data.category} · ${u ? jurisdictionOf(u.country) : ''}`)
  return tk
}

export function addMessage(ticketId: string, msg: TicketMsg, patch: Partial<Ticket> = {}) {
  mutate((d) => {
    d.tickets = d.tickets.map((t) => (t.id === ticketId ? { ...t, ...patch, messages: [...t.messages, msg], updatedAt: msg.ts } : t))
  })
}

export function updateTicket(ticketId: string, patch: Partial<Ticket>, actor: string, action = 'TICKET_UPDATED') {
  mutate((d) => {
    d.tickets = d.tickets.map((t) => (t.id === ticketId ? { ...t, ...patch, updatedAt: Date.now() } : t))
    audit(d, actor, action, ticketId, JSON.stringify(patch).slice(0, 120))
  })
}

export const MACROS = [
  { k: 'macro.greet', tags: ['all'] },
  { k: 'macro.verify', tags: ['all'] },
  { k: 'macro.cardFrozen', tags: ['card', 'fraud'] },
  { k: 'macro.medOpened', tags: ['pix_med'] },
  { k: 'macro.regE', tags: ['dispute'] },
  { k: 'macro.kycDocs', tags: ['kyc'] },
  { k: 'macro.cryptoConf', tags: ['crypto'] },
  { k: 'macro.close', tags: ['all'] },
]
