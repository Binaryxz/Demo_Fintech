import { useSyncExternalStore } from 'react'
import type { Asset } from './assets'
import type { DB, JournalLine, JournalEntry, Audit, User } from './types'
import { randomHex, sha256 } from './crypto'

const KEY = 'veltra.db.v10'
const SIG_KEY = 'veltra.db.v10.sig'
const PEPPER = 'veltra-demo-integrity-pepper'

export const uid = (p: string) => `${p}_${randomHex(5)}`
export const now = () => Date.now()

let db: DB = null as unknown as DB
let tamperDetected = false
const listeners = new Set<() => void>()

export function initStore(seed: () => DB, populate?: () => void) {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const sig = localStorage.getItem(SIG_KEY)
      if (sig !== sha256(PEPPER + raw.length + raw.slice(0, 2000) + raw.slice(-2000))) tamperDetected = true
      db = JSON.parse(raw)
      return
    }
  } catch { /* corrupted → reseed */ }
  db = seed()
  populate?.()
  persist()
}

let persistTimer: number | undefined
function persist() {
  clearTimeout(persistTimer)
  persistTimer = window.setTimeout(() => {
    try {
      const raw = JSON.stringify(db)
      localStorage.setItem(KEY, raw)
      localStorage.setItem(SIG_KEY, sha256(PEPPER + raw.length + raw.slice(0, 2000) + raw.slice(-2000)))
    } catch (e) { console.warn('persist failed', e) }
  }, 150)
}

export function getDB() { return db }
export function isTampered() { return tamperDetected }
export function resetDB(seed: () => DB, populate?: () => void) {
  localStorage.removeItem(KEY)
  db = seed()
  populate?.()
  tamperDetected = false
  persist()
  listeners.forEach((l) => l())
}

/** All mutations go through here: copy-on-write so React sees a new snapshot. */
export function mutate<T>(fn: (d: DB) => T): T {
  const next: DB = { ...db, users: [...db.users], txs: [...db.txs], journal: [...db.journal], balances: { ...db.balances }, cards: [...db.cards], kyc: [...db.kyc], alerts: [...db.alerts], merchants: [...db.merchants], charges: [...db.charges], audit: [...db.audit], reports: [...db.reports], tickets: [...db.tickets], loans: [...db.loans], receivables: [...db.receivables], savedBeneficiaries: [...db.savedBeneficiaries] }
  const r = fn(next)
  db = next
  persist()
  listeners.forEach((l) => l())
  return r
}

export function useDB(): DB {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => db)
}

// ------------------------- Double-entry ledger -------------------------
export class LedgerError extends Error {}
const EPS = 1e-8

export function postJournal(d: DB, ref: string, memo: string, lines: JournalLine[], ts = now()): JournalEntry {
  const clean = lines.filter((l) => Math.abs(l.dr) > EPS || Math.abs(l.cr) > EPS)
  // must balance per asset
  const sums: Record<string, number> = {}
  for (const l of clean) {
    if (l.dr < -EPS || l.cr < -EPS) throw new LedgerError('Negative leg')
    sums[l.asset] = (sums[l.asset] ?? 0) + l.dr - l.cr
  }
  for (const [a, s] of Object.entries(sums)) if (Math.abs(s) > 1e-6) throw new LedgerError(`Unbalanced entry in ${a}: ${s}`)
  const prev = d.journal[d.journal.length - 1]
  const prevHash = prev?.hash ?? '0'.repeat(64)
  const id = uid('je')
  const hash = sha256(prevHash + id + ts + JSON.stringify(clean))
  const e: JournalEntry = { id, ts, ref, memo, lines: clean, hash, prevHash }
  d.journal.push(e)
  for (const l of clean) {
    const acc = { ...(d.balances[l.acct] ?? {}) }
    acc[l.asset] = (acc[l.asset] ?? 0) + l.dr - l.cr
    d.balances[l.acct] = acc
  }
  return e
}

export const A = {
  cust: (u: string, a: Asset) => `L:cust:${u}:${a}`,
  hold: (u: string, a: Asset) => `L:hold:${u}:${a}`,
  bank: (a: Asset) => `A:bank:${a}`,
  hot: (a: Asset) => `A:wallet:hot:${a}`,
  fxpos: (a: Asset) => `E:fx_position:${a}`,
  scheme: (a: Asset) => `L:card_scheme:${a}`,
  card: (cardId: string) => `L:card_prepaid:${cardId}`,
  rev: (k: string) => `R:fees:${k}`,
  netExp: (a: Asset) => `X:network_fees:${a}`,
  capital: (a: Asset) => `E:capital:${a}`,
  loans: (a: Asset) => `A:loans:${a}`,
  receivables: (a: Asset) => `A:receivables_purchased:${a}`,
}

/** customer balance (liability, natural credit) */
export function custBal(d: DB, userId: string, asset: Asset) {
  return -(d.balances[A.cust(userId, asset)]?.[asset] ?? 0)
}
export function heldBal(d: DB, userId: string, asset: Asset) {
  return -(d.balances[A.hold(userId, asset)]?.[asset] ?? 0)
}
export function userAssets(d: DB, userId: string) {
  const out: { asset: Asset; amount: number }[] = []
  const prefix = `L:cust:${userId}:`
  for (const k of Object.keys(d.balances)) if (k.startsWith(prefix)) {
    const asset = k.slice(prefix.length) as Asset
    out.push({ asset, amount: -(d.balances[k][asset] ?? 0) })
  }
  return out
}

/** Verify hash chain + per-asset trial balance */
export function verifyLedger(d: DB) {
  let prev = '0'.repeat(64)
  let brokenAt: string | null = null
  for (const e of d.journal) {
    const h = sha256(prev + e.id + e.ts + JSON.stringify(e.lines))
    if (e.prevHash !== prev || h !== e.hash) { brokenAt = e.id; break }
    prev = e.hash
  }
  const trial: Record<string, number> = {}
  for (const bal of Object.values(d.balances)) for (const [a, v] of Object.entries(bal)) trial[a] = (trial[a] ?? 0) + (v ?? 0)
  const balanced = Object.values(trial).every((v) => Math.abs(v) < 1e-4)
  return { chainOk: !brokenAt, brokenAt, balanced, trial, entries: d.journal.length }
}

// ------------------------- Audit trail (hash chained) -------------------------
export function audit(d: DB, actor: string, action: string, target: string, detail = '') {
  const prev = d.audit[0]?.hash ?? '0'
  const id = uid('aud')
  const ts = now()
  const a: Audit = { id, ts, actor, action, target, ip: fakeIp(actor), detail, hash: sha256(prev + id + ts + action + target + detail).slice(0, 24) }
  d.audit.unshift(a)
  if (d.audit.length > 3000) d.audit.length = 3000
}
export function fakeIp(seed: string) {
  const h = sha256(seed)
  return `${parseInt(h.slice(0, 2), 16) % 200 + 20}.${parseInt(h.slice(2, 4), 16)}.${parseInt(h.slice(4, 6), 16)}.${parseInt(h.slice(6, 8), 16)}`
}

export function patchUser(d: DB, id: string, patch: Partial<User> | ((u: User) => Partial<User>)) {
  const i = d.users.findIndex((u) => u.id === id)
  if (i < 0) return
  const p = typeof patch === 'function' ? patch(d.users[i]) : patch
  d.users[i] = { ...d.users[i], ...p }
}
export function findUser(d: DB, id?: string | null) { return d.users.find((u) => u.id === id) }
