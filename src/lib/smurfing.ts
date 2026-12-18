// Smurfing detection: network analysis over the transaction graph.
//  - fan-in:      one account receives many sub-threshold payments from distinct senders
//  - fan-out:     one account splits funds into many sub-threshold payments to distinct beneficiaries
//  - convergence: several of our customers pay sub-threshold amounts to the same external beneficiary (mule ring)
import type { DB, Tx, Alert } from './types'
import { uid, audit } from './store'
import { sarTypeFor, jurisdictionOf } from './jurisdictions'

export type SmurfKind = 'fan_in' | 'fan_out' | 'convergence'
export interface SmurfParty { key: string; name: string; userId?: string; usd: number; count: number }
export interface SmurfCluster {
  id: string
  kind: SmurfKind
  /** customer at the centre (fan-in / fan-out) */
  userId?: string
  hub: string
  parties: SmurfParty[]
  txIds: string[]
  totalUSD: number
  count: number
  from: number
  to: number
  avgTicket: number
  maxTicket: number
  /** coefficient of variation of ticket sizes (low = uniform = scripted) */
  cv: number
  score: number
  reasons: string[]
}

export interface SmurfParams { windowH: number; minParties: number; maxUSD: number; aggUSD: number }
export const paramsFrom = (d: DB): SmurfParams => ({ windowH: d.rules.smurfWindowH, minParties: d.rules.smurfMinParties, maxUSD: d.rules.smurfMaxUSD, aggUSD: d.rules.smurfAggUSD })

/** attempts that were held or blocked are red flags too */
const live = (t: Tx) => t.status === 'completed' || t.status === 'pending_review' || t.status === 'blocked'

function bestWindow(txs: Tx[], key: (t: Tx) => string, p: SmurfParams) {
  const s = [...txs].sort((a, b) => a.ts - b.ts)
  let best: Tx[] = []
  let bestParties = 0
  for (let i = 0; i < s.length; i++) {
    const win = s.filter((t) => t.ts >= s[i].ts && t.ts <= s[i].ts + p.windowH * 3600_000)
    const parties = new Set(win.map(key)).size
    if (parties > bestParties || (parties === bestParties && win.length > best.length)) { best = win; bestParties = parties }
  }
  return best
}

function build(d: DB, kind: SmurfKind, hub: string, win: Tx[], key: (t: Tx) => string, name: (t: Tx) => string, p: SmurfParams, userId?: string, partyUser?: (t: Tx) => string | undefined): SmurfCluster | null {
  const map = new Map<string, SmurfParty>()
  for (const t of win) {
    const k = key(t)
    const cur = map.get(k) ?? { key: k, name: name(t), userId: partyUser?.(t), usd: 0, count: 0 }
    cur.usd += t.usd; cur.count++
    map.set(k, cur)
  }
  const parties = [...map.values()].sort((a, b) => b.usd - a.usd)
  const minParties = kind === 'convergence' ? Math.max(3, p.minParties - 2) : p.minParties
  const totalUSD = win.reduce((s, t) => s + t.usd, 0)
  if (parties.length < minParties || totalUSD < (kind === 'convergence' ? p.aggUSD / 2 : p.aggUSD)) return null
  const tickets = win.map((t) => t.usd)
  const avg = totalUSD / tickets.length
  const sd = Math.sqrt(tickets.reduce((s, x) => s + (x - avg) ** 2, 0) / tickets.length)
  const cv = avg ? sd / avg : 0
  const maxTicket = Math.max(...tickets)
  const reasons: string[] = []
  let score = 35
  score += Math.min(25, (parties.length - minParties + 1) * 4); reasons.push(`${parties.length} distinct counterparties in ${p.windowH}h`)
  score += Math.min(15, (totalUSD / p.aggUSD) * 5); reasons.push(`Aggregate USD ${Math.round(totalUSD).toLocaleString()} (each ≤ USD ${p.maxUSD.toLocaleString()})`)
  if (cv < 0.12) { score += 12; reasons.push(`Uniform ticket sizes (CV ${cv.toFixed(2)})`) }
  if (maxTicket / p.maxUSD > 0.3 && avg / maxTicket > 0.85) { score += 6; reasons.push('Amounts clustered just below a round figure') }
  const span = (win[win.length - 1].ts - win[0].ts) / 3600_000
  if (span < 12) { score += 7; reasons.push(`Burst: all within ${Math.max(1, Math.round(span))}h`) }
  if (kind === 'fan_in' && userId) {
    const out = d.txs.filter((t) => t.userId === userId && ['transfer_out', 'crypto_send', 'withdrawal', 'offramp'].includes(t.type) && t.ts >= win[0].ts && t.ts <= win[win.length - 1].ts + 48 * 3600_000).reduce((s, t) => s + t.usd, 0)
    if (out > totalUSD * 0.6) { score += 15; reasons.push('Funds moved out shortly after (layering)') }
  }
  if (kind === 'convergence') { score += 8; reasons.push('Same external beneficiary shared by unrelated customers (mule ring)') }
  return {
    id: `${kind}:${hub}`, kind, userId, hub, parties, txIds: win.map((t) => t.id), totalUSD, count: win.length,
    from: win[0].ts, to: win[win.length - 1].ts, avgTicket: avg, maxTicket, cv, score: Math.min(100, Math.round(score)), reasons,
  }
}

