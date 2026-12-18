import type { DB, User, KycApp, Merchant } from './types'
import { makeCredential, randomBase32, randomHex } from './crypto'
import { getDB, mutate, uid, A, postJournal, audit } from './store'
import { deposit, exchange, sendFiat, sendCrypto, cardPurchase, issueCard, topUpCard, onRamp, offRamp, createCharge, settleCharge, MERCHANTS } from './engine'
import { scoreOnboarding, screenName } from './compliance'
import { createTicket } from './support'
import { contractLoan, payInstallment, seedReceivables, refreshLoanStatuses } from './credit'
import type { Asset } from './assets'

const DAY = 86_400_000

export const DEMO = {
  customer: { email: 'ethan@veltra.one', password: 'Veltra@2026', pin: '1234' },
  merchant: { email: 'merchant@veltra.one', password: 'Merchant@2026', pin: '1234' },
  admin: { email: 'admin@veltra.one', password: 'Admin@2026', pin: '0000' },
  compliance: { email: 'compliance@veltra.one', password: 'Comply@2026', pin: '0000' },
  support: { email: 'support@veltra.one', password: 'Support@2026', pin: '0000' },
}

const PEOPLE: [string, string, string][] = [
  ['Mariana Costa', 'BR', 'mari'], ['Thiago Ribeiro', 'BR', 'thiagor'], ['Wei Zhang 张伟', 'CN', 'weizh'], ['Sofía Martínez', 'ES', 'sofiam'],
  ['João Pereira', 'PT', 'joaop'], ['Emily Carter', 'US', 'emilyc'], ['Carlos Gómez', 'MX', 'cgomez'], ['Li Na 李娜', 'CN', 'lina'],
  ['Valentina Rossi', 'AR', 'valer'], ['Oliver Smith', 'GB', 'olis'], ['Ana Beatriz Lima', 'BR', 'anabia'], ['Diego Fernández', 'CO', 'diegof'],
  ['Hannah Müller', 'DE', 'hannahm'], ['Rafael Souza', 'BR', 'rafas'], ['Chen Jie 陈杰', 'CN', 'chenj'], ['Lucía Torres', 'UY', 'luciat'],
  ['Viktor Drakonov', 'RU', 'vdrak'], ['Pedro Alves', 'BR', 'pedroa'], ['Isabela Rocha', 'BR', 'isarocha'], ['Kenji Watanabe', 'JP', 'kenjiw'],
  ['Amelia Clarke', 'GB', 'ameliac'], ['Lukas Becker', 'DE', 'lukasb'],
]

function mkUser(p: Partial<User> & { name: string; email: string; country: string; tag: string }, password = 'Passw0rd!', pin = '1234'): User {
  return {
    id: uid('usr'), type: 'individual', phone: '+55 11 9' + Math.floor(10000000 + Math.random() * 89999999), dob: '1990-05-12', docNumber: String(Math.floor(1e10 + Math.random() * 9e10)),
    password: makeCredential(password), pin: makeCredential(pin), role: 'customer', status: 'active', tier: 'standard', kycStatus: 'approved', kycLevel: 2,
    riskScore: 8, riskLevel: 'low', pep: false, createdAt: Date.now() - 120 * DAY, twoFA: false, failedLogins: 0, devices: [], security: [], whitelist: [], pixKeys: [],
    ...p,
  } as User
}

function kycFor(u: User, status: KycApp['status'], over: Partial<KycApp> = {}, rules?: DB['rules']): KycApp {
  const hits = rules ? screenName(u.name, rules.sanctionsList).map((h) => `${h.entry} (${h.score}%)`) : []
  const sc = scoreOnboarding({ country: u.country, pep: u.pep, sanctionsHits: hits.length, adverse: 0, docOk: true, liveness: 0.97 }, rules ?? defaultRules())
  return {
    id: uid('kyc'), userId: u.id, kind: 'KYC', status, level: 2, submittedAt: u.createdAt + 3600_000,
    decidedAt: status === 'approved' ? u.createdAt + 7200_000 : undefined, reviewer: status === 'approved' ? 'auto-decision-engine' : undefined,
    data: { fullName: u.name, dob: u.dob, nationality: u.country, docType: 'passport', docNumber: u.docNumber, address: 'Av. Paulista, 1000 — São Paulo', occupation: 'Software engineer', sourceOfFunds: 'salary', expectedMonthlyUSD: 5000, taxId: u.docNumber },
    docs: [
      { type: 'passport', name: 'passport_front.jpg', status: 'ok', checks: { mrz: true, tamper: true, expiry: true, font: true, hologram: true } },
      { type: 'selfie', name: 'liveness_capture.webm', status: 'ok', checks: { liveness: true, faceMatch: true, deepfake: true } },
      { type: 'proof_of_address', name: 'utility_bill.pdf', status: 'ok', checks: { nameMatch: true, recent: true } },
    ],
    liveness: { score: 0.97, passed: true, faceMatch: 0.94, spoofCheck: true },
    screening: { sanctions: hits, pep: u.pep, adverseMedia: [], watchlists: 1200 },
    riskScore: sc.score, riskLevel: sc.level, riskFactors: sc.factors, notes: [], ...over,
  }
}

