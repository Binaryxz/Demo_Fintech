import { useSyncExternalStore } from 'react'
import { DICT } from './dict'
import type { Asset } from './assets'
import { ASSET_META, isCrypto } from './assets'

export const LANGS = [
  { code: 'pt', label: 'Português', flag: '🇧🇷', locale: 'pt-BR' },
  { code: 'en', label: 'English', flag: '🇺🇸', locale: 'en-US' },
  { code: 'es', label: 'Español', flag: '🇪🇸', locale: 'es-ES' },
  { code: 'zh', label: '中文', flag: '🇨🇳', locale: 'zh-CN' },
] as const
export type Lang = (typeof LANGS)[number]['code']
const IDX: Record<Lang, number> = { en: 0, pt: 1, zh: 2, es: 3 }

let lang: Lang = ((): Lang => {
  const s = localStorage.getItem('veltra.lang') as Lang | null
  if (s && s in IDX) return s
  const n = navigator.language.slice(0, 2)
  return (n in IDX ? n : 'pt') as Lang
})()
const ls = new Set<() => void>()
export function setLang(l: Lang) {
  lang = l
  localStorage.setItem('veltra.lang', l)
  document.documentElement.lang = LANGS.find((x) => x.code === l)!.locale
  ls.forEach((f) => f())
}
export const getLang = () => lang
export const locale = () => LANGS.find((x) => x.code === lang)!.locale

export function translate(key: string, vars?: Record<string, string | number>) {
  const row = DICT[key]
  let s = row ? row[IDX[lang]] ?? row[0] : key
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v))
  return s
}

export function useT() {
  const l = useSyncExternalStore((f) => { ls.add(f); return () => ls.delete(f) }, () => lang)
  return { t: translate, lang: l }
}

export function fmtMoney(v: number, a: Asset, opts: { compact?: boolean; sign?: boolean; hide?: boolean } = {}) {
  if (opts.hide) return '••••••'
  const m = ASSET_META[a]
  const dp = isCrypto(a) ? (Math.abs(v) >= 1000 ? 2 : m.decimals > 2 ? Math.min(m.decimals, Math.abs(v) < 1 ? 6 : 4) : 2) : m.decimals
  const num = new Intl.NumberFormat(locale(), { minimumFractionDigits: opts.compact ? 0 : Math.min(dp, 2), maximumFractionDigits: opts.compact ? 1 : dp, notation: opts.compact ? 'compact' : 'standard' }).format(Math.abs(v))
  const sign = v < 0 ? '−' : opts.sign && v > 0 ? '+' : ''
  return isCrypto(a) ? `${sign}${num} ${a === 'DEPIX' ? 'DePix' : a}` : `${sign}${m.symbol}${num}`
}
export function fmtNum(v: number, dp = 2) {
  return new Intl.NumberFormat(locale(), { minimumFractionDigits: dp, maximumFractionDigits: dp }).format(v)
}
export function fmtDate(ts: number, withTime = true) {
  return new Intl.DateTimeFormat(locale(), withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(ts)
}
export function fmtRel(ts: number) {
  const diff = (ts - Date.now()) / 1000
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' })
  const abs = Math.abs(diff)
  if (abs < 60) return rtf.format(Math.round(diff), 'second')
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
  return rtf.format(Math.round(diff / 86400), 'day')
}
