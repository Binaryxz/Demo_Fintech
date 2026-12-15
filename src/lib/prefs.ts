import { useSyncExternalStore } from 'react'

type Prefs = { hide: boolean }
let prefs: Prefs = (() => { try { return { hide: false, ...JSON.parse(localStorage.getItem('veltra.prefs') || '{}') } } catch { return { hide: false } } })()
const ls = new Set<() => void>()
export function setPrefs(p: Partial<Prefs>) {
  prefs = { ...prefs, ...p }
  localStorage.setItem('veltra.prefs', JSON.stringify(prefs))
  ls.forEach((f) => f())
}
export function usePrefs() {
  return useSyncExternalStore((f) => { ls.add(f); return () => ls.delete(f) }, () => prefs)
}
