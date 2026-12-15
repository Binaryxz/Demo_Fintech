// Transaction engine: every operation = pricing → compliance screening → double-entry posting → tx record → audit.
import type { Asset, Crypto, Fiat } from './assets'
import { isCrypto } from './assets'
import type { Card, DB, JournalLine, PosCharge, Tx, TxType, User, KycApp } from './types'
import { A, audit, custBal, findUser, getDB, mutate, now, patchUser, postJournal, uid } from './store'
import { convert, ratesStore } from './rates'
import { raiseAlerts, screenTx, autoReports } from './compliance'
import { jurisdictionOf } from './jurisdictions'
import { fakeTxHash, randomHex } from './crypto'

export class OpError extends Error {
  reasons: string[]
  constructor(msg: string, reasons: string[] = []) { super(msg); this.reasons = reasons }
}

const usdOf = (amt: number, a: Asset) => convert(amt, a, 'USD')
const r2 = (n: number, a: Asset) => { const dp = isCrypto(a) && a !== 'USDT' && a !== 'USDC' && a !== 'DEPIX' ? 8 : 2; return Math.round(n * 10 ** dp) / 10 ** dp }
const isWeekend = (ts: number) => { const d = new Date(ts).getDay(); return d === 0 || d === 6 }

function line(acct: string, asset: Asset, dr: number, cr: number): JournalLine { return { acct, asset, dr, cr } }
/** carve a tax (IOF) out of the position/settlement credit leg and book it as tax payable */
function withTax(lines: JournalLine[], asset: Asset, tax: number): JournalLine[] {
  if (!tax) return lines
  const i = lines.findIndex((l) => l.asset === asset && l.cr > 0 && (l.acct.startsWith('E:fx_position') || l.acct.startsWith('L:card_scheme')))
  const out = lines.map((l, j) => (j === i ? { ...l, cr: l.cr - tax } : l))
  out.push(line('L:tax:IOF', asset, 0, tax))
  return out
}

/** customer-leg-agnostic swap lines: debitAcct gives `gross` of `from`, fee kept, creditAcct receives `out` of `to` */
function swapLines(debitAcct: string, from: Asset, gross: number, fee: number, feeKey: string, creditAcct: string, to: Asset, out: number): JournalLine[] {
  if (from === to) return [line(debitAcct, from, gross, 0), line(A.rev(feeKey), from, 0, fee), line(creditAcct, to, 0, gross - fee)]
  return [
    line(debitAcct, from, gross, 0), line(A.rev(feeKey), from, 0, fee), line(A.fxpos(from), from, 0, gross - fee),
    line(A.fxpos(to), to, out, 0), line(creditAcct, to, 0, out),
  ]
}

interface ExecInput {
  user: User
  type: TxType
  amount: number
  asset: Asset
  toAmount?: number
  toAsset?: Asset
  fee: number
  feeAsset: Asset
  rate?: number
  rail?: string
  network?: string
  address?: string
  counterparty?: Tx['counterparty']
  description: string
  cardId?: string
  merchant?: string
  mcc?: string
  lines: JournalLine[]
  /** which customer account is debited (out) or credited (in) – used for compliance holds */
  custLeg?: { acct: string; asset: Asset; amount: number; dir: 'in' | 'out' }
  ts?: number
  skipScreen?: boolean
  txHash?: string
  usd?: number
}

export function execTx(d: DB, inp: ExecInput): Tx {
  const ts = inp.ts ?? now()
  const usd = inp.usd ?? usdOf(inp.amount, inp.asset)
  const base = { ts, userId: inp.user.id, type: inp.type, amount: inp.amount, asset: inp.asset, toAmount: inp.toAmount, toAsset: inp.toAsset, fee: inp.fee, feeAsset: inp.feeAsset, rate: inp.rate, rail: inp.rail, network: inp.network, address: inp.address, counterparty: inp.counterparty, description: inp.description, cardId: inp.cardId, merchant: inp.merchant, mcc: inp.mcc, usd, txHash: inp.txHash }
  const sc = inp.skipScreen ? { score: 2, rules: [], decision: 'allow' as const, reasons: [] } : screenTx(d, inp.user, base)
  const tx: Tx = { ...base, id: uid('tx'), status: 'completed', risk: { score: sc.score, rules: sc.rules, decision: sc.decision }, journalIds: [] }

  // balance check for outgoing customer leg
  if (inp.custLeg?.dir === 'out' && sc.decision !== 'block') {
    const bal = custBal(d, inp.user.id, inp.custLeg.asset)
    if (bal + 1e-9 < inp.custLeg.amount) {
      throw new OpError('INSUFFICIENT_FUNDS', [`Balance ${bal.toFixed(2)} ${inp.custLeg.asset} < ${inp.custLeg.amount.toFixed(2)}`])
    }
  }

  if (sc.decision === 'block') {
    tx.status = 'blocked'
    d.txs.unshift(tx)
    raiseAlerts(d, inp.user.id, tx)
    autoReports(d, inp.user, tx)
    audit(d, 'system:aml', 'TX_BLOCKED', tx.id, sc.reasons.join('; '))
    return tx
  }
  if (sc.decision === 'review' && inp.custLeg) {
    const leg = inp.custLeg
    const holdAcct = A.hold(inp.user.id, leg.asset)
    const subst = inp.lines.map((l) => (l.acct === leg.acct ? { ...l, acct: holdAcct } : l))
    if (leg.dir === 'out') {
      const je = postJournal(d, tx.id, `Compliance hold: ${inp.description}`, [line(leg.acct, leg.asset, leg.amount, 0), line(holdAcct, leg.asset, 0, leg.amount)], ts)
      tx.journalIds.push(je.id)
      tx.hold = { acct: holdAcct, asset: leg.asset, amount: leg.amount, dir: 'out', lines: subst }
    } else {
      const je = postJournal(d, tx.id, `Held on receipt: ${inp.description}`, subst, ts)
      tx.journalIds.push(je.id)
      tx.hold = { acct: holdAcct, asset: leg.asset, amount: leg.amount, dir: 'in' }
    }
    tx.status = 'pending_review'
  } else {
    const je = postJournal(d, tx.id, inp.description, inp.lines, ts)
    tx.journalIds.push(je.id)
  }
  d.txs.unshift(tx)
  if (sc.rules.length) { raiseAlerts(d, inp.user.id, tx); autoReports(d, inp.user, tx) }
  return tx
}

