import type { DB, RiskLevel, Tx, User, Alert } from './types'
import { uid } from './store'
import { convert } from './rates'
import { jurisdictionOf, isEUJur, sarTypeFor, type ReportType } from './jurisdictions'
import { sha256 } from './crypto'

export const RULES: Record<string, { name: string; desc: string; severity: RiskLevel; weight: number; info?: boolean; jur?: string }> = {
  FRAUD_REPORT: { name: 'Customer fraud report', desc: 'Fraud/scam reported by customer via support (MED / chargeback / ATO)', severity: 'high', weight: 40 },
  BR_PIX_NIGHT: { name: 'PIX limite noturno', desc: 'BCB: PIX entre 20h e 6h acima do limite noturno', severity: 'medium', weight: 100, jur: 'BR' },
  BR_COE: { name: 'COAF COE (>= R$ 50k)', desc: 'Circular 3.978: operacao >= limite -> comunicacao automatica ao COAF', severity: 'low', weight: 10, jur: 'BR' },
  US_CTR: { name: 'FinCEN CTR (> $10k)', desc: 'BSA: currency transaction above $10,000 -> CTR filing', severity: 'low', weight: 10, jur: 'US' },
  US_TRAVEL: { name: 'US Travel Rule (>= $3k)', desc: '31 CFR 1010.410: originator/beneficiary recordkeeping', severity: 'low', weight: 0, info: true, jur: 'US' },
  OFAC: { name: 'OFAC SDN hit', desc: 'US person: blocked/rejected - OFAC report within 10 business days', severity: 'critical', weight: 100, jur: 'US' },
  UK_COP: { name: 'UK Confirmation of Payee', desc: 'PSR SD 17: name check against payee account before FPS/CHAPS', severity: 'low', weight: 0, info: true, jur: 'GB' },
  UK_APP: { name: 'UK APP scam risk (new payee)', desc: 'PSR SD 19: first payment to a new payee above threshold - warning + review (reimbursement up to GBP 85k)', severity: 'medium', weight: 25, jur: 'GB' },
  UK_TRAVEL: { name: 'UK crypto Travel Rule', desc: 'MLRs 2017 Part 7A: originator/beneficiary info >= EUR 1,000', severity: 'low', weight: 0, info: true, jur: 'GB' },
  UK_OFSI: { name: 'OFSI sanctions hit', desc: 'UK financial sanctions: freeze + report to OFSI', severity: 'critical', weight: 100, jur: 'GB' },
  DE_CASH: { name: 'GwG Bargeld >= EUR 10.000', desc: '§ 10 Abs. 3 GwG: Identifizierungspflicht bei Bargeldtransaktionen', severity: 'low', weight: 10, jur: 'DE' },
  SMURF_FAN_OUT: { name: 'Smurfing - fan-out', desc: 'Funds split into many sub-threshold payments to distinct beneficiaries', severity: 'high', weight: 45 },
  SMURF_FAN_IN: { name: 'Smurfing - fan-in', desc: 'Many distinct senders paying sub-threshold amounts into one account', severity: 'high', weight: 45 },
  SMURF_CONVERGENCE: { name: 'Smurfing - mule ring', desc: 'Several unrelated customers paying sub-threshold amounts to the same beneficiary', severity: 'high', weight: 45 },
  EU_TFR: { name: 'EU TFR data captured', desc: 'Reg. 2023/1113: originator & beneficiary info on every crypto transfer', severity: 'low', weight: 0, info: true, jur: 'EU' },
  EU_UNHOSTED: { name: 'EU unhosted wallet > EUR 1,000', desc: 'TFR art. 14(5): verify ownership/control of self-hosted address', severity: 'medium', weight: 20, jur: 'EU' },
  FROZEN: { name: 'Account frozen', desc: 'Customer account is frozen — all debits blocked', severity: 'critical', weight: 100 },
  KYC_REQUIRED: { name: 'KYC required', desc: 'Operation requires verified identity', severity: 'high', weight: 100 },
  LIMIT: { name: 'KYC tier limit', desc: 'Daily outgoing volume exceeds the KYC level limit', severity: 'high', weight: 100 },
  SANCTIONS: { name: 'Sanctions match', desc: 'Counterparty fuzzy-matches OFAC/UN/EU/UK-style list', severity: 'critical', weight: 100 },
  SANCTIONED_COUNTRY: { name: 'Embargoed jurisdiction', desc: 'Counterparty in comprehensively sanctioned country', severity: 'critical', weight: 100 },
  HIGH_RISK_COUNTRY: { name: 'High-risk jurisdiction', desc: 'FATF grey/black list or high-risk country', severity: 'high', weight: 35 },
  BLACKLISTED_ADDRESS: { name: 'Illicit wallet', desc: 'Destination address linked to mixer/darknet/scam cluster', severity: 'critical', weight: 100 },
  ADDRESS_RISK: { name: 'Wallet risk score', desc: 'On-chain analytics exposure to risky entities > 60%', severity: 'high', weight: 40 },
  LARGE_TX: { name: 'Large transaction', desc: 'Single transaction above reporting threshold (CTR/COAF)', severity: 'medium', weight: 25 },
  HOLD: { name: 'Manual review threshold', desc: 'Amount above automatic approval threshold → hold for compliance', severity: 'high', weight: 30 },
  VELOCITY: { name: 'Velocity', desc: 'Too many outgoing transactions in a short window', severity: 'medium', weight: 20 },
  STRUCTURING: { name: 'Structuring / smurfing', desc: 'Multiple transactions just below reporting threshold', severity: 'high', weight: 45 },
  NEW_ACCOUNT: { name: 'New account high value', desc: 'High value activity on account younger than N days', severity: 'medium', weight: 20 },
  PASS_THROUGH: { name: 'Pass-through / mule', desc: 'Funds received and sent out rapidly (>N% in 24h)', severity: 'high', weight: 35 },
  TRAVEL_RULE: { name: 'Travel Rule (FATF R.16)', desc: 'Crypto transfer above threshold requires originator/beneficiary data', severity: 'low', weight: 5, info: true },
  PEP: { name: 'PEP activity', desc: 'Politically exposed person — enhanced due diligence', severity: 'medium', weight: 15 },
  HIGH_RISK_MCC: { name: 'High-risk MCC', desc: 'Gambling / crypto ATM / money services merchant', severity: 'medium', weight: 15 },
}