export function detectSmurfing(d: DB, p: SmurfParams = paramsFrom(d), sinceDays = 30): SmurfCluster[] {
  const since = Date.now() - sinceDays * 86_400_000
  const recent = d.txs.filter((t) => t.ts >= since && live(t) && t.usd <= p.maxUSD)
  const out: SmurfCluster[] = []
  const byUser = new Map<string, Tx[]>()
  for (const t of recent) byUser.set(t.userId, [...(byUser.get(t.userId) ?? []), t])
  for (const [userId, txs] of byUser) {
    const u = d.users.find((x) => x.id === userId)
    if (!u || (u.role !== 'customer' && u.role !== 'merchant')) continue
    const ins = txs.filter((t) => t.type === 'deposit' || t.type === 'transfer_in')
    const inKey = (t: Tx) => (t.counterparty?.account ?? t.counterparty?.name ?? '?').toLowerCase()
    if (ins.length >= p.minParties) {
      const c = build(d, 'fan_in', u.name, bestWindow(ins, inKey, p), inKey, (t) => t.counterparty?.name ?? '?', p, userId, (t) => d.users.find((x) => '@' + x.tag === t.counterparty?.account)?.id)
      if (c) out.push(c)
    }
    const outs = txs.filter((t) => t.type === 'transfer_out' || t.type === 'crypto_send')
    const outKey = (t: Tx) => (t.counterparty?.account ?? t.address ?? t.counterparty?.name ?? '?').toLowerCase()
    if (outs.length >= p.minParties) {
      const c = build(d, 'fan_out', u.name, bestWindow(outs, outKey, p), outKey, (t) => t.counterparty?.name ?? t.address ?? '?', p, userId)
      if (c) out.push(c)
    }
  }
  // convergence on external beneficiaries
  const ext = recent.filter((t) => t.type === 'transfer_out' && t.rail !== 'INTERNAL' && t.counterparty?.account)
  const byBen = new Map<string, Tx[]>()
  for (const t of ext) { const k = t.counterparty!.account!.toLowerCase(); byBen.set(k, [...(byBen.get(k) ?? []), t]) }
  for (const [, txs] of byBen) {
    if (new Set(txs.map((t) => t.userId)).size < 3) continue
    const c = build(d, 'convergence', txs[0].counterparty!.name, bestWindow(txs, (t) => t.userId, p), (t) => t.userId, (t) => d.users.find((u) => u.id === t.userId)?.name ?? t.userId, p, undefined, (t) => t.userId)
    if (c) out.push(c)
  }
  return out.sort((a, b) => b.score - a.score)
}

export const clusterAlerts = (d: DB, c: SmurfCluster) => d.alerts.filter((a) => a.rule.startsWith('SMURF') && a.txId && c.txIds.includes(a.txId))

/** open an AML case for the cluster: one alert per subject customer */
export function openSmurfCase(d: DB, c: SmurfCluster, actor: string) {
  const subjects = c.kind === 'convergence' ? c.parties.map((x) => x.userId!).filter(Boolean) : [c.userId!]
  const rule = c.kind === 'fan_in' ? 'SMURF_FAN_IN' : c.kind === 'fan_out' ? 'SMURF_FAN_OUT' : 'SMURF_CONVERGENCE'
  const sev: Alert['severity'] = c.score >= 80 ? 'critical' : c.score >= 60 ? 'high' : 'medium'
  for (const userId of subjects) {
    const txId = c.txIds.find((id) => d.txs.find((t) => t.id === id)?.userId === userId) ?? c.txIds[0]
    d.alerts.unshift({ id: uid('alr'), ts: Date.now(), userId, txId, rule, severity: sev, status: 'investigating', score: c.score, assignee: actor, detail: `Smurfing ${c.kind.replace('_', '-')} · ${c.parties.length} parties · ${c.count} tx · USD ${Math.round(c.totalUSD).toLocaleString()} · hub ${c.hub}`, notes: [{ ts: Date.now(), by: actor, text: c.reasons.join(' · ') }] })
  }
  audit(d, actor, 'SMURF_CASE_OPENED', c.id, `${subjects.length} subjects · score ${c.score}`)
  return subjects.length
}

export function draftSmurfSar(d: DB, c: SmurfCluster, actor: string) {
  const subjects = c.kind === 'convergence' ? c.parties.map((x) => x.userId!).filter(Boolean) : [c.userId!]
  for (const userId of subjects) {
    const u = d.users.find((x) => x.id === userId)!
    const narrative = `Suspected smurfing (${c.kind.replace('_', '-')}). Between ${new Date(c.from).toISOString().slice(0, 16)} and ${new Date(c.to).toISOString().slice(0, 16)} the subject ${u.name} ${c.kind === 'fan_in' ? 'received' : 'sent'} ${c.count} transactions to/from ${c.parties.length} distinct counterparties, total USD ${c.totalUSD.toFixed(2)}, average ticket USD ${c.avgTicket.toFixed(2)} (each below the USD ${d.rules.smurfMaxUSD} review threshold). Indicators: ${c.reasons.join('; ')}. Counterparties: ${c.parties.slice(0, 12).map((x) => x.name).join(', ')}.`
    d.reports.unshift({ id: uid('rpt'), ts: Date.now(), type: sarTypeFor(u.country), jurisdiction: jurisdictionOf(u.country), userId, txId: c.txIds[0], amountUSD: c.totalUSD, status: 'draft', narrative })
  }
  audit(d, actor, 'SMURF_SAR_DRAFTED', c.id, `${subjects.length} drafts`)
  return subjects.length
}
