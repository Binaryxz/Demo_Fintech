import { useSyncExternalStore } from 'react'
import type { Asset } from './assets'

// Prices expressed in USD per 1 unit of asset (simulated market data feed).
const BASE: Record<Asset, number> = {
  USD: 1, BRL: 1 / 5.42, EUR: 1 / 0.921, GBP: 1 / 0.787, AUD: 1 / 1.52, NZD: 1 / 1.7, SGD: 1 / 1.34, HKD: 1 / 7.78,
  JPY: 1 / 151.4, CNY: 1 / 7.18, INR: 1 / 84.5, THB: 1 / 34.5, AED: 1 / 3.6725, SAR: 1 / 3.75, QAR: 1 / 3.64,
  KWD: 1 / 0.307, BHD: 1 / 0.376, OMR: 1 / 0.385, JOD: 1 / 0.709, ILS: 1 / 3.65, TRY: 1 / 34.8, BMD: 1,
  MXN: 1 / 17.15, ZAR: 1 / 18.1, KES: 1 / 129, MAD: 1 / 9.95, MUR: 1 / 46,
  CAD: 1 / 1.37, CHF: 1 / 0.88, SEK: 1 / 10.6, NOK: 1 / 10.9, DKK: 1 / 6.87, PLN: 1 / 3.98, CZK: 1 / 23.1,
  HUF: 1 / 365, KRW: 1 / 1390, PHP: 1 / 57.5, MYR: 1 / 4.45, IDR: 1 / 15900, COP: 1 / 4150,
  BTC: 98_450, ETH: 3_612, SOL: 212.4, USDT: 1.0002, USDC: 0.9999, DEPIX: 1 / 5.42,
}
const VOL: Partial<Record<Asset, number>> = { BTC: 0.0018, ETH: 0.0024, SOL: 0.0035, USDT: 0.00004, USDC: 0.00003 }

type State = { usd: Record<Asset, number>; history: Record<string, number[]>; open: Record<Asset, number>; ts: number }

function seedHistory(p: number, vol: number, n = 120) {
  const out: number[] = []
  let x = p * (1 - vol * 12)
  for (let i = 0; i < n; i++) {
    x = x * (1 + (Math.random() - 0.48) * vol * 4)
    out.push(x)
  }
  out[n - 1] = p
  return out
}

let state: State = (() => {
  const history: Record<string, number[]> = {}
  for (const a of Object.keys(BASE) as Asset[]) history[a] = seedHistory(BASE[a], VOL[a] ?? 0.0006)
  const open = {} as Record<Asset, number>
  for (const a of Object.keys(BASE) as Asset[]) open[a] = history[a][0]
  return { usd: { ...BASE }, history, open, ts: Date.now() }
})()

const listeners = new Set<() => void>()
function tick() {
  const usd = { ...state.usd }
  const history = { ...state.history }
  for (const a of Object.keys(usd) as Asset[]) {
    if (a === 'USD' || a === 'BMD') continue
    const v = VOL[a] ?? 0.0004
    let next = usd[a] * (1 + (Math.random() - 0.5) * v)
    if (a === 'USDT' || a === 'USDC') next = 1 + (next - 1) * 0.6
    if (a === 'DEPIX') next = usd.BRL * (1 + (Math.random() - 0.5) * 0.0004)
    usd[a] = next
    history[a] = [...history[a].slice(1), next]
  }
  state = { ...state, usd, history, ts: Date.now() }
  listeners.forEach((l) => l())
}
if (typeof window !== 'undefined') setInterval(tick, 3000)

export const ratesStore = {
  get: () => state,
  subscribe: (l: () => void) => { listeners.add(l); return () => listeners.delete(l) },
}
export function useRates() {
  return useSyncExternalStore(ratesStore.subscribe, ratesStore.get)
}

/** mid-market conversion */
export function convert(amount: number, from: Asset, to: Asset, s: State = state) {
  if (from === to) return amount
  return (amount * s.usd[from]) / s.usd[to]
}
export function rate(from: Asset, to: Asset, s: State = state) {
  return s.usd[from] / s.usd[to]
}
export function change24h(a: Asset, s: State = state) {
  return (s.usd[a] / s.open[a] - 1) * 100
}
export const toUSD = (amount: number, a: Asset) => convert(amount, a, 'USD')