export const levelFromScore = (s: number): RiskLevel => (s >= 80 ? 'critical' : s >= 55 ? 'high' : s >= 25 ? 'medium' : 'low')

export function normalizeName(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
}
function lev(a: string, b: string) {
  const m = a.length, n = b.length
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)])
  for (let j = 1; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return dp[m][n]
}
/** Fuzzy sanctions screening: token overlap + Levenshtein similarity. */
export function screenName(name: string, list: string[]) {
  const n = normalizeName(name)
  if (!n) return [] as { entry: string; score: number }[]
  const hits: { entry: string; score: number }[] = []
  for (const entry of list) {
    const e = normalizeName(entry)
    const sim = 1 - lev(n, e) / Math.max(n.length, e.length)
    const toks = e.split(' ').filter((t) => t.length > 2)
    const overlap = toks.filter((t) => n.includes(t)).length / Math.max(1, toks.length)
    const score = Math.max(sim, overlap * 0.95)
    if (score >= 0.8) hits.push({ entry, score: Math.round(score * 100) })
  }
  return hits.sort((a, b) => b.score - a.score)
}

/** Deterministic simulated on-chain analytics */
export function addressRisk(address: string, blacklist: string[]) {
  if (!address) return { score: 0, category: 'n/a' }
  if (blacklist.some((b) => b.toLowerCase() === address.toLowerCase())) return { score: 100, category: 'Sanctioned / Mixer' }
  const h = parseInt(sha256(address.toLowerCase()).slice(0, 4), 16) % 100
  const score = h < 85 ? Math.round(h / 4) : h
  const category = score > 60 ? 'Gambling / High-risk exchange' : score > 30 ? 'Unhosted wallet · mixed exposure' : 'Exchange / Low risk'
  return { score, category }
}

export function dailyOutUSD(d: DB, userId: string, at = Date.now()) {
  const since = at - 86_400_000
  return d.txs.filter((t) => t.userId === userId && t.ts >= since && isOutgoing(t) && (t.status === 'completed' || t.status === 'pending_review')).reduce((s, t) => s + t.usd, 0)
}
export const isOutgoing = (t: Tx) => ['withdrawal', 'transfer_out', 'crypto_send', 'offramp', 'card', 'onramp'].includes(t.type)

export interface Screening { score: number; rules: string[]; decision: 'allow' | 'review' | 'block'; reasons: string[] }

