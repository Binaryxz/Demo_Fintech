import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { X, Check, AlertTriangle, Info, ShieldCheck, Lock } from 'lucide-react'
import { ASSET_META, type Asset, isCrypto } from '../lib/assets'
import { useT } from '../lib/i18n'
import { verifyPin, getSession } from '../lib/auth'
import { findUser, getDB } from '../lib/store'
import { verifyTotp } from '../lib/crypto'

// ---------------------------------------------------------------- Brand
export function LogoMark({ size = 32 }: { size?: number }) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="Veltra">
      <defs>
        <linearGradient id={id + 'g'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a6d6fd" /><stop offset=".55" stopColor="#6fbafc" /><stop offset="1" stopColor="#305bf3" /></linearGradient>
        <linearGradient id={id + 'b'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#23262f" /><stop offset="1" stopColor="#0b0c10" /></linearGradient>
        <radialGradient id={id + 'r'} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#305bf3" stopOpacity=".45" /><stop offset="1" stopColor="#305bf3" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="64" height="64" rx="19" fill={`url(#${id}b)`} />
      <circle cx="32" cy="40" r="26" fill={`url(#${id}r)`} />
      <rect x="0.5" y="0.5" width="63" height="63" rx="18.5" fill="none" stroke="white" strokeOpacity=".1" />
      <path d="M16 20 L29.4 46 Q32 51 34.6 46 L48 20" fill="none" stroke={`url(#${id}g)`} strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="48" cy="20" r="4.8" fill="#d06978" />
    </svg>
  )
}
export function Logo({ size = 30, sub }: { size?: number; sub?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark size={size} />
      <div className="leading-none">
        <div className="font-bold tracking-[-0.02em] text-[20px] text-white">veltra<span className="text-rose-500">.</span></div>
        {sub && <div className="text-[10px] uppercase tracking-[0.18em] text-ink-400 mt-1 font-semibold">{sub}</div>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Asset icon
export function AssetIcon({ a, size = 36 }: { a: Asset; size?: number }) {
  const m = ASSET_META[a]
  if (!isCrypto(a)) return <div className="icon-bubble" style={{ width: size, height: size, fontSize: size * 0.5 }}>{m.flag}</div>
  return (
    <div className="grid place-items-center rounded-full shrink-0 font-bold text-white" style={{ width: size, height: size, fontSize: size * 0.4, background: `radial-gradient(circle at 30% 25%, ${m.color}, ${m.color}99 70%)`, boxShadow: `0 6px 16px -6px ${m.color}aa, inset 0 1px 0 rgba(255,255,255,.3)` }}>
      {a === 'DEPIX' ? 'D' : m.symbol}
    </div>
  )
}

// ---------------------------------------------------------------- Modal / Sheet
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm p-0 md:p-6" onMouseDown={onClose}>
      <div onMouseDown={(e) => e.stopPropagation()} className={`fade-up w-full ${wide ? 'md:max-w-3xl' : 'md:max-w-md'} max-h-[92vh] overflow-y-auto rounded-t-[28px] md:rounded-[28px] bg-[#13151b]/95 backdrop-blur-2xl border border-white/10 shadow-[0_40px_80px_-20px_rgba(0,0,0,.9)]`}>
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 pt-5 pb-3 bg-[#13151b]/95 backdrop-blur">
          <div className="text-lg font-bold">{title}</div>
          <button onClick={onClose} className="grid place-items-center size-9 rounded-full bg-white/5 hover:bg-white/10 cursor-pointer"><X size={18} /></button>
        </div>
        <div className="px-6 pb-6">{children}</div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Toasts
type Toast = { id: number; kind: 'ok' | 'err' | 'info'; text: string; sub?: string }
let toasts: Toast[] = []
const tl = new Set<(t: Toast[]) => void>()
export function toast(kind: Toast['kind'], text: string, sub?: string) {
  const t = { id: Math.random(), kind, text, sub }
  toasts = [...toasts, t]
  tl.forEach((f) => f(toasts))
  setTimeout(() => { toasts = toasts.filter((x) => x.id !== t.id); tl.forEach((f) => f(toasts)) }, 5000)
}
export function Toaster() {
  const [list, set] = useState<Toast[]>([])
  useEffect(() => { tl.add(set); return () => { tl.delete(set) } }, [])
  return (
    <div className="fixed top-4 right-4 left-4 md:left-auto z-[70] flex flex-col gap-2 md:w-96">
      {list.map((t) => (
        <div key={t.id} className="fade-up flex gap-3 items-start rounded-2xl glass bg-[#15171d]/90 p-4">
          <div className={`grid place-items-center size-8 rounded-full shrink-0 ${t.kind === 'ok' ? 'bg-mint-500/15 text-mint-400' : t.kind === 'err' ? 'bg-rose-500/15 text-rose-400' : 'bg-brand-500/15 text-brand-300'}`}>
            {t.kind === 'ok' ? <Check size={16} /> : t.kind === 'err' ? <AlertTriangle size={16} /> : <Info size={16} />}
          </div>
          <div className="min-w-0"><div className="text-sm font-semibold">{t.text}</div>{t.sub && <div className="text-xs text-ink-300 mt-0.5 break-words">{t.sub}</div>}</div>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- Status chips
const STATUS_COLORS: Record<string, string> = {
  completed: 'bg-mint-500/12 text-mint-400', approved: 'bg-mint-500/12 text-mint-400', active: 'bg-mint-500/12 text-mint-400', paid: 'bg-mint-500/12 text-mint-400', online: 'bg-mint-500/12 text-mint-400', low: 'bg-mint-500/12 text-mint-400', closed_fp: 'bg-ink-600 text-ink-200', ok: 'bg-mint-500/12 text-mint-400',
  pending: 'bg-amber-500/12 text-amber-300', pending_review: 'bg-amber-500/12 text-amber-300', review: 'bg-amber-500/12 text-amber-300', awaiting: 'bg-amber-500/12 text-amber-300', medium: 'bg-amber-500/12 text-amber-300', investigating: 'bg-amber-500/12 text-amber-300', info_requested: 'bg-amber-500/12 text-amber-300', shipping: 'bg-sky-500/12 text-sky-300', open: 'bg-sky-500/12 text-sky-300', warn: 'bg-amber-500/12 text-amber-300',
  blocked: 'bg-rose-500/12 text-rose-300', rejected: 'bg-rose-500/12 text-rose-300', failed: 'bg-rose-500/12 text-rose-300', frozen: 'bg-sky-500/15 text-sky-300', high: 'bg-orange-500/15 text-orange-300', critical: 'bg-rose-500/15 text-rose-300', escalated: 'bg-rose-500/15 text-rose-300', sar_filed: 'bg-fuchsia-500/15 text-fuchsia-300', closed_tp: 'bg-rose-500/12 text-rose-300', fail: 'bg-rose-500/12 text-rose-300',
  reversed: 'bg-ink-600 text-ink-200', refunded: 'bg-ink-600 text-ink-200', expired: 'bg-ink-600 text-ink-300', cancelled: 'bg-ink-600 text-ink-300', closed: 'bg-ink-600 text-ink-300', offline: 'bg-ink-600 text-ink-300', none: 'bg-ink-600 text-ink-300', draft: 'bg-ink-600 text-ink-300', suspended: 'bg-rose-500/12 text-rose-300', overdue: 'bg-rose-500/15 text-rose-300', written_off: 'bg-ink-600 text-ink-300', scheduled: 'bg-sky-500/12 text-sky-300', anticipated: 'bg-mint-500/12 text-mint-400', settled: 'bg-ink-600 text-ink-200',
}
export function Status({ s }: { s: string }) {
  const { t } = useT()
  return <span className={`chip ${STATUS_COLORS[s] ?? 'bg-ink-600 text-ink-200'}`}><span className="size-1.5 rounded-full bg-current" />{t('st.' + s)}</span>
}

// ---------------------------------------------------------------- Charts (pure SVG)
export function Sparkline({ data, w = 120, h = 36, color }: { data: number[]; w?: number; h?: number; color?: string }) {
  const { d, up } = useMemo(() => {
    const min = Math.min(...data), max = Math.max(...data)
    const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - ((v - min) / (max - min || 1)) * (h - 4) - 2])
    return { d: 'M' + pts.map((p) => p.join(',')).join(' L'), up: data[data.length - 1] >= data[0] }
  }, [data, w, h])
  const c = color ?? (up ? '#6fbafc' : '#d06978')
  return <svg width={w} height={h} className="overflow-visible"><path d={d} fill="none" stroke={c} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" /></svg>
}

export function AreaChart({ data, h = 200, color = '#305bf3', labels }: { data: number[]; h?: number; color?: string; labels?: (v: number) => string }) {
  const id = useId()
  const [hover, setHover] = useState<number | null>(null)
  const W = 600
  const { pts, min, max } = useMemo(() => {
    const min = Math.min(...data), max = Math.max(...data)
    return { min, max, pts: data.map((v, i) => [(i / (data.length - 1)) * W, h - ((v - min) / (max - min || 1)) * (h - 24) - 12] as [number, number]) }
  }, [data, h])
  const line = 'M' + pts.map((p) => p.join(',')).join(' L')
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${h}`} className="w-full" style={{ height: h }} preserveAspectRatio="none"
        onMouseMove={(e) => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); setHover(Math.round(((e.clientX - r.left) / r.width) * (data.length - 1))) }}
        onMouseLeave={() => setHover(null)}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1="0" x2={W} y1={h * g} y2={h * g} stroke="white" strokeOpacity=".04" />)}
        <path d={`${line} L${W},${h} L0,${h} Z`} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
        {hover !== null && pts[hover] && <><line x1={pts[hover][0]} x2={pts[hover][0]} y1="0" y2={h} stroke="white" strokeOpacity=".2" vectorEffect="non-scaling-stroke" /><circle cx={pts[hover][0]} cy={pts[hover][1]} r="4" fill={color} /></>}
      </svg>
      {hover !== null && data[hover] !== undefined && labels && <div className="absolute top-1 right-2 text-xs font-semibold bg-ink-700/90 rounded-lg px-2 py-1">{labels(data[hover])}</div>}
      {labels && <div className="flex justify-between text-[10px] text-ink-400 mt-1"><span>{labels(min)}</span><span>{labels(max)}</span></div>}
    </div>
  )
}

export function Donut({ parts, size = 150 }: { parts: { v: number; c: string }[]; size?: number }) {
  const total = parts.reduce((s, p) => s + p.v, 0) || 1
  let acc = 0
  const r = 52, C = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox="0 0 120 120">
      <circle cx="60" cy="60" r={r} fill="none" stroke="#1c1f27" strokeWidth="14" />
      {parts.map((p, i) => { const len = (p.v / total) * C; const el = <circle key={i} cx="60" cy="60" r={r} fill="none" stroke={p.c} strokeWidth="14" strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 60 60)" />; acc += len; return el })}
    </svg>
  )
}

export function Bars({ data, h = 120, color = '#305bf3' }: { data: { label: string; v: number }[]; h?: number; color?: string }) {
  const max = Math.max(...data.map((d) => d.v), 1)
  return (
    <div className="flex items-end gap-1.5" style={{ height: h }}>
      {data.map((d, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
          <div className="w-full rounded-md transition group-hover:opacity-80" style={{ height: Math.max(2, (d.v / max) * (h - 18)), background: color }} title={`${d.label}: ${d.v.toFixed(0)}`} />
          <div className="text-[9px] text-ink-400">{d.label}</div>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- Misc
export function Toggle({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={() => onChange(!on)} className={`relative h-6 w-11 rounded-full transition cursor-pointer disabled:opacity-40 ${on ? 'bg-brand-500 shadow-[0_0_14px_rgba(48,91,243,.6)]' : 'bg-ink-700 border border-white/10'}`}>
      <span className={`absolute top-0.5 size-5 rounded-full shadow transition ${on ? 'left-[22px] bg-white' : 'left-0.5 bg-ink-300'}`} />
    </button>
  )
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { v: T; label: ReactNode }[] }) {
  return (
    <div className="inline-flex p-1 rounded-full glass overflow-x-auto max-w-full">
      {items.map((it) => (
        <button key={it.v} onClick={() => onChange(it.v)} className={`px-4 h-8 rounded-full text-xs font-medium whitespace-nowrap transition cursor-pointer ${value === it.v ? 'bg-brand-500 text-white shadow-[0_6px_18px_-6px_rgba(48,91,243,.9)]' : 'text-ink-300 hover:text-white'}`}>{it.label}</button>
      ))}
    </div>
  )
}

export function PageHeader({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div><h1 className="text-2xl md:text-[32px] font-bold tracking-[-0.02em]">{title}</h1>{sub && <p className="text-sm text-ink-300 mt-1">{sub}</p>}</div>
      {right}
    </div>
  )
}

export function Stat({ label, value, sub, icon, tone = 'brand' }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; tone?: 'brand' | 'mint' | 'amber' | 'rose' }) {
  const tones = { brand: 'text-brand-300', mint: 'text-mint-400', amber: 'text-amber-300', rose: 'text-rose-400' }
  return (
    <div className="card card-pad">
      <div className="flex items-center justify-between"><div className="text-xs text-ink-300 font-medium">{label}</div>{icon && <div className={`icon-bubble size-10 ${tones[tone]}`}>{icon}</div>}</div>
      <div className="text-[26px] font-bold mt-2 tracking-tight">{value}</div>
      {sub && <div className="text-xs text-ink-400 mt-1">{sub}</div>}
    </div>
  )
}

export function Empty({ text }: { text: string }) {
  return <div className="text-center text-sm text-ink-400 py-10">{text}</div>
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return <label className="block"><span className="label">{label}</span>{children}{hint && <span className="block text-[11px] text-ink-400 mt-1">{hint}</span>}</label>
}

// ---------------------------------------------------------------- Step-up authentication (SCA)
export function StepUp({ open, onClose, onOk, title, summary }: { open: boolean; onClose: () => void; onOk: () => void; title?: string; summary?: ReactNode }) {
  const { t } = useT()
  const [pin, setPin] = useState('')
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const u = findUser(getDB(), getSession()?.userId)
  const need2fa = !!(u?.twoFA && u.totpSecret)
  useEffect(() => { if (open) { setPin(''); setCode(''); setErr('') } }, [open])
  const submit = async () => {
    setBusy(true)
    setErr('')
    try {
      if (!verifyPin(pin)) { setErr(t('sec.wrongPin')); return }
      if (need2fa && !(await verifyTotp(u!.totpSecret!, code))) { setErr(t('sec.wrong2fa')); return }
      onClose()
      onOk()
    } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title={<span className="flex items-center gap-2"><ShieldCheck className="text-mint-400" size={20} />{title ?? t('sec.confirmOp')}</span>}>
      {summary && <div className="rounded-2xl bg-ink-900 border border-white/5 p-4 mb-4 text-sm">{summary}</div>}
      <p className="text-xs text-ink-300 mb-4 flex gap-2"><Lock size={14} className="shrink-0 mt-0.5" />{t('sec.scaInfo')}</p>
      <Field label={t('sec.pin')}>
        <input autoFocus type="password" inputMode="numeric" maxLength={6} className="input text-center tracking-[0.6em] text-lg" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && !need2fa && submit()} />
      </Field>
      {need2fa && <div className="mt-3"><Field label={t('sec.totp')}><input inputMode="numeric" maxLength={6} className="input text-center tracking-[0.6em] text-lg" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && submit()} /></Field></div>}
      {err && <div className="text-rose-300 text-xs mt-3">{err}</div>}
      <button disabled={busy || pin.length < 4 || (need2fa && code.length < 6)} onClick={submit} className="btn-primary w-full mt-5">{t('common.confirm')}</button>
    </Modal>
  )
}

export function useStepUp() {
  const [state, set] = useState<{ open: boolean; fn?: () => void; summary?: ReactNode }>({ open: false })
  const el = <StepUp open={state.open} summary={state.summary} onClose={() => set({ open: false })} onOk={() => state.fn?.()} />
  return { ask: (fn: () => void, summary?: ReactNode) => set({ open: true, fn, summary }), el }
}

export function Row({ k, v, strong }: { k: ReactNode; v: ReactNode; strong?: boolean }) {
  return <div className="flex justify-between gap-4 py-1.5 text-sm"><span className="text-ink-300">{k}</span><span className={`text-right ${strong ? 'font-bold' : 'font-medium'}`}>{v}</span></div>
}

export function Copy({ text, children }: { text: string; children?: ReactNode }) {
  const { t } = useT()
  return <button className="text-xs font-semibold text-brand-300 hover:text-brand-50 cursor-pointer" onClick={() => { navigator.clipboard?.writeText(text); toast('ok', t('common.copied')) }}>{children ?? t('common.copy')}</button>
}

// ---------------------------------------------------------------- Wave chart (smooth multi-series, design-system signature)
function smooth(pts: [number, number][]) {
  if (pts.length < 2) return ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`
  }
  return d
}
export function WaveChart({ series, h = 160, dots = true, className = '', independent }: { series: { data: number[]; color: string }[]; h?: number; dots?: boolean; className?: string; independent?: boolean }) {
  const id = useId()
  const W = 800
  const all = series.flatMap((s) => s.data)
  const min = Math.min(...all), max = Math.max(...all)
  const paths = series.map((s) => {
    const lo = independent ? Math.min(...s.data) : min, hi = independent ? Math.max(...s.data) : max
    const pts = s.data.map((v, i) => [(i / Math.max(1, s.data.length - 1)) * W, h - ((v - lo) / (hi - lo || 1)) * (h - 30) - 15] as [number, number])
    return { d: smooth(pts), last: pts[Math.floor(pts.length * 0.78)], color: s.color }
  })
  return (
    <div className={`relative w-full ${className}`} style={{ height: h }}>
    <svg viewBox={`0 0 ${W} ${h}`} preserveAspectRatio="none" className="w-full overflow-visible" style={{ height: h }}>
      <defs><filter id={id} x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="5" /></filter></defs>
      {paths.map((p, i) => <path key={'g' + i} d={p.d} fill="none" stroke={p.color} strokeWidth="6" opacity=".35" filter={`url(#${id})`} vectorEffect="non-scaling-stroke" />)}
      {paths.map((p, i) => <path key={i} d={p.d} fill="none" stroke={p.color} strokeWidth="2.2" strokeLinecap="round" className="draw-line" vectorEffect="non-scaling-stroke" />)}
    </svg>
      {dots && paths.map((p, i) => p.last && <span key={'d' + i} className="absolute size-3.5 -ml-[7px] -mt-[7px] rounded-full border-2 bg-ink-900" style={{ left: `${(p.last[0] / W) * 100}%`, top: p.last[1], borderColor: p.color, boxShadow: `0 0 12px ${p.color}` }} />)}
    </div>
  )
}
