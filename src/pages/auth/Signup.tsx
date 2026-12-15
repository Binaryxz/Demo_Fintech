import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { User, Building2, Check } from 'lucide-react'
import { Logo, Field } from '../../components/ui'
import LangSwitch from '../../components/LangSwitch'
import { useT } from '../../lib/i18n'
import { passwordStrength, signup } from '../../lib/auth'
import { COUNTRIES } from '../../lib/assets'

export default function Signup() {
  const { t } = useT()
  const nav = useNavigate()
  const [f, setF] = useState({ type: 'individual' as 'individual' | 'business', name: '', businessName: '', email: '', phone: '', country: 'BR', password: '', pin: '', pin2: '', terms: false, privacy: false })
  const [err, setErr] = useState('')
  const s = passwordStrength(f.password)
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const valid = f.name.length > 3 && /\S+@\S+\.\S+/.test(f.email) && s >= 3 && f.pin.length >= 4 && f.pin === f.pin2 && f.terms && f.privacy && (f.type === 'individual' || f.businessName.length > 2)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    try { signup(f); nav('/kyc') } catch (x: any) { setErr(t(x.message)) }
  }
  return (
    <div className="min-h-full p-6">
      <div className="max-w-xl mx-auto">
        <div className="flex justify-between items-center mb-10"><Link to="/"><Logo /></Link><LangSwitch /></div>
        <form onSubmit={submit} className="card card-pad fade-up">
          <h1 className="text-2xl font-extrabold">{t('auth.openAccount')}</h1>
          <p className="text-sm text-ink-300 mt-1 mb-6">{t('auth.signupSub')}</p>
          <div className="grid grid-cols-2 gap-3 mb-6">
            {(['individual', 'business'] as const).map((ty) => (
              <button type="button" key={ty} onClick={() => setF({ ...f, type: ty })} className={`rounded-2xl border p-4 text-left cursor-pointer transition ${f.type === ty ? 'border-brand-500 bg-brand-500/10' : 'border-white/10 bg-ink-900'}`}>
                {ty === 'individual' ? <User className="text-brand-300" /> : <Building2 className="text-brand-300" />}
                <div className="font-bold mt-2 text-sm">{t('auth.type.' + ty)}</div>
                <div className="text-[11px] text-ink-400">{t('auth.type.' + ty + '.d')}</div>
              </button>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2"><Field label={t('kyc.fullName')}><input className="input" value={f.name} onChange={set('name')} required /></Field></div>
            {f.type === 'business' && <div className="sm:col-span-2"><Field label={t('kyb.legalName')}><input className="input" value={f.businessName} onChange={set('businessName')} /></Field></div>}
            <Field label={t('auth.email')}><input className="input" type="email" value={f.email} onChange={set('email')} required /></Field>
            <Field label={t('auth.phone')}><input className="input" value={f.phone} onChange={set('phone')} placeholder="+55 11 9...." /></Field>
            <div className="sm:col-span-2"><Field label={t('kyc.country')}><select className="input" value={f.country} onChange={set('country')}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Field></div>
            <div className="sm:col-span-2">
              <Field label={t('auth.password')} hint={t('auth.pwHint')}><input className="input" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
              <div className="flex gap-1 mt-2">{[0, 1, 2, 3].map((i) => <div key={i} className={`h-1 flex-1 rounded-full ${i < s ? (s < 3 ? 'bg-amber-400' : 'bg-mint-400') : 'bg-ink-600'}`} />)}</div>
            </div>
            <Field label={t('auth.pinCreate')}><input className="input tracking-[0.4em]" type="password" inputMode="numeric" maxLength={6} value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, '') })} /></Field>
            <Field label={t('auth.pinRepeat')}><input className="input tracking-[0.4em]" type="password" inputMode="numeric" maxLength={6} value={f.pin2} onChange={(e) => setF({ ...f, pin2: e.target.value.replace(/\D/g, '') })} /></Field>
          </div>
          <label className="flex gap-3 mt-6 text-sm text-ink-300 cursor-pointer"><input type="checkbox" checked={f.terms} onChange={set('terms')} className="mt-1 accent-brand-500" />{t('auth.terms')}</label>
          <label className="flex gap-3 mt-3 text-sm text-ink-300 cursor-pointer"><input type="checkbox" checked={f.privacy} onChange={set('privacy')} className="mt-1 accent-brand-500" />{t('auth.privacy')}</label>
          {err && <div className="mt-4 text-sm text-rose-300">{err}</div>}
          <button disabled={!valid} className="btn-primary w-full mt-6 h-12"><Check size={16} />{t('auth.createAccount')}</button>
          <p className="text-sm text-ink-300 mt-5 text-center">{t('auth.haveAccount')} <Link to="/login" className="text-brand-300 font-semibold">{t('auth.login')}</Link></p>
        </form>
      </div>
    </div>
  )
}