export function defaultRules(): DB['rules'] {
  return {
    largeTxUSD: 10000, holdUSD: 25000, velocityCount: 8, velocityWindowMin: 60, structuringLowUSD: 8000, structuringHighUSD: 9999, structuringCount: 3,
    newAccountDays: 7, newAccountUSD: 3000, travelRuleUSD: 1000, passThroughPct: 90,
    highRiskCountries: ['IR', 'KP', 'SY', 'RU', 'VE', 'MM', 'AF', 'YE'], sanctionedCountries: ['IR', 'KP', 'SY'],
    sanctionsList: ['Viktor Drakonov', 'Omega Shell Holdings', 'Black Sea Logistics Ltd', 'Kim Sung-ho Trading', 'Ahmad Rezaei Exchange', 'Northwind Arms Corp', 'Golden Crescent MSB', 'Lazarus Digital Assets'],
    blacklistedAddresses: ['0x8589427373d6d84e98730d7795d8f6f8731fda16', '0x722122dF12D4e14e13Ac3b6895a86e84145b6967', 'TXmixerTornadoClusterBadAddr0001', 'bc1qdarknetmarketcluster0000000000000'],
    limitsByLevel: { 0: 0, 1: 1000, 2: 50000, 3: 500000 },
    pixNightLimitBRL: 1000, coeBRL: 50000, in1888BRL: 30000, ctrUSD: 10000, usTravelUSD: 3000, euUnhostedEUR: 1000, ukAppGBP: 1000, deCashEUR: 10000,
    smurfWindowH: 72, smurfMinParties: 5, smurfMaxUSD: 2500, smurfAggUSD: 5000,
    enabled: {},
  }
}