export function screenTx(d: DB, user: User, tx: Omit<Tx, 'risk' | 'journalIds' | 'status' | 'id'> & { id?: string }): Screening {
  const R = d.rules
  const on = (k: string) => R.enabled[k] !== false
  const rules: string[] = []
  const reasons: string[] = []
  let block = false
  let review = false
  const out = isOutgoing(tx as Tx) || tx.type === 'fx' || tx.type === 'crypto_buy' || tx.type === 'crypto_sell'
  const usd = tx.usd

  if (user.status === 'frozen' && out) { rules.push('FROZEN'); block = true; reasons.push('Account frozen') }
  if (user.kycLevel === 0 && tx.type !== 'deposit') { rules.push('KYC_REQUIRED'); block = true; reasons.push('Complete KYC first') }
  if (out && isOutgoing(tx as Tx)) {
    const lim = user.limitsOverrideUSD ?? R.limitsByLevel[user.kycLevel] ?? 0
    const today = dailyOutUSD(d, user.id, tx.ts)
    if (today + usd > lim) { rules.push('LIMIT'); block = true; reasons.push(`Daily limit USD ${lim.toLocaleString()} exceeded`) }
  }
  const cp = tx.counterparty
  if (cp?.name && on('SANCTIONS')) {
    const hits = screenName(cp.name, R.sanctionsList)
    if (hits.length) { rules.push('SANCTIONS'); block = true; reasons.push(`Sanctions hit: ${hits[0].entry} (${hits[0].score}%)`) }
  }
  if (cp?.country && R.sanctionedCountries.includes(cp.country)) { rules.push('SANCTIONED_COUNTRY'); block = true; reasons.push(`Embargoed country ${cp.country}`) }
  else if (cp?.country && on('HIGH_RISK_COUNTRY') && R.highRiskCountries.includes(cp.country)) { rules.push('HIGH_RISK_COUNTRY'); review = true }
  if (tx.address && on('BLACKLISTED_ADDRESS')) {
    const r = addressRisk(tx.address, R.blacklistedAddresses)
    if (r.score >= 100) { rules.push('BLACKLISTED_ADDRESS'); block = true; reasons.push('Destination wallet blacklisted') }
    else if (r.score > 60 && on('ADDRESS_RISK')) { rules.push('ADDRESS_RISK'); review = true }
  }
  if (on('LARGE_TX') && usd >= R.largeTxUSD) rules.push('LARGE_TX')
  if (on('HOLD') && usd >= R.holdUSD && tx.type !== 'fx' && tx.type !== 'crypto_buy' && tx.type !== 'crypto_sell') { rules.push('HOLD'); review = true }
  const recent = d.txs.filter((t) => t.userId === user.id && isOutgoing(t) && t.ts > tx.ts - R.velocityWindowMin * 60_000)
  if (out && on('VELOCITY') && recent.length + 1 > R.velocityCount) rules.push('VELOCITY')
  const day = d.txs.filter((t) => t.userId === user.id && t.ts > tx.ts - 86_400_000)
  const nearThreshold = (u: number) => u >= R.structuringLowUSD && u <= R.structuringHighUSD
  if (on('STRUCTURING') && nearThreshold(usd) && day.filter((t) => nearThreshold(t.usd)).length + 1 >= R.structuringCount) { rules.push('STRUCTURING'); review = true }
  if (on('SMURF_FAN_OUT') && tx.type === 'transfer_out' && usd <= R.smurfMaxUSD && tx.counterparty?.account) {
    const win = d.txs.filter((t) => t.userId === user.id && t.type === 'transfer_out' && t.ts > tx.ts - R.smurfWindowH * 3600_000 && t.usd <= R.smurfMaxUSD)
    const bens = new Set([...win.map((t) => t.counterparty?.account ?? t.counterparty?.name), tx.counterparty.account])
    const agg = win.reduce((s, t) => s + t.usd, 0) + usd
    if (bens.size >= R.smurfMinParties && agg >= R.smurfAggUSD) { rules.push('SMURF_FAN_OUT'); review = true }
  }
  if (on('SMURF_FAN_IN') && (tx.type === 'deposit' || tx.type === 'transfer_in') && usd <= R.smurfMaxUSD && tx.counterparty?.name) {
    const win = d.txs.filter((t) => t.userId === user.id && (t.type === 'deposit' || t.type === 'transfer_in') && t.ts > tx.ts - R.smurfWindowH * 3600_000 && t.usd <= R.smurfMaxUSD)
    const senders = new Set([...win.map((t) => t.counterparty?.name), tx.counterparty.name])
    const agg = win.reduce((s, t) => s + t.usd, 0) + usd
    if (senders.size >= R.smurfMinParties && agg >= R.smurfAggUSD) { rules.push('SMURF_FAN_IN'); review = true }
  }
  if (on('NEW_ACCOUNT') && tx.ts - user.createdAt < R.newAccountDays * 86_400_000 && usd >= R.newAccountUSD) rules.push('NEW_ACCOUNT')
  if (on('PASS_THROUGH') && isOutgoing(tx as Tx)) {
    const inflow = day.filter((t) => ['deposit', 'transfer_in', 'crypto_receive'].includes(t.type)).reduce((s, t) => s + t.usd, 0)
    if (inflow > 1000 && usd >= inflow * (R.passThroughPct / 100)) rules.push('PASS_THROUGH')
  }
  if (on('TRAVEL_RULE') && (tx.type === 'crypto_send' || tx.type === 'onramp') && usd >= R.travelRuleUSD) rules.push('TRAVEL_RULE')
  // ---- jurisdiction-specific rules
  const jur = jurisdictionOf(user.country)
  if (jur === 'BR') {
    const h = new Date(tx.ts).getHours()
    if (on('BR_PIX_NIGHT') && tx.rail === 'PIX' && tx.type === 'transfer_out' && (h >= 20 || h < 6) && convert(tx.amount, tx.asset, 'BRL') > R.pixNightLimitBRL) { rules.push('BR_PIX_NIGHT'); block = true; reasons.push(`PIX noturno > R$ ${R.pixNightLimitBRL}`) }
    if (on('BR_COE') && (tx.type === 'deposit' || tx.type === 'withdrawal' || tx.type === 'transfer_out') && convert(usd, 'USD', 'BRL') >= R.coeBRL) rules.push('BR_COE')
  }
  if (jur === 'US') {
    if (on('US_CTR') && ['deposit', 'withdrawal', 'transfer_out', 'transfer_in'].includes(tx.type) && usd > R.ctrUSD) rules.push('US_CTR')
    if (on('US_TRAVEL') && ['transfer_out', 'crypto_send'].includes(tx.type) && usd >= R.usTravelUSD) rules.push('US_TRAVEL')
    if (rules.includes('SANCTIONS') || rules.includes('SANCTIONED_COUNTRY') || rules.includes('BLACKLISTED_ADDRESS')) rules.push('OFAC')
  }
  if (jur === 'GB') {
    if (on('UK_COP') && tx.type === 'transfer_out' && (tx.rail === 'FPS' || tx.rail === 'CHAPS')) rules.push('UK_COP')
    if (on('UK_APP') && tx.type === 'transfer_out' && (tx.rail === 'FPS' || tx.rail === 'CHAPS') && convert(usd, 'USD', 'GBP') >= R.ukAppGBP && !d.txs.some((t) => t.userId === user.id && t.type === 'transfer_out' && t.counterparty?.account && t.counterparty.account === tx.counterparty?.account)) { rules.push('UK_APP'); review = true }
    if (on('UK_TRAVEL') && tx.type === 'crypto_send' && convert(usd, 'USD', 'EUR') >= 1000) rules.push('UK_TRAVEL')
    if (rules.includes('SANCTIONS') || rules.includes('SANCTIONED_COUNTRY')) rules.push('UK_OFSI')
  }
  if (jur === 'DE') {
    if (on('DE_CASH') && tx.rail === 'CASH' && convert(usd, 'USD', 'EUR') >= R.deCashEUR) rules.push('DE_CASH')
  }
  if (isEUJur(jur) && tx.type === 'crypto_send') {
    if (on('EU_TFR')) rules.push('EU_TFR')
    if (on('EU_UNHOSTED') && (tx.counterparty?.bank ?? 'Self-hosted') === 'Self-hosted' && convert(usd, 'USD', 'EUR') > R.euUnhostedEUR) { rules.push('EU_UNHOSTED'); review = true }
  }
  if (on('PEP') && user.pep && usd > 5000) rules.push('PEP')
  if (on('HIGH_RISK_MCC') && tx.mcc && ['7995', '6051', '6540', '4829'].includes(tx.mcc)) rules.push('HIGH_RISK_MCC')

  let score = Math.min(100, rules.reduce((s, r) => s + (RULES[r]?.weight ?? 0), 0) + Math.round(user.riskScore * 0.15))
  if (rules.every((r) => RULES[r]?.info)) score = Math.min(score, 10)
  const decision = block ? 'block' : review ? 'review' : 'allow'
  return { score, rules, decision, reasons }
}

