// Credit & microcredit: scoring, pricing (Price table), CET/APR, contracting, repayment.
// Receivables anticipation: card (agenda de recebíveis) and boleto discounting.
// Simulated: rates and taxes reflect market practice but this is NOT an offer of credit.
import type { DB, Installment, Loan, LoanProduct, Receivable, User } from './types'
import type { Asset } from './assets'
import { A, audit, custBal, findUser, getDB, mutate, now, postJournal, uid } from './store'
import { OpError, execTx } from './engine'
import { convert } from './rates'
import { jurisdictionOf } from './jurisdictions'

const DAY = 86_400_000
const MONTH = 30 * DAY
const r2 = (n: number) => Math.round(n * 100) / 100

export type LoanAsset = Loan['asset']
export const homeAsset = (u: User): LoanAsset => {
  const j = jurisdictionOf(u.country)
  return j === 'BR' ? 'BRL' : j === 'GB' ? 'GBP' : j === 'EU' || j === 'DE' ? 'EUR' : 'USD'
}
/** name of the total-cost-of-credit metric in each jurisdiction */
export const costLabel = (u: User) => {
  const j = jurisdictionOf(u.country)
  return j === 'BR' ? 'CET' : j === 'GB' ? 'APR' : j === 'DE' ? 'Effektiver Jahreszins' : j === 'EU' ? 'APRC' : 'APR'
}

// ---------------------------------------------------------------- scoring
export interface CreditScore { score: number; band: 'A' | 'B' | 'C' | 'D' | 'E'; limitUSD: number; factors: { k: string; v: number }[] }

export function creditScore(d: DB, u: User, at = now()): CreditScore {
  const f: { k: string; v: number }[] = []
  const add = (k: string, v: number) => { if (v) f.push({ k, v: Math.round(v) }) }
  add('base', 450)
  add('kyc', u.kycLevel * 55)
  const months = Math.max(0, (at - u.createdAt) / MONTH)
  add('tenure', Math.min(24, months) * 6)
  const bal = Object.entries(d.balances).filter(([k]) => k.startsWith(`L:cust:${u.id}:`)).reduce((s, [k, v]) => { const a = k.split(':')[3] as Asset; return s + convert(-(v[a] ?? 0), a, 'USD') }, 0)
  add('balance', Math.min(150, Math.max(0, Math.log10(Math.max(1, bal)) * 35)))
  const since = at - 90 * DAY
  const inflow = d.txs.filter((t) => t.userId === u.id && t.ts > since && t.status === 'completed' && ['deposit', 'transfer_in', 'pos', 'crypto_receive'].includes(t.type)).reduce((s, t) => s + t.usd, 0)
  add('income', Math.min(110, Math.max(0, Math.log10(Math.max(1, inflow)) * 25)))
  add('risk', { low: 60, medium: 0, high: -160, critical: -320 }[u.riskLevel])
  const openAlerts = d.alerts.filter((a) => a.userId === u.id && ['open', 'investigating', 'escalated'].includes(a.status)).length
  add('alerts', -Math.min(160, openAlerts * 40))
  if (u.pep) add('pep', -20)
  const loans = d.loans.filter((l) => l.userId === u.id)
  add('history', loans.filter((l) => l.status === 'paid').length * 50)
  add('arrears', -loans.filter((l) => loanState(l, at).overdue > 0).length * 220)
  if (u.status !== 'active') add('status', -400)
  const score = Math.max(0, Math.min(1000, f.reduce((s, x) => s + x.v, 0)))
  const band = score >= 800 ? 'A' : score >= 650 ? 'B' : score >= 500 ? 'C' : score >= 350 ? 'D' : 'E'
  const limitUSD = { A: 25_000, B: 12_000, C: 4_000, D: 1_200, E: 0 }[band] * (u.type === 'business' || u.role === 'merchant' ? 3 : 1)
  return { score: Math.round(score), band, limitUSD, factors: f }
}