function run<T>(fn: (d: DB) => T): T {
  return mutate(fn)
}

function mustUser(d: DB, userId: string) {
  const u = findUser(d, userId)
  if (!u) throw new OpError('USER_NOT_FOUND')
  return u
}

// ---------------------------------------------------------------- operations
export function feeForRail(d: DB, rail: string, amount: number, asset: Asset) {
  const key = rail === 'SWIFT' && (asset === 'USD' || asset === 'EUR') && d.fees.rails['SWIFT_' + asset] ? 'SWIFT_' + asset : rail
  const f = d.fees.rails[key] ?? { fixedUSD: 0, pct: 0 }
  return r2(convert(f.fixedUSD, 'USD', asset) + (amount * f.pct) / 100, asset)
}

export function deposit(userId: string, asset: Asset, amount: number, rail: string, from = 'External account', ts?: number, opts: { network?: string; skipScreen?: boolean } = {}) {
  return run((d) => {
    const u = mustUser(d, userId)
    const crypto = isCrypto(asset)
    return execTx(d, {
      user: u, type: crypto ? 'crypto_receive' : 'deposit', amount, asset, fee: 0, feeAsset: asset, rail, network: opts.network,
      counterparty: { name: from }, description: crypto ? `Received ${asset} via ${opts.network ?? rail}` : `Top-up via ${rail}`,
      lines: [line(crypto ? A.hot(asset) : A.bank(asset), asset, amount, 0), line(A.cust(u.id, asset), asset, 0, amount)],
      custLeg: { acct: A.cust(u.id, asset), asset, amount, dir: 'in' }, ts, skipScreen: opts.skipScreen,
      txHash: crypto ? fakeTxHash(asset === 'BTC' ? '' : '0x') : undefined,
    })
  })
}

export interface SendInput { userId: string; asset: Fiat; amount: number; rail: string; beneficiary: { name: string; account: string; country: string; bank?: string }; reference?: string; ts?: number }
export function sendFiat(inp: SendInput) {
  return run((d) => {
    const u = mustUser(d, inp.userId)
    const fee = feeForRail(d, inp.rail, inp.amount, inp.asset)
    const total = inp.amount + fee
    // internal transfer to another Veltra user by @tag or email
    const dest = inp.rail === 'INTERNAL' ? d.users.find((x) => x.tag === inp.beneficiary.account.replace(/^@/, '') || x.email === inp.beneficiary.account) : undefined
    if (inp.rail === 'INTERNAL' && !dest) throw new OpError('RECIPIENT_NOT_FOUND')
    if (dest && dest.id === u.id) throw new OpError('SELF_TRANSFER')
    const creditAcct = dest ? A.cust(dest.id, inp.asset) : A.bank(inp.asset)
    const tx = execTx(d, {
      user: u, type: 'transfer_out', amount: inp.amount, asset: inp.asset, fee, feeAsset: inp.asset, rail: inp.rail,
      counterparty: dest ? { name: dest.name, account: '@' + dest.tag, country: dest.country } : inp.beneficiary,
      description: `${inp.rail} → ${dest?.name ?? inp.beneficiary.name}${inp.reference ? ' · ' + inp.reference : ''}`,
      lines: [line(A.cust(u.id, inp.asset), inp.asset, total, 0), line(A.rev('transfer'), inp.asset, 0, fee), line(creditAcct, inp.asset, 0, inp.amount)],
      custLeg: { acct: A.cust(u.id, inp.asset), asset: inp.asset, amount: total, dir: 'out' }, ts: inp.ts,
    })
    if (dest && tx.status === 'completed') {
      d.txs.unshift({ ...tx, id: uid('tx'), userId: dest.id, type: 'transfer_in', fee: 0, counterparty: { name: u.name, account: '@' + u.tag, country: u.country }, description: `From ${u.name}`, risk: { score: 0, rules: [], decision: 'allow' } })
    }
    audit(d, u.email, 'TRANSFER', tx.id, `${inp.amount} ${inp.asset} via ${inp.rail} → ${tx.status}`)
    return tx
  })
}

export function quoteFx(d: DB, user: User, from: Asset, to: Asset, amount: number, ts = now()) {
  const crypto = isCrypto(from) || isCrypto(to)
  const ccyPct = crypto ? 0 : Math.max(d.fees.fxCcy?.[from] ?? 0, d.fees.fxCcy?.[to] ?? 0)
  const spreadPct = crypto ? d.fees.cryptoSpread[user.tier] : +(d.fees.fxSpread[user.tier] + ccyPct + (isWeekend(ts) ? d.fees.fxWeekendMarkup : 0)).toFixed(4)
  const fee = r2((amount * spreadPct) / 100, from)
  const iofPct = jurisdictionOf(user.country) === 'BR' && from === 'BRL' && !crypto ? d.fees.iof.fxPct : 0
  const iof = r2((amount * iofPct) / 100, from)
  const mid = convert(1, from, to, ratesStore.get())
  const out = r2((amount - fee - iof) * mid, to)
  return { fee, iof, iofPct, mid, out, spreadPct, effective: out / amount }
}