export function raiseAlerts(d: DB, userId: string, tx: Tx) {
  for (const r of tx.risk.rules) {
    const meta = RULES[r]
    if (!meta || meta.info) continue
    const a: Alert = {
      id: uid('alr'), ts: tx.ts, userId, txId: tx.id, rule: r, severity: meta.severity, status: 'open',
      score: tx.risk.score, detail: `${meta.name}: ${tx.type} ${tx.amount.toFixed(2)} ${tx.asset} (≈ USD ${Math.round(tx.usd).toLocaleString()})`, notes: [],
    }
    d.alerts.unshift(a)
  }
}

/** KYC / KYB risk scoring model */
export function scoreOnboarding(input: { country: string; pep: boolean; sanctionsHits: number; adverse: number; occupation?: string; sourceOfFunds?: string; expectedUSD?: number; docOk: boolean; liveness?: number; industry?: string; uboHighRisk?: boolean }, rules: DB['rules']) {
  const factors: string[] = []
  let s = 5
  if (rules.sanctionedCountries.includes(input.country)) { s += 80; factors.push('Embargoed jurisdiction') }
  else if (rules.highRiskCountries.includes(input.country)) { s += 30; factors.push('High-risk jurisdiction') }
  if (input.pep) { s += 25; factors.push('Politically exposed person') }
  if (input.sanctionsHits) { s += 70; factors.push('Potential sanctions match') }
  if (input.adverse) { s += 20; factors.push('Adverse media') }
  if (!input.docOk) { s += 30; factors.push('Document authenticity concerns') }
  if (input.liveness !== undefined && input.liveness < 0.85) { s += 25; factors.push('Low liveness score') }
  if ((input.expectedUSD ?? 0) > 100_000) { s += 15; factors.push('High expected volume') }
  if (['crypto', 'gambling', 'msb', 'cash'].some((k) => (input.occupation ?? input.industry ?? '').toLowerCase().includes(k))) { s += 15; factors.push('High-risk industry / occupation') }
  if (input.sourceOfFunds === 'other' || input.sourceOfFunds === 'crypto') { s += 10; factors.push('Source of funds needs EDD') }
  if (input.uboHighRisk) { s += 20; factors.push('UBO high-risk') }
  s = Math.min(100, s)
  return { score: s, level: levelFromScore(s), factors }
}