// ---------------------------------------------------------------- products
export interface ProductDef { id: LoanProduct; minUSD: number; maxUSD: number; terms: number[]; feePct: number; rate: (band: CreditScore['band']) => number; business?: boolean }
export const PRODUCTS: ProductDef[] = [
  // Microcrédito produtivo orientado (Lei 13.636/2018): small tickets, short terms, TAC ≤ 3%, rate cap 4% a.m.
  { id: 'micro', minUSD: 50, maxUSD: 4_000, terms: [3, 4, 6, 9, 12], feePct: 2, rate: (b) => ({ A: 1.89, B: 2.29, C: 2.79, D: 3.49, E: 3.9 })[b] },
  { id: 'personal', minUSD: 200, maxUSD: 25_000, terms: [6, 12, 18, 24, 36, 48], feePct: 0, rate: (b) => ({ A: 1.39, B: 1.89, C: 2.79, D: 3.99, E: 5.5 })[b] },
  { id: 'working_capital', minUSD: 1_000, maxUSD: 75_000, terms: [6, 12, 18, 24], feePct: 1, rate: (b) => ({ A: 1.19, B: 1.59, C: 2.29, D: 3.29, E: 4.9 })[b], business: true },
]
export const productFor = (id: LoanProduct) => PRODUCTS.find((p) => p.id === id)!

/** Price (French) amortisation */
export function pmt(pv: number, ratePct: number, n: number) {
  const i = ratePct / 100
  return i === 0 ? pv / n : (pv * i) / (1 - (1 + i) ** -n)
}
/** monthly IRR by bisection: net received today vs. the installment stream */
function irr(net: number, flows: number[]) {
  let lo = 0, hi = 1
  for (let k = 0; k < 80; k++) {
    const mid = (lo + hi) / 2
    const pv = flows.reduce((s, c, i) => s + c / (1 + mid) ** (i + 1), 0)
    if (pv > net) lo = mid; else hi = mid
  }
  return (lo + hi) / 2
}

export interface Quote { product: LoanProduct; asset: LoanAsset; principal: number; term: number; rate: number; installment: number; tax: number; fee: number; net: number; total: number; cet: number; cetMonthly: number; schedule: Installment[]; score: CreditScore; ok: boolean; reasons: string[] }

export function quoteLoan(d: DB, u: User, product: LoanProduct, principal: number, term: number, at = now()): Quote {
  const p = productFor(product)
  const sc = creditScore(d, u, at)
  const asset = homeAsset(u)
  const rate = p.rate(sc.band)
  const inst = r2(pmt(principal, rate, term))
  let bal = principal
  const schedule: Installment[] = []
  for (let n = 1; n <= term; n++) {
    const interest = r2(bal * rate / 100)
    const princ = n === term ? r2(bal) : r2(inst - interest)
    bal = r2(bal - princ)
    schedule.push({ n, due: at + n * MONTH, amount: r2(princ + interest), principal: princ, interest })
  }
  // Brazil: IOF on credit = 0.38% flat + 0.0082%/day on each amortised slice (capped at 365 days) - PF
  const tax = jurisdictionOf(u.country) === 'BR' ? r2(principal * 0.0038 + schedule.reduce((s, x) => s + x.principal * 0.000082 * Math.min(365, x.n * 30), 0)) : 0
  const fee = r2(principal * p.feePct / 100)
  const net = r2(principal - tax - fee)
  const cetMonthly = irr(net, schedule.map((x) => x.amount))
  const cet = ((1 + cetMonthly) ** 12 - 1) * 100
  const reasons: string[] = []
  const usd = convert(principal, asset, 'USD')
  if (u.kycLevel < 2) reasons.push('KYC level 2 required')
  if (u.status !== 'active') reasons.push('Account not active')
  if (sc.band === 'E') reasons.push(`Score ${sc.score} below cut-off (350)`)
  if (p.business && !(u.type === 'business' || u.role === 'merchant')) reasons.push('Business accounts only')
  if (usd < p.minUSD) reasons.push('Below product minimum')
  if (usd > p.maxUSD) reasons.push('Above product maximum')
  const exposure = d.loans.filter((l) => l.userId === u.id && (l.status === 'active' || l.status === 'overdue')).reduce((s, l) => s + convert(loanState(l, at).outstanding, l.asset, 'USD'), 0)
  if (exposure + usd > sc.limitUSD) reasons.push(`Exceeds available limit (USD ${Math.max(0, sc.limitUSD - exposure).toFixed(0)})`)
  if (d.loans.some((l) => l.userId === u.id && loanState(l, at).overdue > 0)) reasons.push('Loan in arrears')
  if (jurisdictionOf(u.country) === 'BR' && product === 'micro' && rate > 4) reasons.push('Microcredit rate cap 4% a.m.')
  return { product, asset, principal, term, rate, installment: inst, tax, fee, net, total: r2(schedule.reduce((s, x) => s + x.amount, 0)), cet, cetMonthly: cetMonthly * 100, schedule, score: sc, ok: reasons.length === 0, reasons }
}