export function seedBase(): DB {
  const rules = defaultRules()
  const customer = mkUser({ name: 'Ethan Carter', email: DEMO.customer.email, country: 'BR', tag: 'ethan', tier: 'premium', kycLevel: 3, createdAt: Date.now() - 400 * DAY, twoFA: false, antiPhishing: 'AURORA-7',
    pixKeys: [{ type: 'email', value: DEMO.customer.email }, { type: 'random', value: crypto.randomUUID() }],
    whitelist: [{ id: uid('wl'), asset: 'USDT', network: 'Tron (TRC-20)', address: 'TQ9p3eYc1rH7d4vX2mN8kLs5aBf6gJw0Uz', label: 'Ledger Nano', addedAt: Date.now() - 90 * DAY }] }, DEMO.customer.password, DEMO.customer.pin)
  const merchantU = mkUser({ name: 'Rachel Nunes', email: DEMO.merchant.email, country: 'BR', tag: 'cafeaurora', role: 'merchant', type: 'business', businessName: 'Café Aurora Ltda', tier: 'plus', createdAt: Date.now() - 200 * DAY }, DEMO.merchant.password, DEMO.merchant.pin)
  const admin = mkUser({ name: 'Helena Brooks', email: DEMO.admin.email, country: 'BR', tag: 'helena.admin', role: 'admin', tier: 'metal', kycLevel: 3, twoFA: false }, DEMO.admin.password, DEMO.admin.pin)
  const compl = mkUser({ name: 'Brian Taylor (MLRO)', email: DEMO.compliance.email, country: 'BR', tag: 'brian.mlro', role: 'compliance', tier: 'metal', kycLevel: 3 }, DEMO.compliance.password, DEMO.compliance.pin)
  const sup = mkUser({ name: 'Camila Ross (Support)', email: DEMO.support.email, country: 'BR', tag: 'camila.support', role: 'support', tier: 'metal', kycLevel: 3 }, DEMO.support.password, DEMO.support.pin)
  const users: User[] = [customer, merchantU, admin, compl, sup]
  PEOPLE.forEach(([name, country, tag], i) => {
    const statuses: User['kycStatus'][] = ['approved', 'approved', 'approved', 'pending', 'approved', 'review', 'approved', 'approved', 'approved', 'pending', 'approved', 'approved', 'approved', 'approved', 'approved', 'rejected', 'review', 'approved', 'approved', 'approved']
    const k = statuses[i] ?? 'approved'
    users.push(mkUser({
      name, country, tag, email: `${tag}@mail.com`, kycStatus: k, kycLevel: k === 'approved' ? (i % 5 === 0 ? 3 : 2) : 0,
      status: k === 'approved' ? 'active' : k === 'rejected' ? 'closed' : 'pending', tier: (['standard', 'plus', 'premium', 'metal', 'standard'] as const)[i % 5],
      createdAt: Date.now() - (5 + i * 17) * DAY, pep: tag === 'valer', riskScore: country === 'RU' ? 62 : 5 + (i % 4) * 6, riskLevel: country === 'RU' ? 'high' : 'low',
    }))
  })
  const kyc: KycApp[] = users.filter((u) => u.role === 'customer' || u.role === 'merchant').map((u) => kycFor(u, u.kycStatus === 'approved' ? 'approved' : u.kycStatus === 'rejected' ? 'rejected' : u.kycStatus === 'review' ? 'review' : 'pending', {}, rules))
  // problematic applications for the review queue
  const vk = kyc.find((k) => users.find((u) => u.id === k.userId)?.tag === 'vdrak')
  if (vk) Object.assign(vk, { status: 'review', liveness: { score: 0.81, passed: false, faceMatch: 0.77, spoofCheck: false }, docs: vk.docs.map((d) => d.type === 'passport' ? { ...d, status: 'warn', checks: { ...d.checks, tamper: false } } : d), screening: { ...vk.screening, adverseMedia: ['Reuters: "Logistics firm probed over export controls"'] }, riskScore: 91, riskLevel: 'critical', riskFactors: ['Potential sanctions match', 'High-risk jurisdiction', 'Low liveness score', 'Document authenticity concerns', 'Adverse media'] })
  // KYB for merchant
  kyc.push({
    ...kycFor(merchantU, 'approved', {}, rules), kind: 'KYB', level: 3,
    data: { legalName: 'Café Aurora Ltda', tradeName: 'Café Aurora', taxId: '12.345.678/0001-95', incorporationDate: '2019-03-14', legalForm: 'LTDA', country: 'BR', address: 'Rua Oscar Freire, 820 — São Paulo/SP', industry: 'Food & Beverage (MCC 5814)', website: 'cafeaurora.com.br', expectedMonthlyUSD: 40000, sourceOfFunds: 'business_revenue', employees: '11-50' },
    ubos: [{ name: 'Rachel Nunes', pct: 70, country: 'BR', pep: false, doc: 'CPF 123.456.789-00' }, { name: 'Marcos Nunes', pct: 30, country: 'BR', pep: false, doc: 'CPF 987.654.321-00' }],
    docs: [
      { type: 'articles_of_association', name: 'contrato_social.pdf', status: 'ok', checks: { registryMatch: true, signatures: true } },
      { type: 'cnpj_card', name: 'cartao_cnpj.pdf', status: 'ok', checks: { active: true, cnaeMatch: true } },
      { type: 'ubo_register', name: 'quadro_societario.pdf', status: 'ok', checks: { ownershipSum100: true } },
      { type: 'proof_of_address', name: 'conta_luz_empresa.pdf', status: 'ok', checks: { recent: true } },
    ],
  })
  const pendingKyb = users.find((u) => u.tag === 'cgomez')!
  kyc.push({
    ...kycFor(pendingKyb, 'review', {}, rules), kind: 'KYB', level: 3,
    data: { legalName: 'Golden Crescent Remesas S.A. de C.V.', tradeName: 'GC Remesas', taxId: 'GCR190312AB1', incorporationDate: '2023-11-02', legalForm: 'S.A. de C.V.', country: 'MX', address: 'Av. Reforma 222, CDMX', industry: 'Money services business (MSB) / remittances', website: 'gcremesas.mx', expectedMonthlyUSD: 850000, sourceOfFunds: 'other', employees: '1-10' },
    ubos: [{ name: 'Carlos Gómez', pct: 40, country: 'MX', pep: false, doc: 'INE 0123' }, { name: 'Ahmad Rezaei', pct: 35, country: 'IR', pep: true, doc: 'Passport X1234' }, { name: 'Nominee Holdings BVI', pct: 25, country: 'VG', pep: false, doc: 'n/a' }],
    screening: { sanctions: ['Golden Crescent MSB (91%)', 'Ahmad Rezaei Exchange (84%)'], pep: true, adverseMedia: ['El Universal: "Remesadora investigada por lavado"'], watchlists: 1200 },
    riskScore: 96, riskLevel: 'critical', riskFactors: ['Potential sanctions match', 'UBO in embargoed jurisdiction', 'PEP UBO', 'High-risk industry / occupation', 'Opaque ownership (nominee)', 'High expected volume'],
    docs: [
      { type: 'articles_of_association', name: 'acta_constitutiva.pdf', status: 'ok', checks: { registryMatch: true, signatures: true } },
      { type: 'ubo_register', name: 'beneficiarios.pdf', status: 'warn', checks: { ownershipSum100: true, nomineeDetected: false } },
      { type: 'license', name: 'licencia_cnbv.pdf', status: 'fail', checks: { valid: false } },
    ],
  })

  const merchant: Merchant = {
    id: uid('mch'), ownerId: merchantU.id, name: 'Café Aurora', taxId: '12345678000195', mcc: '5814', settlementAsset: 'USDT', settlementNetwork: 'Tron (TRC-20)', createdAt: Date.now() - 180 * DAY, status: 'active',
    terminals: [
      { id: uid('trm'), serial: 'VLT-P9-00' + randomHex(3).toUpperCase(), model: 'Veltra Pay P9 (Android POS)', status: 'online', location: 'Loja Oscar Freire', lastSeen: Date.now() },
      { id: uid('trm'), serial: 'VLT-M3-00' + randomHex(3).toUpperCase(), model: 'Veltra Pay Mini M3', status: 'online', location: 'Quiosque Shopping JK', lastSeen: Date.now() - 600_000 },
      { id: uid('trm'), serial: 'VLT-SOFT-' + randomHex(3).toUpperCase(), model: 'Tap-to-Pay (SoftPOS)', status: 'offline', location: 'Delivery', lastSeen: Date.now() - 3 * DAY },
    ],
  }

  const db: DB = {
    version: 3, users, txs: [], journal: [], balances: {}, cards: [], kyc, alerts: [], merchants: [merchant], charges: [], audit: [], reports: [], tickets: [], loans: [], receivables: [], savedBeneficiaries: [
      { id: uid('ben'), userId: customer.id, name: 'Ana Souza', rail: 'PIX', account: 'ana.souza@email.com', country: 'BR', asset: 'BRL' },
      { id: uid('ben'), userId: customer.id, name: 'Pedro Lopes (Lisboa)', rail: 'SEPA', account: 'PT50 0002 0123 1234 5678 9015 4', country: 'PT', asset: 'EUR' },
      { id: uid('ben'), userId: customer.id, name: 'Shenzhen Tech Supplies Co.', rail: 'SWIFT', account: 'CN12 BKCH 0000 1234 5678 90', country: 'CN', asset: 'CNY' },
    ],
    fees: {
      fxSpread: { standard: 0.5, plus: 0.3, premium: 0.15, metal: 0 }, fxWeekendMarkup: 0.5,
      fxCcy: { USD: 0, BRL: 0, EUR: 0.3, GBP: 0.5, AUD: 0.5, NZD: 0.5, SGD: 0.5, HKD: 0.5, JPY: 0.5, CNY: 0.5, INR: 0.5, THB: 0.5, AED: 0.5, SAR: 0.5, QAR: 0.5, KWD: 0.5, BHD: 0.5, OMR: 0.5, JOD: 0.5, ILS: 0.5, TRY: 0.5, BMD: 0.5, MXN: 0.5, ZAR: 0.5, KES: 0.5, MAD: 0.5, MUR: 0.5, CAD: 0.5, CHF: 0.5, SEK: 0.5, NOK: 0.5, DKK: 0.5, PLN: 0.5, CZK: 0.5, HUF: 0.5, KRW: 0.5, PHP: 0.5, MYR: 0.5, IDR: 0.5, COP: 0.5 },
      cryptoSpread: { standard: 1.49, plus: 1.25, premium: 0.99, metal: 0.49 },
      rails: {
        PIX: { fixedUSD: 0, pct: 0 }, PIX_SAFE: { fixedUSD: 0, pct: 0 }, TED: { fixedUSD: 0, pct: 0 }, BOLETO: { fixedUSD: 0.5, pct: 0 }, INTERNAL: { fixedUSD: 0, pct: 0 },
        ACH: { fixedUSD: 1, pct: 0 }, FEDNOW: { fixedUSD: 3, pct: 0 }, RTP: { fixedUSD: 3, pct: 0 }, FEDWIRE: { fixedUSD: 25, pct: 0 },
        SEPA: { fixedUSD: 2, pct: 0 }, SEPA_INSTANT: { fixedUSD: 2, pct: 0 }, FPS: { fixedUSD: 1.5, pct: 0 }, CHAPS: { fixedUSD: 40, pct: 0 },
        SPEI: { fixedUSD: 0.5, pct: 0 }, PSE: { fixedUSD: 0.5, pct: 0 },
        SWIFT: { fixedUSD: 70, pct: 0 }, SWIFT_USD: { fixedUSD: 50, pct: 0 }, SWIFT_EUR: { fixedUSD: 50, pct: 0 },
      },
      ramp: { onPct: 0.9, offPct: 0.9, minUSD: 1 },
      pos: { mdrPix: 0.49, mdrDebit: 0.99, mdrCredit: 2.49, mdrInstallment: 1.19, conversionPct: 0.3 },
      card: { intlFxPct: 0, atmFreeUSD: 200, atmPct: 2, cryptoCardPct: 1, physicalIssueUSD: 6.99, cryptoIssueUSD: 10, topUpPct: 3, monthlyUSD: 2 },
      network: { Bitcoin: 2.5, Lightning: 0.01, Ethereum: 3, 'Ethereum (ERC-20)': 4, Arbitrum: 0.2, Base: 0.1, Polygon: 0.1, Solana: 0.05, 'Tron (TRC-20)': 1, 'BNB Smart Chain (BEP-20)': 0.3, Stellar: 0.01, 'Liquid Network': 0.05 },
      plans: { standard: 0, plus: 3.99, premium: 9.99, metal: 16.99 },
      iof: { fxPct: 3.5, cardIntlPct: 3.5 },
    },
    rules,
  }
  // treasury capital
  const caps: [Asset, number][] = [['BRL', 50_000_000], ['USD', 20_000_000], ['EUR', 10_000_000], ['GBP', 4_000_000], ['CNY', 30_000_000], ['JPY', 500_000_000], ['MXN', 50_000_000], ['AUD', 5_000_000], ['NZD', 2_000_000], ['SGD', 4_000_000], ['HKD', 20_000_000], ['INR', 200_000_000], ['THB', 80_000_000], ['AED', 15_000_000], ['SAR', 15_000_000], ['QAR', 10_000_000], ['KWD', 800_000], ['BHD', 800_000], ['OMR', 800_000], ['JOD', 1_000_000], ['ILS', 8_000_000], ['TRY', 60_000_000], ['BMD', 1_000_000], ['ZAR', 30_000_000], ['KES', 200_000_000], ['MAD', 15_000_000], ['MUR', 50_000_000], ['CAD', 3_000_000], ['CHF', 2_000_000], ['SEK', 20_000_000], ['NOK', 20_000_000], ['DKK', 15_000_000], ['PLN', 8_000_000], ['CZK', 50_000_000], ['HUF', 800_000_000], ['KRW', 3_000_000_000], ['PHP', 100_000_000], ['MYR', 10_000_000], ['IDR', 30_000_000_000], ['COP', 8_000_000_000], ['BTC', 250], ['ETH', 3_000], ['SOL', 40_000], ['USDT', 15_000_000], ['USDC', 10_000_000], ['DEPIX', 20_000_000]]
  for (const [a, v] of caps) postJournal(db, 'genesis', `Initial capital ${a}`, [{ acct: a.length > 3 || ['BTC', 'ETH', 'SOL'].includes(a) ? A.hot(a) : A.bank(a), asset: a, dr: v, cr: 0 }, { acct: A.capital(a), asset: a, dr: 0, cr: v }], Date.now() - 500 * DAY)
  audit(db, 'system', 'GENESIS', 'ledger', 'Ledger initialised with treasury capital')
  return db
}

