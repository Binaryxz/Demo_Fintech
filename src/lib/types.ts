import type { Asset, Crypto, Fiat } from './assets'

export type Role = 'customer' | 'merchant' | 'admin' | 'compliance' | 'support'
export type Tier = 'standard' | 'plus' | 'premium' | 'metal'
export type KycStatus = 'none' | 'pending' | 'review' | 'approved' | 'rejected'
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical'

export interface Device { id: string; label: string; firstSeen: number; lastSeen: number; trusted: boolean; ip: string }
export interface SecurityEvent { id: string; ts: number; type: string; detail: string; ip: string }

export interface User {
  id: string
  type: 'individual' | 'business'
  name: string
  email: string
  phone: string
  country: string
  dob?: string
  docNumber?: string
  tag: string // @handle for internal transfers
  password: string
  pin: string
  role: Role
  status: 'active' | 'frozen' | 'closed' | 'pending'
  tier: Tier
  kycStatus: KycStatus
  kycLevel: 0 | 1 | 2 | 3
  riskScore: number
  riskLevel: RiskLevel
  pep: boolean
  createdAt: number
  twoFA: boolean
  totpSecret?: string
  antiPhishing?: string
  failedLogins: number
  lockedUntil?: number
  devices: Device[]
  security: SecurityEvent[]
  whitelist: { id: string; asset: Crypto; network: string; address: string; label: string; addedAt: number }[]
  pixKeys: { type: 'cpf' | 'email' | 'phone' | 'random' | 'cnpj'; value: string }[]
  limitsOverrideUSD?: number
  businessName?: string
  notes?: string[]
}

export interface JournalLine { acct: string; asset: Asset; dr: number; cr: number }
export interface JournalEntry { id: string; ts: number; ref: string; memo: string; lines: JournalLine[]; hash: string; prevHash: string }

export type TxType =
  | 'deposit' | 'withdrawal' | 'transfer_out' | 'transfer_in' | 'fx' | 'crypto_buy' | 'crypto_sell'
  | 'crypto_send' | 'crypto_receive' | 'onramp' | 'offramp' | 'card' | 'card_topup' | 'pos' | 'fee' | 'refund' | 'adjustment'
  | 'loan_disbursement' | 'loan_payment' | 'anticipation'

export type TxStatus = 'completed' | 'pending_review' | 'blocked' | 'failed' | 'reversed' | 'rejected'

export interface Tx {
  id: string
  ts: number
  userId: string
  type: TxType
  status: TxStatus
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
  txHash?: string
  counterparty?: { name: string; account?: string; country?: string; bank?: string }
  description: string
  cardId?: string
  merchant?: string
  mcc?: string
  risk: { score: number; rules: string[]; decision: 'allow' | 'review' | 'block' }
  journalIds: string[]
  hold?: { acct: string; asset: Asset; amount: number; dir: 'in' | 'out'; lines?: JournalLine[] }
  usd: number
}

export interface Card {
  id: string
  userId: string
  kind: 'debit' | 'crypto'
  form: 'virtual' | 'physical' | 'disposable'
  brand: 'VISA' | 'MASTERCARD'
  pan: string
  exp: string
  cvv: string
  holder: string
  status: 'active' | 'frozen' | 'cancelled' | 'shipping'
  design: 'aurora' | 'midnight' | 'mint' | 'metal' | 'gold'
  fundingAsset: Asset
  limits: { perTxUSD: number; dailyUSD: number; atmUSD: number }
  controls: { online: boolean; contactless: boolean; atm: boolean; abroad: boolean; magstripe: boolean; gambling: boolean }
  createdAt: number
  spentToday: number
  label: string
  /** crypto card: prepaid USD balance loaded from stablecoins */
  prepaid?: boolean
  wallets?: { applePay: boolean; googlePay: boolean }
  threeDS?: boolean
}

export interface KycDoc { type: string; name: string; status: 'ok' | 'warn' | 'fail'; checks: Record<string, boolean>; preview?: string }
export interface KycApp {
  id: string
  userId: string
  kind: 'KYC' | 'KYB'
  status: 'draft' | 'pending' | 'review' | 'approved' | 'rejected' | 'info_requested'
  level: 1 | 2 | 3
  submittedAt: number
  decidedAt?: number
  reviewer?: string
  data: Record<string, any>
  docs: KycDoc[]
  liveness?: { score: number; passed: boolean; faceMatch: number; spoofCheck: boolean }
  screening: { sanctions: string[]; pep: boolean; adverseMedia: string[]; watchlists: number }
  riskScore: number
  riskLevel: RiskLevel
  riskFactors: string[]
  notes: { ts: number; by: string; text: string }[]
  ubos?: { name: string; pct: number; country: string; pep: boolean; doc: string }[]
}

export interface Alert {
  id: string
  ts: number
  userId: string
  txId?: string
  rule: string
  severity: RiskLevel
  status: 'open' | 'investigating' | 'escalated' | 'closed_fp' | 'closed_tp' | 'sar_filed'
  score: number
  detail: string
  assignee?: string
  notes: { ts: number; by: string; text: string }[]
  sar?: { ref: string; filedAt: number; agency: string; narrative: string }
}