export function loanState(l: Loan, at = now()) {
  const open = l.schedule.filter((x) => !x.paidAt)
  const overdueRows = open.filter((x) => x.due < at)
  const outstanding = r2(open.reduce((s, x) => s + x.principal, 0))
  const dpd = overdueRows.length ? Math.floor((at - overdueRows[0].due) / DAY) : 0
  return { outstanding, overdue: overdueRows.length, dpd, next: open[0], paid: l.schedule.length - open.length }
}
/** late charges (BR: 2% fine + 1% a.m. interest; elsewhere 1% a.m.) */
export function lateCharge(l: Loan, x: Installment, at = now(), country = 'BR') {
  if (x.due >= at) return 0
  const days = (at - x.due) / DAY
  return r2(x.amount * ((country === 'BR' ? 0.02 : 0) + 0.01 * days / 30))
}

export function contractLoan(userId: string, opts: { product: LoanProduct; amount: number; term: number; purpose: string }, ts?: number) {
  const at = ts ?? now()
  const u0 = findUser(getDB(), userId)
  if (!u0) throw new OpError('USER_NOT_FOUND')
  const q0 = quoteLoan(getDB(), u0, opts.product, opts.amount, opts.term, at)
  if (!q0.ok) {
    // record the declined application (kept for the credit desk and for adverse-action notices)
    mutate((d) => {
      d.loans.unshift({ id: uid('loan'), userId, product: opts.product, asset: q0.asset, principal: opts.amount, rate: q0.rate, term: opts.term, installment: q0.installment, tax: q0.tax, fee: q0.fee, cet: q0.cet, purpose: opts.purpose, score: q0.score.score, status: 'rejected', createdAt: at, schedule: [], decision: q0.reasons })
      audit(d, u0.email, 'CREDIT_DENIED', userId, q0.reasons.join('; '))
    })
    throw new OpError('CREDIT_DENIED', q0.reasons)
  }
  return mutate((d) => {
    const u = findUser(d, userId)!
    const q = quoteLoan(d, u, opts.product, opts.amount, opts.term, at)
    const loan: Loan = { id: uid('loan'), userId, product: opts.product, asset: q.asset, principal: opts.amount, rate: q.rate, term: opts.term, installment: q.installment, tax: q.tax, fee: q.fee, cet: q.cet, purpose: opts.purpose, score: q.score.score, status: 'active', createdAt: at, schedule: q.schedule, decision: [`Auto-approved · score ${q.score.score} (${q.score.band})`] }
    const lines = [
      { acct: A.loans(q.asset), asset: q.asset, dr: opts.amount, cr: 0 },
      { acct: A.cust(u.id, q.asset), asset: q.asset, dr: 0, cr: q.net },
      { acct: 'L:tax:IOF', asset: q.asset, dr: 0, cr: q.tax },
      { acct: A.rev('credit_origination'), asset: q.asset, dr: 0, cr: q.fee },
    ]
    execTx(d, { user: u, type: 'loan_disbursement', amount: q.net, asset: q.asset, fee: q.tax + q.fee, feeAsset: q.asset, rail: 'CREDIT', counterparty: { name: 'Veltra Credit' }, description: `Loan ${opts.product} · ${opts.term}x ${q.installment.toFixed(2)} ${q.asset}`, lines, ts: at, skipScreen: true })
    d.loans.unshift(loan)
    audit(d, u.email, 'LOAN_CONTRACTED', loan.id, `${opts.product} ${opts.amount} ${q.asset} ${opts.term}x @ ${q.rate}% a.m. (CET ${q.cet.toFixed(2)}% a.a.)`)
    return loan
  })
}