/** Build realistic history by running the real engine (so ledger, compliance, alerts are consistent). */
export function populate() {
  const d = getDB()
  const by = (tag: string) => d.users.find((u) => u.tag === tag)!
  const lucas = by('ethan')
  const t = (daysAgo: number, h = 10) => Date.now() - daysAgo * DAY + h * 3600_000 * 0.1
  const safe = (fn: () => void) => { try { fn() } catch { /* expected declines in simulation */ } }

  deposit(lucas.id, 'BRL', 85_000, 'PIX', 'Ethan Carter — Itaú', t(60), { skipScreen: true })
  deposit(lucas.id, 'USD', 12_000, 'ACH', 'Payroll — Acme Inc.', t(55), { skipScreen: true })
  deposit(lucas.id, 'EUR', 6_500, 'SEPA', 'Freelance — Berlin GmbH', t(40), { skipScreen: true })
  safe(() => exchange(lucas.id, 'BRL', 'BTC', 30_000, t(38)))
  safe(() => exchange(lucas.id, 'BRL', 'USDT', 15_000, t(30)))
  safe(() => exchange(lucas.id, 'USD', 'ETH', 3_000, t(25)))
  safe(() => exchange(lucas.id, 'BRL', 'GBP', 4_000, t(20)))
  safe(() => exchange(lucas.id, 'USD', 'CNY', 1_000, t(18)))
  safe(() => exchange(lucas.id, 'BRL', 'DEPIX', 2_000, t(14)))
  safe(() => sendFiat({ userId: lucas.id, asset: 'BRL', amount: 1_250, rail: 'PIX', beneficiary: { name: 'Ana Souza', account: 'ana.souza@email.com', country: 'BR' }, reference: 'Aluguel', ts: t(12) }))
  safe(() => sendFiat({ userId: lucas.id, asset: 'EUR', amount: 480, rail: 'SEPA', beneficiary: { name: 'Pedro Lopes', account: 'PT50 0002 0123 1234 5678 9015 4', country: 'PT' }, ts: t(10) }))
  safe(() => sendCrypto(lucas.id, 'USDT', 500, 'Tron (TRC-20)', 'TQ9p3eYc1rH7d4vX2mN8kLs5aBf6gJw0Uz', { name: 'Ethan Carter', country: 'BR', vasp: 'Self-hosted' }, t(8)))
  safe(() => onRamp(lucas.id, { fiat: 'BRL', amount: 1_000, crypto: 'USDC', network: 'Base', source: 'PIX', ts: t(6) }))
  safe(() => offRamp(lucas.id, { crypto: 'USDT', amount: 300, fiat: 'BRL', source: 'BALANCE', payout: 'PIX', payoutTo: DEMO.customer.email, ts: t(5) }))

  const c1 = issueCard(lucas.id, { kind: 'debit', form: 'physical', brand: 'VISA', design: 'aurora', fundingAsset: 'BRL', label: 'Main · Visa Infinite' })
  mutate((dd) => { const i = dd.cards.findIndex((c) => c.id === c1.id); dd.cards[i] = { ...dd.cards[i], status: 'active' } })
  const c2 = issueCard(lucas.id, { kind: 'crypto', form: 'virtual', brand: 'MASTERCARD', design: 'mint', fundingAsset: 'USDT', label: 'Crypto · USDT' })
  safe(() => topUpCard(c2.id, 'USDT', 800, t(10)))
  issueCard(lucas.id, { kind: 'debit', form: 'virtual', brand: 'MASTERCARD', design: 'midnight', fundingAsset: 'USD', label: 'Online shopping' })
  const buys: [string, number, number][] = [['Amazon EU', 89.9, 9], ['Uber Trip', 23.4, 7], ['Starbucks Lisboa', 6.8, 7], ['Pão de Açúcar', 412.3, 4], ['Apple.com', 19.99, 3], ['Harrods London', 245, 3], ['Tmall 天猫', 388, 2], ['iFood', 76.5, 1], ['Netflix', 15.49, 1], ['Uniqlo Tokyo', 6900, 0.5]]
  buys.forEach(([name, amt, days], i) => safe(() => cardPurchase(i % 3 === 0 ? c2.id : c1.id, MERCHANTS.find((m) => m.name === name)! as any, amt, t(days))))
  safe(() => cardPurchase(c1.id, MERCHANTS.find((m) => m.name === 'Lucky Spin Casino')! as any, 50, t(2)))

  // other customers
  const actives = d.users.filter((u) => u.role === 'customer' && u.kycStatus === 'approved' && u.tag !== 'ethan')
  actives.forEach((u, i) => {
    const fiat: Asset = u.country === 'BR' ? 'BRL' : u.country === 'CN' ? 'CNY' : u.country === 'US' ? 'USD' : u.country === 'GB' ? 'GBP' : u.country === 'MX' ? 'MXN' : u.country === 'JP' ? 'JPY' : 'EUR'
    const base = fiat === 'JPY' ? 900_000 : fiat === 'CNY' ? 60_000 : fiat === 'MXN' ? 120_000 : fiat === 'BRL' ? 40_000 : 9_000
    deposit(u.id, fiat, base * (1 + (i % 3)), fiat === 'BRL' ? 'PIX' : fiat === 'USD' ? 'ACH' : fiat === 'GBP' ? 'FPS' : fiat === 'CNY' ? 'SWIFT' : 'SEPA', 'Own account', t(45 - i), { skipScreen: true })
    safe(() => exchange(u.id, fiat, (['BTC', 'ETH', 'USDT', 'USDC', 'SOL'] as const)[i % 5], base * 0.3, t(30 - i)))
    safe(() => exchange(u.id, fiat, fiat === 'USD' ? 'EUR' : 'USD', base * 0.15, t(20 - (i % 10))))
    safe(() => sendFiat({ userId: u.id, asset: fiat as any, amount: base * 0.05, rail: 'INTERNAL', beneficiary: { name: 'Ethan', account: '@ethan', country: 'BR' }, ts: t(9 - (i % 5)) }))
  })
  // suspicious scenarios → alerts for compliance desk
  const thiago = by('thiagor')
  safe(() => deposit(thiago.id, 'BRL', 80_000, 'CASH', 'Cash deposit agent', t(3.2)))
  safe(() => deposit(thiago.id, 'BRL', 80_000, 'CASH', 'Cash deposit agent', t(3)))
  for (let k = 0; k < 3; k++) safe(() => sendFiat({ userId: thiago.id, asset: 'BRL', amount: 47_000 + k * 900, rail: 'PIX', beneficiary: { name: `Beneficiário ${k + 1}`, account: `chave${k}@pix.com`, country: 'BR' }, ts: t(2, k) }))
  const rafa = by('rafas')
  safe(() => sendFiat({ userId: rafa.id, asset: 'BRL', amount: 9_000, rail: 'PIX', beneficiary: { name: 'Omega Shell Holdings', account: '11.222.333/0001-44', country: 'BR' }, ts: t(1) }))
  safe(() => exchange(rafa.id, 'BRL', 'USDT', 20_000, t(1)))
  safe(() => sendCrypto(rafa.id, 'USDT', 2_000, 'Ethereum (ERC-20)', '0x722122dF12D4e14e13Ac3b6895a86e84145b6967', { name: 'Unknown', country: 'BR' }, t(0.5)))
  const emily = by('emilyc')
  safe(() => deposit(emily.id, 'USD', 180_000, 'SWIFT', 'Wire — Cayman Trust Ltd', t(0.3)))
  const mari = by('mari')
  safe(() => sendFiat({ userId: mari.id, asset: 'BRL', amount: 15_000, rail: 'SWIFT', beneficiary: { name: 'Tehran Trading Co', account: 'IR12 0000 1111', country: 'IR' }, ts: t(0.2) }))

  const hannah = by('hannahm')
  safe(() => exchange(hannah.id, 'EUR', 'USDC', 4_000, t(2)))
  safe(() => sendCrypto(hannah.id, 'USDC', 1_500, 'Base', '0x' + 'ab12'.repeat(10), { name: 'Hannah Müller', country: 'DE', vasp: 'Self-hosted' }, t(1.5)))
  const oli = by('olis')
  safe(() => sendFiat({ userId: oli.id, asset: 'GBP', amount: 300, rail: 'FPS', beneficiary: { name: 'John Smith', account: '04-00-04 12345678', country: 'GB' }, ts: t(1) }))
  // UK: first FPS payment to a new payee above the APP-scam threshold -> held + DAML draft
  safe(() => sendFiat({ userId: by('ameliac').id, asset: 'GBP', amount: 2_400, rail: 'FPS', beneficiary: { name: 'Crypto Yield Partners Ltd', account: '20-32-06 55667788', country: 'GB' }, reference: 'Investment', ts: t(0.6) }))
  // Germany: cash deposit >= EUR 10,000 -> GwG identification + Verdachtsmeldung draft
  safe(() => deposit(hannah.id, 'EUR', 12_500, 'CASH', 'Bareinzahlung Filiale Berlin', t(0.8)))

  // ---- smurfing scenarios (business hours, so the BCB night-time PIX limit does not interfere)
  const bh = (daysAgo: number, hour: number, min = 0) => { const x = new Date(Date.now() - daysAgo * DAY); x.setHours(hour, min, 0, 0); return Math.min(x.getTime(), Date.now() - 60_000) }
  // fan-in: many distinct senders pay just under R$ 5k into one account, then funds leave
  const pedro = by('pedroa')
  const senders = ['Lucas Andrade', 'Bruna Teixeira', 'Felipe Moraes', 'Camila Duarte', 'Rodrigo Pires', 'Juliana Matos', 'Gustavo Leal', 'Patrícia Nogueira', 'André Barros']
  senders.forEach((n, k) => safe(() => deposit(pedro.id, 'BRL', 4_850 + (k % 3) * 40, 'PIX', n, bh(2, 9, k * 35))))
  safe(() => exchange(pedro.id, 'BRL', 'USDT', 30_000, bh(1, 10)))
  // fan-out: one account splits a large balance into many PIX just below R$ 5k
  const isa = by('isarocha')
  deposit(isa.id, 'BRL', 60_000, 'TED', 'Venda de imóvel', bh(3, 11), { skipScreen: true })
  const bens = ['Marcos Vieira', 'Sandra Lopes', 'Tiago Freitas', 'Renata Campos', 'Diego Araújo', 'Paula Mendes', 'Caio Rezende']
  bens.forEach((n, k) => safe(() => sendFiat({ userId: isa.id, asset: 'BRL', amount: 4_900 - k * 15, rail: 'PIX', beneficiary: { name: n, account: `${n.split(' ')[0].toLowerCase()}.${k}@pix.com`, country: 'BR' }, ts: bh(3, 13, k * 20) })))
  // convergence: unrelated customers pay the same shell beneficiary
  for (const [tag, k] of [['anabia', 0], ['mari', 1], ['rafas', 2], ['pedroa', 3], ['isarocha', 4]] as const) safe(() => sendFiat({ userId: by(tag).id, asset: 'BRL', amount: 3_900 + k * 25, rail: 'PIX', beneficiary: { name: 'Loja Fantasma Comércio ME', account: '44.555.666/0001-77', country: 'BR' }, reference: 'Pedido', ts: bh(1, 14, k * 45) }))

  // support tickets
  mutate((dd) => {
    const lt = dd.txs.find((x) => x.userId === lucas.id && x.rail === 'PIX' && x.type === 'transfer_out')
    const ct = dd.txs.find((x) => x.userId === lucas.id && x.type === 'card')
    createTicket(dd, lucas.id, { subject: 'Cobrança desconhecida no cartão', category: 'dispute', text: 'Não reconheço esta compra no meu cartão Visa. Podem verificar?', txId: ct?.id, channel: 'chat' }, Date.now() - 5 * 3600_000, 'bot.dispute')
    createTicket(dd, lucas.id, { subject: 'Golpe no PIX — preciso de devolução', category: 'pix_med', text: 'Fiz um PIX para um suposto vendedor e não recebi o produto. Quero acionar o MED.', txId: lt?.id }, Date.now() - 26 * 3600_000, 'bot.med')
    createTicket(dd, by('emilyc').id, { subject: 'Wire transfer on hold', category: 'transfer', text: 'My incoming wire of $180,000 is still pending. When will it be released?', channel: 'email' }, Date.now() - 2 * 3600_000, 'bot.transfer')
    createTicket(dd, by('weizh').id, { subject: '加密货币提现未到账', category: 'crypto', text: '我的USDT提现已经两个小时了还没有到账。', channel: 'chat' }, Date.now() - 40 * 60_000, 'bot.crypto')
    createTicket(dd, by('sofiam').id, { subject: 'Verificación de identidad', category: 'kyc', text: '¿Por qué mi verificación sigue pendiente?' }, Date.now() - 50 * 3600_000, 'bot.kyc')
    createTicket(dd, by('hannahm').id, { subject: 'Lost my card', category: 'fraud', text: 'I lost my wallet with my Veltra card in Berlin.', channel: 'phone' }, Date.now() - 20 * 60_000, 'bot.fraud')
    const old = createTicket(dd, by('joaop').id, { subject: 'Alterar morada', category: 'account', text: 'Como altero a minha morada?' }, Date.now() - 4 * 86400_000, 'bot.account')
    dd.tickets = dd.tickets.map((x) => x.id === old.id ? { ...x, status: 'resolved', assignee: 'Camila Rocha (Suporte)', csat: 5, messages: [...x.messages, { ts: x.createdAt + 1800_000, from: 'agent', author: 'Camila Rocha (Suporte)', text: 'Olá João! Pode alterar em Definições → Perfil e enviar um comprovativo de morada. Qualquer dúvida estamos aqui.' }] } : x)
  })
  // merchant POS history
  const m = getDB().merchants[0]
  const methods = ['PIX', 'DEBIT', 'PIX', 'CREDIT', 'DEBIT', 'PIX', 'CREDIT', 'PIX'] as const
  const setSettle = (a: Merchant['settlementAsset'], net: string) => mutate((dd) => { dd.merchants = dd.merchants.map((x) => (x.id === m.id ? { ...x, settlementAsset: a, settlementNetwork: net } : x)) })
  for (let k = 0; k < 24; k++) {
    // a few recent PIX sales settled straight into BTC over Lightning
    if (k === 0) setSettle('BTC', 'Lightning')
    if (k === 5) setSettle('USDT', 'Tron (TRC-20)')
    const method = methods[k % methods.length]
    const c = createCharge(m.id, m.terminals[k % 2].id, Math.round((18 + Math.random() * 260) * 100) / 100, method, { installments: method === 'CREDIT' && k % 3 === 0 ? 3 : 1 })
    mutate((dd) => { const i = dd.charges.findIndex((x) => x.id === c.id); dd.charges[i] = { ...dd.charges[i], createdAt: t(k * 0.6) } })
    if (k % 9 !== 4) settleCharge(c.id, t(k * 0.6) + 40_000)
    else mutate((dd) => { const i = dd.charges.findIndex((x) => x.id === c.id); dd.charges[i] = { ...dd.charges[i], status: 'expired' } })
  }
  // ---- credit & microcredit book
  safe(() => { const l = contractLoan(lucas.id, { product: 'personal', amount: 18_000, term: 12, purpose: 'education' }, t(75)); payInstallment(l.id, t(45)); payInstallment(l.id, t(15)) })
  safe(() => { const l = contractLoan(by('anabia').id, { product: 'micro', amount: 2_500, term: 6, purpose: 'stock' }, t(100)); payInstallment(l.id, t(70)) })
  safe(() => { const l = contractLoan(by('joaop').id, { product: 'personal', amount: 3_000, term: 12, purpose: 'personal' }, t(40)); payInstallment(l.id, t(10)) })
  safe(() => contractLoan(by('ameliac').id, { product: 'personal', amount: 1_500, term: 6, purpose: 'debt' }, t(20)))
  safe(() => { const l = contractLoan(by('lukasb').id, { product: 'personal', amount: 4_000, term: 12, purpose: 'equipment' }, t(50)); payInstallment(l.id, t(20)) })
  safe(() => contractLoan(by('hannahm').id, { product: 'micro', amount: 800, term: 4, purpose: 'equipment' }, t(9)))
  safe(() => { const l = contractLoan(by('lina').id, { product: 'micro', amount: 3_000, term: 3, purpose: 'stock' }, t(130)); payInstallment(l.id, t(100)); payInstallment(l.id, t(70)); payInstallment(l.id, t(40)) })
  safe(() => contractLoan(by('vdrak').id, { product: 'personal', amount: 5_000, term: 12, purpose: 'personal' }, t(3)))
  safe(() => contractLoan(getDB().merchants[0].ownerId, { product: 'working_capital', amount: 40_000, term: 12, purpose: 'stock' }, t(25)))
  // ---- receivables schedule for the merchant (card agenda + boletos)
  seedReceivables(getDB().merchants[0].ownerId)
  refreshLoanStatuses('system')

  mutate((dd) => {
    dd.users = dd.users.map((u) => u.role === 'customer' || u.role === 'merchant' ? u : { ...u, totpSecret: randomBase32() })
    audit(dd, 'system', 'SEED_COMPLETE', 'db', `${dd.txs.length} transactions simulated`)
  })
}