export function exchange(userId: string, from: Asset, to: Asset, amount: number, ts?: number) {
  return run((d) => {
    const u = mustUser(d, userId)
    if (from === to) throw new OpError('SAME_ASSET')
    const q = quoteFx(d, u, from, to, amount, ts)
    const type: TxType = isCrypto(to) && !isCrypto(from) ? 'crypto_buy' : isCrypto(from) && !isCrypto(to) ? 'crypto_sell' : 'fx'
    const tx = execTx(d, {
      user: u, type, amount, asset: from, toAmount: q.out, toAsset: to, fee: q.fee, feeAsset: from, rate: q.mid,
      description: type === 'fx' ? `Exchanged ${from} → ${to}` : type === 'crypto_buy' ? `Bought ${to}` : `Sold ${from}`,
      lines: withTax(swapLines(A.cust(u.id, from), from, amount, q.fee, isCrypto(from) || isCrypto(to) ? 'crypto_trading' : 'fx_spread', A.cust(u.id, to), to, q.out), from, q.iof),
      custLeg: { acct: A.cust(u.id, from), asset: from, amount, dir: 'out' }, ts,
    })
    audit(d, u.email, 'EXCHANGE', tx.id, `${amount} ${from} → ${q.out} ${to}`)
    return tx
  })
}

export function networkFee(d: DB, asset: Crypto, network: string) {
  return r2(convert(d.fees.network[network] ?? 1, 'USD', asset), asset)
}

export function sendCrypto(userId: string, asset: Crypto, amount: number, network: string, address: string, travel: { name: string; country: string; vasp?: string }, ts?: number) {
  return run((d) => {
    const u = mustUser(d, userId)
    const fee = networkFee(d, asset, network)
    const total = amount + fee
    const tx = execTx(d, {
      user: u, type: 'crypto_send', amount, asset, fee, feeAsset: asset, network, address,
      counterparty: { name: travel.name, country: travel.country, bank: travel.vasp }, description: `Sent ${asset} on ${network}`,
      lines: [line(A.cust(u.id, asset), asset, total, 0), line(A.rev('network'), asset, 0, fee), line(A.hot(asset), asset, 0, amount)],
      custLeg: { acct: A.cust(u.id, asset), asset, amount: total, dir: 'out' }, ts, txHash: fakeTxHash(asset === 'BTC' ? '' : '0x'),
    })
    audit(d, u.email, 'CRYPTO_WITHDRAW', tx.id, `${amount} ${asset} → ${address.slice(0, 10)}… (${tx.status})`)
    return tx
  })
}

/** On-ramp: user pays fiat (PIX / card / bank) → stablecoin/crypto delivered to own wallet or external address */
export function onRamp(userId: string, opts: { fiat: Fiat; amount: number; crypto: Crypto; network: string; address?: string; source: 'PIX' | 'BALANCE' | 'CARD'; ts?: number }) {
  return run((d) => {
    const u = mustUser(d, userId)
    const pct = d.fees.ramp.onPct
    const fee = r2(Math.max((opts.amount * pct) / 100, convert(d.fees.ramp.minUSD, 'USD', opts.fiat)), opts.fiat)
    const mid = convert(1, opts.fiat, opts.crypto)
    const nf = opts.address ? networkFee(d, opts.crypto, opts.network) : 0
    const out = r2((opts.amount - fee) * mid - nf, opts.crypto)
    if (out <= 0) throw new OpError('AMOUNT_TOO_LOW')
    const debitAcct = opts.source === 'BALANCE' ? A.cust(u.id, opts.fiat) : A.bank(opts.fiat)
    const creditAcct = opts.address ? A.hot(opts.crypto) : A.cust(u.id, opts.crypto)
    const lines = [
      line(debitAcct, opts.fiat, opts.amount, 0), line(A.rev('ramp'), opts.fiat, 0, fee), line(A.fxpos(opts.fiat), opts.fiat, 0, opts.amount - fee),
      line(A.fxpos(opts.crypto), opts.crypto, out + nf, 0), line(A.rev('network'), opts.crypto, 0, nf), line(creditAcct, opts.crypto, 0, out),
    ]
    const tx = execTx(d, {
      user: u, type: 'onramp', amount: opts.amount, asset: opts.fiat, toAmount: out, toAsset: opts.crypto, fee, feeAsset: opts.fiat, rate: mid,
      rail: opts.source, network: opts.network, address: opts.address, counterparty: { name: u.name, country: u.country },
      description: `On-ramp ${opts.fiat} → ${opts.crypto}${opts.address ? ' (external wallet)' : ''}`, lines,
      custLeg: opts.source === 'BALANCE' ? { acct: debitAcct, asset: opts.fiat, amount: opts.amount, dir: 'out' } : undefined,
      ts: opts.ts, txHash: opts.address ? fakeTxHash() : undefined,
    })
    audit(d, u.email, 'ONRAMP', tx.id, `${opts.amount} ${opts.fiat} → ${out} ${opts.crypto}`)
    return tx
  })
}

