// Some hosts serve the app in a sandboxed document (CSP `sandbox allow-scripts` without
// allow-same-origin), where touching localStorage/sessionStorage throws. Fall back to an
// in-memory Storage so the demo still runs; data then lasts until the page is reloaded.
// Must be the first import of main.tsx so it runs before any module reads storage.
class MemoryStorage implements Storage {
  private m = new Map<string, string>()
  get length() { return this.m.size }
  clear() { this.m.clear() }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null }
  key(i: number) { return [...this.m.keys()][i] ?? null }
  removeItem(k: string) { this.m.delete(k) }
  setItem(k: string, v: string) { this.m.set(k, String(v)) }
}

for (const name of ['localStorage', 'sessionStorage'] as const) {
  let ok = false
  try { const s = window[name]; s.setItem('__probe', '1'); s.removeItem('__probe'); ok = true } catch { /* blocked */ }
  if (!ok) Object.defineProperty(window, name, { value: new MemoryStorage(), configurable: true })
}

export {}