export interface Terminal { id: string; serial: string; model: string; status: 'online' | 'offline' | 'blocked'; location: string; lastSeen: number }
export interface Merchant {
  id: string
  ownerId: string
  name: string
  taxId: string
  mcc: string
  settlementAsset: 'USDT' | 'USDC' | 'DEPIX' | 'BTC'
  /** network the merchant receives stablecoins on */
  settlementNetwork?: string
  terminals: Terminal[]
  createdAt: number
  status: 'active' | 'suspended'
}
export interface PosCharge {
  id: string
  merchantId: string
  terminalId: string
  amountBRL: number
  /** how the shopper pays; LINK = payment link, shopper picks PIX / debit / credit on the page */
  method: 'PIX' | 'DEBIT' | 'CREDIT' | 'LINK'
  installments?: number
  cardLast4?: string
  description?: string
  network?: string
  payAsset: Asset
  payAmount: number
  settleAsset: Asset
  settleAmount: number
  mdr: number
  rate: number
  status: 'awaiting' | 'paid' | 'expired' | 'refunded' | 'cancelled'
  payload: string
  address?: string
  txHash?: string
  createdAt: number
  paidAt?: number
  expiresAt: number
}

export interface Audit { id: string; ts: number; actor: string; action: string; target: string; ip: string; detail: string; hash: string }

export interface FeeConfig {
  fxSpread: Record<Tier, number>
  fxWeekendMarkup: number
  /** per-currency FX markup % (applied on the higher leg of a fiat pair) */
  fxCcy: Record<string, number>
  cryptoSpread: Record<Tier, number>
  rails: Record<string, { fixedUSD: number; pct: number }>
  ramp: { onPct: number; offPct: number; minUSD: number }
  pos: { mdrPix: number; mdrDebit: number; mdrCredit: number; mdrInstallment: number; conversionPct: number }
  card: { intlFxPct: number; atmFreeUSD: number; atmPct: number; cryptoCardPct: number; physicalIssueUSD: number; cryptoIssueUSD: number; topUpPct: number; monthlyUSD: number }
  network: Record<string, number>
  plans: Record<Tier, number>
  iof: { fxPct: number; cardIntlPct: number }
}

export interface RulesConfig {
  largeTxUSD: number
  holdUSD: number
  velocityCount: number
  velocityWindowMin: number
  structuringLowUSD: number
  structuringHighUSD: number
  structuringCount: number
  newAccountDays: number
  newAccountUSD: number
  travelRuleUSD: number
  passThroughPct: number
  highRiskCountries: string[]
  sanctionedCountries: string[]
  sanctionsList: string[]
  blacklistedAddresses: string[]
  limitsByLevel: Record<number, number>
  pixNightLimitBRL: number
  coeBRL: number
  in1888BRL: number
  ctrUSD: number
  usTravelUSD: number
  euUnhostedEUR: number
  ukAppGBP: number
  deCashEUR: number
  /** smurfing detection */
  smurfWindowH: number
  smurfMinParties: number
  smurfMaxUSD: number
  smurfAggUSD: number
  enabled: Record<string, boolean>
}

export interface RegReport {
  id: string
  ts: number
  type: import('./jurisdictions').ReportType
  jurisdiction: import('./jurisdictions').Jur
  userId?: string
  txId?: string
  alertId?: string
  amountUSD: number
  status: 'draft' | 'filed' | 'acknowledged'
  ref?: string
  filedBy?: string
  filedAt?: number
  narrative: string
}

export interface TicketMsg { ts: number; from: 'customer' | 'agent' | 'system' | 'bot'; author: string; text: string; internal?: boolean }
export interface Ticket {
  id: string
  userId: string
  subject: string
  category: 'card' | 'transfer' | 'pix_med' | 'crypto' | 'kyc' | 'fraud' | 'dispute' | 'account' | 'pos' | 'other'
  priority: 'low' | 'normal' | 'high' | 'urgent'
  status: 'open' | 'pending_customer' | 'pending_agent' | 'resolved' | 'closed'
  channel: 'app' | 'chat' | 'email' | 'phone'
  createdAt: number
  updatedAt: number
  slaDue: number
  assignee?: string
  txId?: string
  messages: TicketMsg[]
  csat?: number
  tags: string[]
}

export type LoanProduct = 'micro' | 'personal' | 'working_capital'
export interface Installment { n: number; due: number; amount: number; principal: number; interest: number; paidAt?: number; late?: number }
export interface Loan {
  id: string
  userId: string
  product: LoanProduct
  asset: 'BRL' | 'EUR' | 'GBP' | 'USD'
  principal: number
  /** monthly nominal rate, % */
  rate: number
  term: number
  installment: number
  /** IOF (BR) or other upfront taxes */
  tax: number
  /** origination fee (TAC) */
  fee: number
  /** total effective cost, % per year */
  cet: number
  purpose: string
  score: number
  status: 'active' | 'paid' | 'overdue' | 'rejected' | 'written_off'
  createdAt: number
  schedule: Installment[]
  decision?: string[]
}

export interface Receivable {
  id: string
  ownerId: string
  kind: 'card' | 'boleto'
  /** card: brand + installment; boleto: payer */
  source: string
  /** card acquirer / registry (CERC, TAG, CIP) or boleto bank */
  registry: string
  brand?: 'VISA' | 'MASTERCARD' | 'ELO' | 'AMEX' | 'HIPERCARD'
  installment?: string
  payer?: string
  payerDoc?: string
  barcode?: string
  gross: number
  due: number
  createdAt: number
  status: 'scheduled' | 'anticipated' | 'settled' | 'overdue'
  anticipatedAt?: number
  discount?: number
  net?: number
}

export interface DB {
  version: number
  users: User[]
  txs: Tx[]
  journal: JournalEntry[]
  balances: Record<string, Partial<Record<Asset, number>>> // ledger account -> asset -> signed balance (dr - cr)
  cards: Card[]
  kyc: KycApp[]
  alerts: Alert[]
  merchants: Merchant[]
  charges: PosCharge[]
  audit: Audit[]
  fees: FeeConfig
  rules: RulesConfig
  reports: RegReport[]
  tickets: Ticket[]
  loans: Loan[]
  receivables: Receivable[]
  savedBeneficiaries: { id: string; userId: string; name: string; rail: string; account: string; country: string; asset: Fiat }[]
}