/** Off-ramp: crypto (from balance or external deposit) → fiat paid out by PIX/SEPA/ACH or credited to balance */
export function offRamp(userId: string, opts: { crypto: Crypto; amount: number; fiat: Fiat; source: 'BALANCE' | 'EXTERNAL'; payout: 'BALANCE' | 'PIX' | 'SEPA' | 'ACH' | 'FPS' | 'SPEI'; payoutTo?: string; network?: string; ts?: number }) {
  return run((d) => {
    const u = mustUser(d, userId)
    const mid = convert(1, opts.crypto, opts.fiat)
    const gross = r2(opts.amount * mid, opts.fiat)
    const fee = r2(Math.max((gross * d.fees.ramp.offPct) / 100, convert(d.fees.ramp.minUSD, 'USD', opts.fiat)), opts.fiat)
    const out = r2(gross - fee, opts.fiat)
    const debitAcct = opts.source === 'BALANCE' ? A.cust(u.id, opts.crypto) : A.hot(opts.crypto)
    const creditAcct = opts.payout === 'BALANCE' ? A.cust(u.id, opts.fiat) : A.bank(opts.fiat)
    const lines = [
      line(debitAcct, opts.crypto, opts.amount, 0), line(A.fxpos(opts.crypto), opts.crypto, 0, opts.amount),
      line(A.fxpos(opts.fiat), opts.fiat, gross, 0), line(A.rev('ramp'), opts.fiat, 0, fee), line(creditAcct, opts.fiat, 0, out),
    ]
    const tx = execTx(d, {
      user: u, type: 'offramp', amount: opts.amount, asset: opts.crypto, toAmount: out, toAsset: opts.fiat, fee, feeAsset: opts.fiat, rate: mid,
      rail: opts.payout, network: opts.network, counterparty: { name: u.name, account: opts.payoutTo, country: u.country },
      description: `Off-ramp ${opts.crypto} → ${opts.fiat} (${opts.payout})`, lines,
      custLeg: opts.source === 'BALANCE' ? { acct: debitAcct, asset: opts.crypto, amount: opts.amount, dir: 'out' } : { acct: creditAcct, asset: opts.fiat, amount: out, dir: 'in' },
      ts: opts.ts, txHash: opts.source === 'EXTERNAL' ? fakeTxHash() : undefined,
    })
    audit(d, u.email, 'OFFRAMP', tx.id, `${opts.amount} ${opts.crypto} → ${out} ${opts.fiat}`)
    return tx
  })
}

// ---------------------------------------------------------------- cards
export function genPan(brand: 'VISA' | 'MASTERCARD') {
  const prefix = brand === 'VISA' ? '4' + String(Math.floor(10000 + Math.random() * 89999)) : '5' + String(Math.floor(1 + Math.random() * 5)) + String(Math.floor(1000 + Math.random() * 8999))
  let body = prefix
  while (body.length < 15) body += Math.floor(Math.random() * 10)
  // Luhn check digit
  let sum = 0
  for (let i = 0; i < 15; i++) {
    let n = +body[14 - i]
    if (i % 2 === 0) { n *= 2; if (n > 9) n -= 9 }
    sum += n
  }
  return body + ((10 - (sum % 10)) % 10)
}

export function issueCard(userId: string, opts: { kind: Card['kind']; form: Card['form']; brand: Card['brand']; design: Card['design']; fundingAsset: Asset; label?: string; limits?: Card['limits']; actor?: string }) {
  return run((d) => {
    const u = mustUser(d, userId)
    if (u.kycLevel < 2) throw new OpError('KYC_LEVEL_2_REQUIRED')
    const dt = new Date()
    const card: Card = {
      id: uid('card'), userId, kind: opts.kind, form: opts.form, brand: opts.brand, pan: genPan(opts.brand),
      exp: `${String(dt.getMonth() + 1).padStart(2, '0')}/${String((dt.getFullYear() + 4) % 100)}`, cvv: String(Math.floor(100 + Math.random() * 900)),
      holder: u.name.toUpperCase(), status: opts.form === 'physical' ? 'shipping' : 'active', design: opts.design, fundingAsset: opts.fundingAsset,
      limits: opts.limits ?? { perTxUSD: 5000, dailyUSD: 10000, atmUSD: 1000 }, controls: { online: true, contactless: true, atm: true, abroad: true, magstripe: false, gambling: false },
      createdAt: now(), spentToday: 0, label: opts.label ?? (opts.kind === 'crypto' ? 'Crypto Card' : 'Debit Card'),
    }
    if (opts.kind === 'crypto') {
      card.prepaid = true
      card.wallets = { applePay: true, googlePay: true }
      card.threeDS = true
      const issue = d.fees.card.cryptoIssueUSD ?? 0
      if (issue > 0) {
        const fa = isCrypto(opts.fundingAsset) ? opts.fundingAsset : 'USDT'
        const fee = r2(convert(issue, 'USD', fa), fa)
        if (custBal(d, u.id, fa) < fee) throw new OpError('INSUFFICIENT_FUNDS', [`Issuance fee ${fee} ${fa}`])
        postJournal(d, card.id, 'Crypto card issuance fee', [line(A.cust(u.id, fa), fa, fee, 0), line(A.rev('card_issuance'), fa, 0, fee)])
      }
    }
    if (opts.form === 'physical' && d.fees.card.physicalIssueUSD > 0) {
      const fee = r2(convert(d.fees.card.physicalIssueUSD, 'USD', 'BRL'), 'BRL')
      if (custBal(d, u.id, 'BRL') >= fee) postJournal(d, card.id, 'Physical card issuance fee', [line(A.cust(u.id, 'BRL'), 'BRL', fee, 0), line(A.rev('card_issuance'), 'BRL', 0, fee)])
    }
    d.cards.push(card)
    audit(d, opts.actor ?? u.email, 'CARD_ISSUED', card.id, `${u.email} · ${opts.kind}/${opts.form} ${opts.brand} ••${card.pan.slice(-4)}`)
    return card
  })
}

/** prepaid USD balance loaded on a crypto card */
export function cardBalance(d: DB, cardId: string) {
  return -(d.balances[A.card(cardId)]?.USD ?? 0)
}