/** Regulatory auto-reporting (COE, CTR, OFAC) - drafts for the MLRO to file */
export function autoReports(d: DB, user: User, tx: Tx) {
  const mk = (type: ReportType, narrative: string) => d.reports.unshift({ id: uid('rpt'), ts: tx.ts, type, jurisdiction: jurisdictionOf(user.country), userId: user.id, txId: tx.id, amountUSD: tx.usd, status: 'draft', narrative })
  if (tx.risk.rules.includes('BR_COE')) mk('COAF_COE', `Operacao de ${tx.amount.toFixed(2)} ${tx.asset} por ${user.name} (CPF ${user.docNumber ?? 'n/d'}) >= R$ ${d.rules.coeBRL.toLocaleString('pt-BR')}.`)
  if (tx.risk.rules.includes('US_CTR')) mk('FINCEN_CTR', `Currency transaction of USD ${tx.usd.toFixed(2)} by ${user.name} exceeds $${d.rules.ctrUSD.toLocaleString()}.`)
  if (tx.risk.rules.includes('UK_OFSI')) mk('UK_OFSI', `Transaction ${tx.id} by ${user.name} matched the OFSI consolidated list - funds frozen, report to OFSI.`)
  if (tx.risk.rules.includes('UK_APP') && tx.status === 'pending_review') mk('UK_DAML', `First payment of GBP ${convert(tx.usd, 'USD', 'GBP').toFixed(2)} by ${user.name} to new payee ${tx.counterparty?.name ?? ''} held on APP-scam suspicion. If suspicion persists, request DAML consent from NCA before releasing.`)
  if (tx.risk.rules.includes('DE_CASH')) mk('DE_VERDACHT', `Bargeldtransaktion EUR ${convert(tx.usd, 'USD', 'EUR').toFixed(2)} von ${user.name} >= EUR ${d.rules.deCashEUR.toLocaleString('de-DE')} - Identifizierung nach § 10 Abs. 3 GwG dokumentiert; Prüfung auf Verdachtsmeldung.`)
  if (tx.risk.rules.includes('OFAC')) mk('OFAC_BLOCKED', `Transaction ${tx.id} ${tx.status === 'blocked' ? 'rejected' : 'blocked'} - counterparty ${tx.counterparty?.name ?? tx.address ?? ''} matched OFAC/sanctions screening.`)
}
export { sarTypeFor }