export function payInstallment(loanId: string, ts?: number) {
  return mutate((d) => {
    const i = d.loans.findIndex((l) => l.id === loanId)
    const l = d.loans[i]
    if (!l || (l.status !== 'active' && l.status !== 'overdue')) throw new OpError('LOAN_NOT_PAYABLE')
    const u = findUser(d, l.userId)!
    const at = ts ?? now()
    const x = l.schedule.find((s) => !s.paidAt)!
    const late = lateCharge(l, x, at, u.country)
    const total = r2(x.amount + late)
    if (custBal(d, u.id, l.asset) + 1e-9 < total) throw new OpError('INSUFFICIENT_FUNDS')
    const lines = [
      { acct: A.cust(u.id, l.asset), asset: l.asset, dr: total, cr: 0 },
      { acct: A.loans(l.asset), asset: l.asset, dr: 0, cr: x.principal },
      { acct: A.rev('credit_interest'), asset: l.asset, dr: 0, cr: x.interest },
      { acct: A.rev('credit_late'), asset: l.asset, dr: 0, cr: late },
    ]
    execTx(d, { user: u, type: 'loan_payment', amount: total, asset: l.asset, fee: late, feeAsset: l.asset, rail: 'CREDIT', counterparty: { name: 'Veltra Credit' }, description: `Installment ${x.n}/${l.term} · ${l.product}`, lines, custLeg: { acct: A.cust(u.id, l.asset), asset: l.asset, amount: total, dir: 'out' }, ts: at, skipScreen: true })
    const schedule = l.schedule.map((s) => (s.n === x.n ? { ...s, paidAt: at, late } : s))
    const done = schedule.every((s) => s.paidAt)
    d.loans[i] = { ...l, schedule, status: done ? 'paid' : schedule.some((s) => !s.paidAt && s.due < at) ? 'overdue' : 'active' }
    audit(d, u.email, 'LOAN_INSTALLMENT_PAID', l.id, `${x.n}/${l.term} ${total} ${l.asset}`)
  })
}

/** mark arrears (status refresh) – used by admin */
export function refreshLoanStatuses(actor: string) {
  mutate((d) => {
    let n = 0
    d.loans = d.loans.map((l) => {
      if (l.status !== 'active' && l.status !== 'overdue') return l
      const s = loanState(l)
      const status = s.overdue ? 'overdue' : 'active'
      if (status !== l.status) n++
      return { ...l, status }
    })
    audit(d, actor, 'LOAN_STATUS_REFRESH', 'loans', `${n} changed`)
  })
}
export function writeOff(loanId: string, actor: string) {
  mutate((d) => {
    const i = d.loans.findIndex((l) => l.id === loanId)
    const l = d.loans[i]
    const out = loanState(l).outstanding
    if (out > 0) {
      // credit loss expense vs. loan book
      postJournal(d, l.id, 'Credit loss write-off', [{ acct: `X:credit_losses:${l.asset}`, asset: l.asset, dr: out, cr: 0 }, { acct: A.loans(l.asset), asset: l.asset, dr: 0, cr: out }])
    }
    d.loans[i] = { ...l, status: 'written_off' }
    audit(d, actor, 'LOAN_WRITTEN_OFF', l.id, `${out} ${l.asset}`)
  })
}