/** load a crypto card from a stablecoin pocket (USDT / USDC / DePix) */
export function topUpCard(cardId: string, asset: Asset, amount: number, ts?: number) {
  return run((d) => {
    const card = d.cards.find((c) => c.id === cardId)
    if (!card) throw new OpError('CARD_NOT_FOUND')
    if (card.kind !== 'crypto') throw new OpError('NOT_CRYPTO_CARD')
    if (card.status === 'cancelled') throw new OpError('CARD_DECLINED', ['Card cancelled'])
    if (!(amount > 0)) throw new OpError('INVALID_AMOUNT')
    const u = mustUser(d, card.userId)
    const fee = r2((amount * (d.fees.card.topUpPct ?? 0)) / 100, asset)
    const out = r2(convert(amount - fee, asset, 'USD'), 'USD')
    const lines = swapLines(A.cust(u.id, asset), asset, amount, fee, 'card_topup', A.card(card.id), 'USD', out)
    const tx = execTx(d, {
      user: u, type: 'card_topup', amount, asset, toAmount: out, toAsset: 'USD', fee, feeAsset: asset, rate: convert(1, asset, 'USD'),
      rail: card.brand, cardId: card.id, counterparty: { name: `${card.label} ••${card.pan.slice(-4)}`, country: u.country },
      description: `Card top-up ${asset} → USD ••${card.pan.slice(-4)}`, lines, custLeg: { acct: A.cust(u.id, asset), asset, amount, dir: 'out' }, ts,
    })
    audit(d, u.email, 'CARD_TOPUP', tx.id, `${amount} ${asset} → ${out} USD`)
    return tx
  })
}

export function updateCard(cardId: string, patch: Partial<Card>, actor = 'user') {
  return run((d) => {
    const i = d.cards.findIndex((c) => c.id === cardId)
    if (i < 0) throw new OpError('CARD_NOT_FOUND')
    d.cards[i] = { ...d.cards[i], ...patch, controls: { ...d.cards[i].controls, ...(patch.controls ?? {}) }, limits: { ...d.cards[i].limits, ...(patch.limits ?? {}) } }
    audit(d, actor, 'CARD_UPDATE', cardId, Object.keys(patch).join(','))
  })
}

export const MERCHANTS = [
  { name: 'Amazon EU', ccy: 'EUR', mcc: '5942', country: 'DE', online: true },
  { name: 'Uber Trip', ccy: 'USD', mcc: '4121', country: 'US', online: true },
  { name: 'Starbucks Lisboa', ccy: 'EUR', mcc: '5814', country: 'PT', online: false },
  { name: 'Pão de Açúcar', ccy: 'BRL', mcc: '5411', country: 'BR', online: false },
  { name: 'Apple.com', ccy: 'USD', mcc: '5732', country: 'US', online: true },
  { name: 'Harrods London', ccy: 'GBP', mcc: '5311', country: 'GB', online: false },
  { name: 'Tmall 天猫', ccy: 'CNY', mcc: '5399', country: 'CN', online: true },
  { name: 'Iberia Airlines', ccy: 'EUR', mcc: '3075', country: 'ES', online: true },
  { name: 'iFood', ccy: 'BRL', mcc: '5812', country: 'BR', online: true },
  { name: 'Netflix', ccy: 'USD', mcc: '4899', country: 'US', online: true },
  { name: 'Lucky Spin Casino', ccy: 'EUR', mcc: '7995', country: 'MT', online: true },
  { name: 'ATM Banco24Horas', ccy: 'BRL', mcc: '6011', country: 'BR', online: false },
  { name: 'Uniqlo Tokyo', ccy: 'JPY', mcc: '5651', country: 'JP', online: false },
  { name: 'OXXO México', ccy: 'MXN', mcc: '5499', country: 'MX', online: false },
] as const

export function cardPurchase(cardId: string, m: { name: string; ccy: Asset; mcc: string; country: string; online: boolean }, amount: number, ts?: number) {
  return run((d) => {
    const card = d.cards.find((c) => c.id === cardId)
    if (!card) throw new OpError('CARD_NOT_FOUND')
    const u = mustUser(d, card.userId)
    const usd = usdOf(amount, m.ccy)
    const deny = (reason: string) => { throw new OpError('CARD_DECLINED', [reason]) }
    if (card.status !== 'active') deny(`Card ${card.status}`)
    if (m.online && !card.controls.online) deny('Online payments disabled')
    if (!m.online && !card.controls.contactless && m.mcc !== '6011') deny('Contactless disabled')
    if (m.mcc === '6011' && !card.controls.atm) deny('ATM withdrawals disabled')
    if (m.mcc === '7995' && !card.controls.gambling) deny('Gambling MCC blocked by user control')
    if (m.country !== u.country && !card.controls.abroad) deny('Foreign transactions disabled')
    if (usd > card.limits.perTxUSD) deny('Per-transaction limit exceeded')
    if (card.spentToday + usd > card.limits.dailyUSD) deny('Daily card limit exceeded')
    // choose funding: crypto card → funding asset; debit → same-currency pocket if enough, else funding asset (auto-FX)
    if (card.prepaid) return prepaidPurchase(d, card, u, m, amount, usd, ts)
    let fund: Asset = card.fundingAsset
    if (card.kind === 'debit' && custBal(d, u.id, m.ccy) >= amount) fund = m.ccy
    let feePct = 0
    if (card.kind === 'crypto') feePct = d.fees.card.cryptoCardPct
    else if (fund !== m.ccy) feePct = d.fees.card.intlFxPct + (isWeekend(ts ?? now()) ? d.fees.fxWeekendMarkup : 0)
    if (m.mcc === '6011' && usd > d.fees.card.atmFreeUSD) feePct += d.fees.card.atmPct
    const base = fund === m.ccy ? amount : r2(convert(amount, m.ccy, fund), fund)
    const fee = r2((base * feePct) / 100, fund)
    const iof = jurisdictionOf(u.country) === 'BR' && m.country !== 'BR' ? r2((base * d.fees.iof.cardIntlPct) / 100, fund) : 0
    const gross = base + fee + iof
    const lines = fund === m.ccy
      ? [line(A.cust(u.id, fund), fund, gross, 0), line(A.rev('card'), fund, 0, fee), line(A.scheme(m.ccy), m.ccy, 0, amount), ...(iof ? [line('L:tax:IOF', fund, 0, iof)] : [])]
      : withTax(swapLines(A.cust(u.id, fund), fund, gross, fee, 'card', A.scheme(m.ccy), m.ccy, amount), fund, iof)
    const tx = execTx(d, {
      user: u, type: 'card', amount: gross, asset: fund, toAmount: amount, toAsset: m.ccy, fee, feeAsset: fund, rate: fund === m.ccy ? 1 : convert(1, fund, m.ccy),
      rail: card.brand, merchant: m.name, mcc: m.mcc, counterparty: { name: m.name, country: m.country }, cardId: card.id,
      description: `${m.name}${m.mcc === '6011' ? ' (ATM)' : ''}`, lines, custLeg: { acct: A.cust(u.id, fund), asset: fund, amount: gross, dir: 'out' }, ts, usd,
    })
    if (tx.status === 'pending_review') {
      // card auth cannot wait → decline and release hold
      releaseHold(d, tx, false, 'system')
      tx.status = 'rejected'
    }
    if (tx.status === 'completed') { const ci = d.cards.findIndex((c) => c.id === card.id); d.cards[ci] = { ...d.cards[ci], spentToday: d.cards[ci].spentToday + usd } }
    return tx
  })
}

