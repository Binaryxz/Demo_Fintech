import type React from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Logo } from './ui'
import LangSwitch from './LangSwitch'

export const flag = (cc: string) => cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '🏳️'
export const DIAL: Record<string, string> = { BR: '+55', US: '+1', CA: '+1', PT: '+351', ES: '+34', CN: '+86', AR: '+54', MX: '+52', GB: '+44', DE: '+49', FR: '+33', CH: '+41', JP: '+81', CO: '+57', CL: '+56', UY: '+598', AE: '+971', SG: '+65', IT: '+39', NL: '+31', IE: '+353', AU: '+61', IN: '+91', PE: '+51', PY: '+595', HK: '+852', KR: '+82' }

/** Full-screen, one-question-per-screen onboarding layout. */
export function OnboardShell({ step, total, onBack, children, footer }: { step?: number; total?: number; onBack?: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col bg-[#0b0c10]">
      <header className="flex items-center gap-4 px-5 h-16 max-w-2xl w-full mx-auto">
        {onBack ? <button onClick={onBack} aria-label="Back" className="grid place-items-center size-10 -ml-2 rounded-full hover:bg-white/10 cursor-pointer"><ArrowLeft size={22} /></button> : <Link to="/"><Logo size={26} /></Link>}
        {total ? <div className="flex-1 h-1 rounded-full bg-white/10 overflow-hidden"><div className="h-full bg-white rounded-full transition-all duration-500" style={{ width: `${((step ?? 0) + 1) / total * 100}%` }} /></div> : <div className="flex-1" />}
        <LangSwitch />
      </header>
      <main className="flex-1 w-full max-w-md mx-auto px-6 pt-6 pb-8 fade-up" key={step}>{children}</main>
      {footer && <div className="sticky bottom-0 w-full max-w-md mx-auto px-6 pb-8 pt-3 bg-gradient-to-t from-[#0b0c10] via-[#0b0c10] to-transparent">{footer}</div>}
    </div>
  )
}
export function OTitle({ title, sub }: { title: string; sub?: React.ReactNode }) {
  return <div className="mb-8"><h1 className="text-[32px] leading-[1.08] font-bold tracking-[-0.03em]">{title}</h1>{sub && <p className="text-[16px] text-white/60 mt-3 leading-relaxed">{sub}</p>}</div>
}
export function OButton({ children, disabled, onClick, type = 'button', variant = 'primary' }: { children: React.ReactNode; disabled?: boolean; onClick?: () => void; type?: 'button' | 'submit'; variant?: 'primary' | 'ghost' }) {
  const cls = variant === 'primary' ? 'bg-white text-[#0b0c10] hover:bg-white/90 disabled:bg-white/15 disabled:text-white/40' : 'text-white hover:bg-white/10'
  return <button type={type} disabled={disabled} onClick={onClick} className={`w-full h-14 rounded-full text-[17px] font-semibold transition cursor-pointer disabled:cursor-not-allowed ${cls}`}>{children}</button>
}
export function OInput(props: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const { label, className = '', ...rest } = props
  return (
    <label className="block rounded-2xl bg-[#1a1c22] px-4 pt-2.5 pb-2 border border-transparent focus-within:border-white/40 transition">
      {label && <span className="block text-[12px] text-white/50">{label}</span>}
      <input {...rest} className={`w-full bg-transparent outline-none text-[18px] py-1 placeholder:text-white/25 ${className}`} />
    </label>
  )
}
/** Passcode dots + numeric keypad. */
export function Passcode({ value, onChange, length = 4, error }: { value: string; onChange: (v: string) => void; length?: number; error?: boolean }) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫']
  return (
    <div>
      <div className={`flex justify-center gap-5 my-10 ${error ? 'animate-[shake_.4s]' : ''}`}>
        {Array.from({ length }, (_, i) => <span key={i} className={`size-4 rounded-full transition ${i < value.length ? (error ? 'bg-rose-400' : 'bg-white') : 'bg-white/15'}`} />)}
      </div>
      <div className="grid grid-cols-3 gap-y-3 max-w-[300px] mx-auto">
        {keys.map((k, i) => k === '' ? <span key={i} /> : (
          <button key={i} type="button" onClick={() => onChange(k === '⌫' ? value.slice(0, -1) : (value + k).slice(0, length))} className="h-16 rounded-full text-[28px] font-medium hover:bg-white/10 active:bg-white/15 cursor-pointer">{k}</button>
        ))}
      </div>
    </div>
  )
}