// ---------------------------------------------------------------- receivables anticipation
export const ANTICIPATION = {
  /** % per month, pro rata die */
  cardRate: 1.69,
  boletoRate: 2.49,
  /** IOF on boleto discounting (PJ): 0.38% + 0.0041%/day */
  boletoIofFlat: 0.38,
  boletoIofDay: 0.0041,
}
export function anticipationQuote(items: Receivable[], at = now()) {
  let gross = 0, discount = 0, iof = 0, wDays = 0
  for (const r of items) {
    const days = Math.max(1, Math.ceil((r.due - at) / DAY))
    const rate = r.kind === 'card' ? ANTICIPATION.cardRate : ANTICIPATION.boletoRate
    gross += r.gross
    discount += r.gross * (rate / 100) * (days / 30)
    if (r.kind === 'boleto') iof += r.gross * (ANTICIPATION.boletoIofFlat / 100 + (ANTICIPATION.boletoIofDay / 100) * Math.min(365, days))
    wDays += days * r.gross
  }
  const avgDays = gross ? wDays / gross : 0
  const net = gross - discount - iof
  const effMonthly = gross && avgDays ? ((gross / net) ** (30 / avgDays) - 1) * 100 : 0
  return { gross: r2(gross), discount: r2(discount), iof: r2(iof), net: r2(net), avgDays: Math.round(avgDays), effMonthly }
}

export function anticipate(ownerId: string, ids: string[], ts?: number) {
  return mutate((d) => {
    const u = findUser(d, ownerId)
    if (!u) throw new OpError('USER_NOT_FOUND')
    const at = ts ?? now()
    const items = d.receivables.filter((r) => ids.includes(r.id) && r.ownerId === ownerId && r.status === 'scheduled' && r.due > at)
    if (!items.length) throw new OpError('NOTHING_TO_ANTICIPATE')
    const q = anticipationQuote(items, at)
    const lines = [
      { acct: A.receivables('BRL'), asset: 'BRL' as const, dr: q.gross, cr: 0 },
      { acct: A.cust(u.id, 'BRL'), asset: 'BRL' as const, dr: 0, cr: q.net },
      { acct: A.rev('anticipation'), asset: 'BRL' as const, dr: 0, cr: q.discount },
      { acct: 'L:tax:IOF', asset: 'BRL' as const, dr: 0, cr: q.iof },
    ]
    const cards = items.filter((r) => r.kind === 'card').length
    execTx(d, { user: u, type: 'anticipation', amount: q.net, asset: 'BRL', fee: r2(q.discount + q.iof), feeAsset: 'BRL', rail: 'ANTICIPATION', counterparty: { name: 'Veltra Receivables' }, description: `Anticipation · ${cards} card + ${items.length - cards} boleto · ${q.avgDays}d avg`, lines, ts: at, skipScreen: true })
    d.receivables = d.receivables.map((r) => {
      if (!items.some((x) => x.id === r.id)) return r
      const one = anticipationQuote([r], at)
      return { ...r, status: 'anticipated', anticipatedAt: at, discount: r2(one.discount + one.iof), net: one.net }
    })
    audit(d, u.email, 'RECEIVABLES_ANTICIPATED', ownerId, `${items.length} items · gross ${q.gross} · net ${q.net}`)
    return q
  })
}

/** Febraban-style 47-digit "linha digitável" (simulated, check digits not validated) */
export function boletoLine(amount: number, due: number) {
  const fator = String(Math.floor((due - Date.UTC(2025, 1, 22)) / DAY) + 1000).padStart(4, '0').slice(-4)
  const val = String(Math.round(amount * 100)).padStart(10, '0')
  const rnd = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('')
  return `34191.${rnd(5)} ${rnd(5)}.${rnd(6)} ${rnd(5)}.${rnd(6)} ${rnd(1)} ${fator}${val}`
}