// ---------------------------------------------------------------- compliance actions
function prepaidPurchase(d: DB, card: Card, u: User, m: { name: string; ccy: Asset; mcc: string; country: string; online: boolean }, amount: number, usd: number, ts?: number) {
  let feePct = d.fees.card.cryptoCardPct
  if (m.mcc === '6011' && usd > d.fees.card.atmFreeUSD) feePct += d.fees.card.atmPct
  const base = m.ccy === 'USD' ? amount : r2(convert(amount, m.ccy, 'USD'), 'USD')
  const fee = r2((base * feePct) / 100, 'USD')
  const gross = r2(base + fee, 'USD')
  const bal = cardBalance(d, card.id)
  if (bal + 1e-9 < gross) throw new OpError('CARD_DECLINED', [`Insufficient card balance ${bal.toFixed(2)} USD`])
  const lines = swapLines(A.card(card.id), 'USD', gross, fee, 'card', A.scheme(m.ccy), m.ccy, amount)
  const tx = execTx(d, {
    user: u, type: 'card', amount: gross, asset: 'USD', toAmount: amount, toAsset: m.ccy, fee, feeAsset: 'USD', rate: convert(1, 'USD', m.ccy),
    rail: card.brand, merchant: m.name, mcc: m.mcc, counterparty: { name: m.name, country: m.country }, cardId: card.id,
    description: `${m.name}${m.mcc === '6011' ? ' (ATM)' : ''}${m.online && card.threeDS ? ' · 3DS' : ''}`, lines, ts, usd,
  })
  if (tx.status === 'pending_review') {
    // card auth cannot wait → reverse and decline
    const je = postJournal(d, tx.id, `Authorization reversed: ${tx.description}`, lines.map((l) => ({ ...l, dr: l.cr, cr: l.dr })))
    tx.journalIds = [...tx.journalIds, je.id]
    tx.status = 'rejected'
  }
  if (tx.status === 'completed') { const ci = d.cards.findIndex((c) => c.id === card.id); d.cards[ci] = { ...d.cards[ci], spentToday: d.cards[ci].spentToday + usd } }
  return tx
}

export function releaseHold(d: DB, tx: Tx, approve: boolean, actor: string) {
  if (!tx.hold) return
  const h = tx.hold
  const custAcct = A.cust(tx.userId, h.asset)
  let je
  if (h.dir === 'out') {
    je = approve ? postJournal(d, tx.id, `Hold released (approved): ${tx.description}`, h.lines!) : postJournal(d, tx.id, `Hold reversed (rejected): ${tx.description}`, [line(h.acct, h.asset, h.amount, 0), line(custAcct, h.asset, 0, h.amount)])
  } else {
    je = approve ? postJournal(d, tx.id, `Inbound funds released: ${tx.description}`, [line(h.acct, h.asset, h.amount, 0), line(custAcct, h.asset, 0, h.amount)]) : postJournal(d, tx.id, `Inbound funds returned to sender: ${tx.description}`, [line(h.acct, h.asset, h.amount, 0), line(isCrypto(h.asset) ? A.hot(h.asset) : A.bank(h.asset), h.asset, 0, h.amount)])
  }
  tx.journalIds = [...tx.journalIds, je.id]
  tx.hold = undefined
  audit(d, actor, approve ? 'HOLD_APPROVED' : 'HOLD_REJECTED', tx.id, tx.description)
}

export function decideTx(txId: string, approve: boolean, actor: string) {
  return run((d) => {
    const i = d.txs.findIndex((t) => t.id === txId)
    if (i < 0) throw new OpError('TX_NOT_FOUND')
    const tx = { ...d.txs[i] }
    if (tx.status !== 'pending_review') throw new OpError('NOT_PENDING')
    releaseHold(d, tx, approve, actor)
    tx.status = approve ? 'completed' : 'rejected'
    d.txs[i] = tx
  })
}

export function reverseTx(txId: string, actor: string) {
  return run((d) => {
    const i = d.txs.findIndex((t) => t.id === txId)
    const tx = d.txs[i]
    if (!tx || tx.status !== 'completed') throw new OpError('NOT_REVERSIBLE')
    const entries = d.journal.filter((j) => tx.journalIds.includes(j.id))
    const lines = entries.flatMap((e) => e.lines.map((l) => ({ ...l, dr: l.cr, cr: l.dr })))
    const je = postJournal(d, tx.id, `REVERSAL of ${tx.id}`, lines)
    d.txs[i] = { ...tx, status: 'reversed', journalIds: [...tx.journalIds, je.id] }
    audit(d, actor, 'TX_REVERSED', tx.id, tx.description)
  })
}

export function adminAdjust(userId: string, asset: Asset, amount: number, reason: string, actor: string) {
  return run((d) => {
    const u = mustUser(d, userId)
    const lines = amount >= 0
      ? [line(A.capital(asset), asset, amount, 0), line(A.cust(u.id, asset), asset, 0, amount)]
      : [line(A.cust(u.id, asset), asset, -amount, 0), line(A.capital(asset), asset, 0, -amount)]
    const je = postJournal(d, 'adj', `Manual adjustment: ${reason}`, lines)
    const tx: Tx = { id: uid('tx'), ts: now(), userId, type: 'adjustment', status: 'completed', amount: Math.abs(amount), asset, fee: 0, feeAsset: asset, description: `Adjustment: ${reason}`, risk: { score: 0, rules: [], decision: 'allow' }, journalIds: [je.id], usd: usdOf(Math.abs(amount), asset) }
    d.txs.unshift(tx)
    audit(d, actor, 'MANUAL_ADJUSTMENT', userId, `${amount} ${asset}: ${reason}`)
  })
}

// ---------------------------------------------------------------- POS (crypto / PIX terminal)
export function crc16(str: string) {
  let crc = 0xffff
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1
  }
  return (crc & 0xffff).toString(16).toUpperCase().padStart(4, '0')
}
/** EMV® BR Code (PIX copia-e-cola) — simulated key */
export function pixPayload(key: string, name: string, city: string, amount: number, txid: string) {
  const f = (id: string, v: string) => id + String(v.length).padStart(2, '0') + v
  const mai = f('00', 'br.gov.bcb.pix') + f('01', key)
  const p = f('00', '01') + f('01', '12') + f('26', mai) + f('52', '0000') + f('53', '986') + f('54', amount.toFixed(2)) + f('58', 'BR') + f('59', name.slice(0, 25)) + f('60', city.slice(0, 15)) + f('62', f('05', txid.slice(0, 25)))
  return p + '6304' + crc16(p + '6304')
}

function chargeFees(d: DB, m: { settlementAsset: string }, amountBRL: number, method: PosCharge['method'], installments = 1) {
  const p = d.fees.pos
  const mdrPct = method === 'PIX' ? p.mdrPix : method === 'DEBIT' ? p.mdrDebit : method === 'CREDIT' ? p.mdrCredit + Math.max(0, installments - 1) * p.mdrInstallment : p.mdrPix
  const mdr = r2((amountBRL * mdrPct) / 100, 'BRL')
  const settleAsset = m.settlementAsset as Asset
  const settleAmount = r2(convert(amountBRL - mdr, 'BRL', settleAsset) * (1 - p.conversionPct / 100), settleAsset)
  return { mdr, mdrPct, settleAsset, settleAmount, rate: convert(1, 'BRL', settleAsset) }
}

/** Shopper pays in BRL (PIX, debit or credit); the merchant is settled in USDT / USDC / DePix. */
export function createCharge(merchantId: string, terminalId: string, amountBRL: number, method: PosCharge['method'], opts: { installments?: number; description?: string } = {}) {
  return run((d) => {
    const m = d.merchants.find((x) => x.id === merchantId)
    if (!m) throw new OpError('MERCHANT_NOT_FOUND')
    if (!(amountBRL >= 1)) throw new OpError('AMOUNT_TOO_LOW')
    const installments = method === 'CREDIT' ? Math.min(12, Math.max(1, opts.installments ?? 1)) : 1
    const f = chargeFees(d, m, amountBRL, method, installments)
    const id = uid('chg')
    const payload = method === 'PIX' ? pixPayload(m.taxId, m.name, 'SAO PAULO', amountBRL, id.replace('_', '')) : method === 'LINK' ? `#/pay/${id}` : 'NFC'
    const c: PosCharge = {
      id, merchantId, terminalId, amountBRL, method, installments, description: opts.description, network: m.settlementNetwork, payAsset: 'BRL', payAmount: amountBRL,
      settleAsset: f.settleAsset, settleAmount: f.settleAmount, mdr: f.mdr, rate: f.rate, status: 'awaiting', payload, createdAt: now(), expiresAt: now() + (method === 'LINK' ? 7 * 86400_000 : 15 * 60_000),
    }
    d.charges.unshift(c)
    audit(d, 'pos:' + terminalId, 'POS_CHARGE_CREATED', id, `${amountBRL} BRL via ${method}`)
    return c
  })
}

/** Shopper picks how to pay a payment link (or switches method on the terminal). */
export function chooseChargeMethod(chargeId: string, method: 'PIX' | 'DEBIT' | 'CREDIT', installments = 1) {
  return run((d) => {
    const i = d.charges.findIndex((c) => c.id === chargeId)
    const c = d.charges[i]
    if (!c || c.status !== 'awaiting') throw new OpError('CHARGE_NOT_PAYABLE')
    const m = d.merchants.find((x) => x.id === c.merchantId)!
    const inst = method === 'CREDIT' ? Math.min(12, Math.max(1, installments)) : 1
    const f = chargeFees(d, m, c.amountBRL, method, inst)
    const payload = method === 'PIX' ? pixPayload(m.taxId, m.name, 'SAO PAULO', c.amountBRL, c.id.replace('_', '')) : c.payload
    d.charges[i] = { ...c, method, installments: inst, mdr: f.mdr, settleAsset: f.settleAsset, settleAmount: f.settleAmount, rate: f.rate, payload }
    return d.charges[i]
  })
}