export function issueBoleto(ownerId: string, b: { payer: string; payerDoc: string; amount: number; due: number }, ts?: number) {
  return mutate((d) => {
    const u = findUser(d, ownerId)
    if (!u) throw new OpError('USER_NOT_FOUND')
    if (!(b.amount >= 5)) throw new OpError('AMOUNT_TOO_LOW')
    const r: Receivable = { id: uid('rcv'), ownerId, kind: 'boleto', source: `Boleto · ${b.payer}`, registry: 'Núclea (CIP) · DDA', payer: b.payer, payerDoc: b.payerDoc, barcode: boletoLine(b.amount, b.due), gross: r2(b.amount), due: b.due, createdAt: ts ?? now(), status: 'scheduled' }
    d.receivables.unshift(r)
    audit(d, u.email, 'BOLETO_ISSUED', r.id, `${b.amount} BRL due ${new Date(b.due).toISOString().slice(0, 10)}`)
    return r
  })
}

/** Registry settles matured receivables: scheduled → paid to merchant; anticipated → repays the purchased receivable. */
export function settleMatured(actor: string, at = now()) {
  return mutate((d) => {
    let n = 0
    d.receivables = d.receivables.map((r) => {
      if (r.due > at || (r.status !== 'scheduled' && r.status !== 'anticipated')) return r
      // boletos: ~8% of payers default after due date
      if (r.kind === 'boleto' && r.status === 'scheduled' && parseInt(r.id.slice(-2), 16) % 12 === 0) return { ...r, status: 'overdue' as const }
      const credit = r.status === 'anticipated' ? A.receivables('BRL') : A.cust(r.ownerId, 'BRL')
      postJournal(d, r.id, `Receivable settled by ${r.registry}`, [{ acct: A.bank('BRL'), asset: 'BRL', dr: r.gross, cr: 0 }, { acct: credit, asset: 'BRL', dr: 0, cr: r.gross }], at)
      n++
      return { ...r, status: 'settled' as const }
    })
    audit(d, actor, 'RECEIVABLES_SETTLED', 'registry', `${n} settled`)
    return n
  })
}

// ---------------------------------------------------------------- seed helpers
export function seedReceivables(ownerId: string) {
  const at = now()
  const brands: Receivable['brand'][] = ['VISA', 'MASTERCARD', 'ELO', 'VISA', 'MASTERCARD', 'AMEX', 'HIPERCARD']
  const regs = ['CERC', 'TAG', 'Núclea (CIP)']
  const items: Receivable[] = []
  let k = 0
  // card sales in installments captured by external acquirers, registered per Res. CMN 4.734/2019
  for (let s = 0; s < 9; s++) {
    const n = [1, 2, 3, 6, 10, 3, 4, 12, 2][s]
    const total = [480, 1290, 2380, 5400, 9800, 760, 3120, 14_400, 990][s]
    const sold = at - (s * 4 + 2) * DAY
    for (let p = 1; p <= n; p++) {
      const due = sold + p * MONTH
      if (due < at) continue
      const brand = brands[s % brands.length]!
      items.push({ id: uid('rcv'), ownerId, kind: 'card', source: n > 1 ? `${n}x` : '1x', installment: `${p}/${n}`, brand, registry: regs[k++ % 3], gross: r2(total / n), due, createdAt: sold, status: 'scheduled' })
    }
  }
  const payers: [string, string][] = [['Mercado Bom Preço Ltda', '23.456.789/0001-10'], ['Hotel Paulista S.A.', '34.567.890/0001-21'], ['Eventos Lumière ME', '45.678.901/0001-32'], ['Clínica Bem Estar Ltda', '56.789.012/0001-43'], ['Escola Aprender EIRELI', '67.890.123/0001-54'], ['Coworking Vila Nova', '78.901.234/0001-65']]
  payers.forEach(([payer, doc], i) => {
    const amount = [3_450, 12_800, 6_200, 1_980, 8_750, 2_400][i]
    const due = at + [12, 28, 45, 7, 60, 33][i] * DAY
    items.push({ id: uid('rcv'), ownerId, kind: 'boleto', source: `Boleto · ${payer}`, registry: 'Núclea (CIP) · DDA', payer, payerDoc: doc, barcode: boletoLine(amount, due), gross: amount, due, createdAt: at - (20 - i * 2) * DAY, status: 'scheduled' })
  })
  mutate((dd) => { dd.receivables.push(...items.sort((a, b) => a.due - b.due)) })
}