/** Card payment on a charge. If the PAN belongs to a Veltra card, the shopper's card is charged too. */
export function payChargeWithCard(chargeId: string, card: { pan: string; online: boolean }, ts?: number) {
  const pan = card.pan.replace(/\D/g, '')
  const d0 = getDB()
  const c = d0.charges.find((x) => x.id === chargeId)
  if (!c || c.status !== 'awaiting') throw new OpError('CHARGE_NOT_PAYABLE')
  if (pan.length < 13 || !luhnOk(pan)) throw new OpError('CARD_DECLINED', ['Invalid card number'])
  const m = d0.merchants.find((x) => x.id === c.merchantId)!
  const own = d0.cards.find((x) => x.pan === pan && x.status !== 'cancelled')
  if (own) {
    const tx = cardPurchase(own.id, { name: m.name, ccy: 'BRL', mcc: m.mcc, country: 'BR', online: card.online }, c.amountBRL, ts)
    if (tx.status !== 'completed') throw new OpError('CARD_DECLINED', [tx.status])
  }
  mutate((d) => { const i = d.charges.findIndex((x) => x.id === chargeId); d.charges[i] = { ...d.charges[i], cardLast4: pan.slice(-4) } })
  return settleCharge(chargeId, ts)
}

function luhnOk(pan: string) {
  let sum = 0
  for (let i = 0; i < pan.length; i++) {
    let n = +pan[pan.length - 1 - i]
    if (i % 2) { n *= 2; if (n > 9) n -= 9 }
    sum += n
  }
  return sum % 10 === 0
}

export function settleCharge(chargeId: string, ts?: number) {
  return run((d) => {
    const i = d.charges.findIndex((c) => c.id === chargeId)
    const c = i >= 0 ? { ...d.charges[i] } : undefined
    if (!c || c.status !== 'awaiting' || c.method === 'LINK') throw new OpError('CHARGE_NOT_PAYABLE')
    const m = d.merchants.find((x) => x.id === c.merchantId)!
    const owner = mustUser(d, m.ownerId)
    // shopper pays BRL (PIX → bank, card → scheme receivable) → MDR → convert → stablecoin to merchant
    const inAcct = c.method === 'PIX' ? A.bank('BRL') : A.scheme('BRL')
    const lines: JournalLine[] = [
      line(inAcct, 'BRL', c.amountBRL, 0), line(A.rev('pos_mdr'), 'BRL', 0, c.mdr),
      line(A.fxpos('BRL'), 'BRL', 0, c.amountBRL - c.mdr), line(A.fxpos(c.settleAsset), c.settleAsset, c.settleAmount, 0), line(A.cust(owner.id, c.settleAsset), c.settleAsset, 0, c.settleAmount),
    ]
    const t = ts ?? now()
    const label = c.method === 'CREDIT' ? `Credit${(c.installments ?? 1) > 1 ? ` ${c.installments}x` : ''}` : c.method === 'DEBIT' ? 'Debit' : 'PIX'
    const tx = execTx(d, {
      user: owner, type: 'pos', amount: c.amountBRL, asset: 'BRL', toAmount: c.settleAmount, toAsset: c.settleAsset, fee: c.mdr, feeAsset: 'BRL', rate: c.rate,
      rail: c.method, network: c.network, merchant: m.name, counterparty: { name: `POS ${c.terminalId.slice(-4)} · ${label}${c.cardLast4 ? ' ••' + c.cardLast4 : ''}` },
      description: `POS sale ${label} → settled in ${c.settleAsset}`, lines, ts: t, skipScreen: true, txHash: fakeTxHash(),
    })
    d.charges[i] = { ...c, status: 'paid', paidAt: t, txHash: tx.txHash }
    audit(d, 'pos:' + c.terminalId, 'POS_CHARGE_PAID', c.id, `${c.amountBRL} BRL (${label}) → ${c.settleAmount} ${c.settleAsset}`)
    return tx
  })
}

export function refundCharge(chargeId: string, actor: string) {
  return run((d) => {
    const i = d.charges.findIndex((c) => c.id === chargeId)
    const c = d.charges[i]
    if (!c || c.status !== 'paid') throw new OpError('NOT_REFUNDABLE')
    const tx = d.txs.find((t) => t.type === 'pos' && t.ts === c.paidAt && t.toAsset === c.settleAsset)
    d.charges[i] = { ...c, status: 'refunded' }
    if (tx) {
      const entries = d.journal.filter((j) => tx.journalIds.includes(j.id))
      postJournal(d, tx.id, `POS refund ${c.id}`, entries.flatMap((e) => e.lines.map((l) => ({ ...l, dr: l.cr, cr: l.dr }))))
      const ti = d.txs.findIndex((t) => t.id === tx.id)
      d.txs[ti] = { ...tx, status: 'reversed' }
    }
    audit(d, actor, 'POS_REFUND', c.id, `${c.amountBRL} BRL`)
  })
}

// ---------------------------------------------------------------- KYC / KYB decisions
export function decideKyc(appId: string, decision: 'approved' | 'rejected' | 'info_requested', actor: string, note?: string) {
  return run((d) => {
    const i = d.kyc.findIndex((k) => k.id === appId)
    const app: KycApp = { ...d.kyc[i] }
    app.status = decision
    app.decidedAt = now()
    app.reviewer = actor
    if (note) app.notes = [...app.notes, { ts: now(), by: actor, text: note }]
    d.kyc[i] = app
    patchUser(d, app.userId, (u) => ({
      kycStatus: decision === 'approved' ? 'approved' : decision === 'rejected' ? 'rejected' : 'review',
      kycLevel: decision === 'approved' ? (Math.max(u.kycLevel, app.level) as 0 | 1 | 2 | 3) : u.kycLevel,
      riskScore: app.riskScore, riskLevel: app.riskLevel, status: decision === 'approved' && u.status === 'pending' ? 'active' : u.status,
    }))
    audit(d, actor, `${app.kind}_${decision.toUpperCase()}`, app.userId, note ?? '')
  })
}
