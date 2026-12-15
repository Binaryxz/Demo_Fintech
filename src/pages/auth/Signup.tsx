import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { User, Building2, ChevronRight, Check, Search, MessageSquare } from 'lucide-react'
import { useT } from '../../lib/i18n'
import { passwordStrength, signup } from '../../lib/auth'
import { COUNTRIES } from '../../lib/assets'
import { OnboardShell, OTitle, OButton, OInput, Passcode, flag, DIAL } from '../../components/Onboard'

type Step = 'type' | 'country' | 'phone' | 'otp' | 'email' | 'name' | 'company' | 'password' | 'pin' | 'pin2' | 'terms'
const SANCTIONED = ['IR', 'KP', 'RU', 'SY', 'VE', 'MM']

export default function Signup() {
  const { t } = useT()
  const nav = useNavigate()
  const [f, setF] = useState({ type: 'individual' as 'individual' | 'business', country: 'BR', phone: '', email: '', first: '', last: '', businessName: '', password: '', pin: '', pin2: '', terms: false, privacy: false, marketing: false })
  const steps: Step[] = ['type', 'country', 'phone', 'otp', 'email', 'name', ...(f.type === 'business' ? ['company' as Step] : []), 'password', 'pin', 'pin2', 'terms']
  const [i, setI] = useState(0)
  const cur = steps[i]
  const next = () => setI((x) => Math.min(steps.length - 1, x + 1))
  const back = () => (i === 0 ? nav('/') : setI(i - 1))
  const set = (k: keyof typeof f, v: any) => setF((p) => ({ ...p, [k]: v }))

  // phone verification (code delivered as an on-screen SMS)
  const [code, setCode] = useState('')
  const [sent, setSent] = useState('')
  const [otpErr, setOtpErr] = useState(false)
  const [sms, setSms] = useState(false)
  const sendCode = () => {
    const c = String(Math.floor(100000 + Math.random() * 900000))
    setSent(c); setCode(''); setOtpErr(false); setSms(true)
    setTimeout(() => setSms(false), 9000)
  }
  useEffect(() => { if (cur === 'otp' && !sent) sendCode() }, [cur]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (cur !== 'otp' || code.length < 6) return
    if (code === sent) { setSms(false); next() } else setOtpErr(true)
  }, [code]) // eslint-disable-line react-hooks/exhaustive-deps

  const [pinErr, setPinErr] = useState(false)
  useEffect(() => { if (cur === 'pin' && f.pin.length === 4) setTimeout(next, 180) }, [f.pin]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (cur !== 'pin2' || f.pin2.length < 4) return
    if (f.pin2 === f.pin) setTimeout(next, 180)
    else { setPinErr(true); setTimeout(() => { setPinErr(false); setF((p) => ({ ...p, pin: '', pin2: '' })); setI(steps.indexOf('pin')) }, 900) }
  }, [f.pin2]) // eslint-disable-line react-hooks/exhaustive-deps

  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const dial = DIAL[f.country] ?? '+'
  const phoneDigits = f.phone.replace(/\D/g, '')
  const fullPhone = `${dial} ${f.phone}`
  const pw = f.password
  const rules = [pw.length >= 8, /[A-Z]/.test(pw) && /[a-z]/.test(pw), /\d/.test(pw)]
  const strength = passwordStrength(pw)
  const countries = useMemo(() => COUNTRIES.filter(([c, n]) => !SANCTIONED.includes(c) && (n.toLowerCase().includes(q.toLowerCase()) || c.toLowerCase() === q.toLowerCase())), [q])

  const valid: Record<Step, boolean> = {
    type: true, country: !!f.country, phone: phoneDigits.length >= 8, otp: false, email: /^\S+@\S+\.\S{2,}$/.test(f.email),
    name: f.first.trim().length > 1 && f.last.trim().length > 1, company: f.businessName.trim().length > 2,
    password: rules.every(Boolean) && strength >= 3, pin: false, pin2: false, terms: f.terms && f.privacy,
  }

  const create = () => {
    setErr('')
    try {
      signup({ type: f.type, name: `${f.first.trim()} ${f.last.trim()}`, businessName: f.businessName || undefined, email: f.email, phone: fullPhone, country: f.country, password: f.password, pin: f.pin })
      nav('/kyc')
    } catch (x: any) {
      setErr(t(x.message))
      if (x.message === 'auth.emailTaken') setI(steps.indexOf('email'))
    }
  }

  const footer =
    cur === 'otp' || cur === 'pin' || cur === 'pin2' || cur === 'country' || cur === 'type' ? undefined
      : cur === 'terms' ? <OButton disabled={!valid.terms} onClick={create}>{t('auth.createAccount')}</OButton>
        : <OButton disabled={!valid[cur]} onClick={next}>{t('ob.continue')}</OButton>

  return (
    <OnboardShell step={i} total={steps.length} onBack={back} footer={footer}>
      {sms && (
        <div className="fixed top-3 inset-x-3 z-50 mx-auto max-w-sm rounded-[22px] bg-[#2a2c33]/95 backdrop-blur px-4 py-3 shadow-2xl fade-up">
          <div className="flex items-center gap-2 text-[12px] text-white/60"><span className="grid place-items-center size-5 rounded-md bg-[#43d18b] text-white"><MessageSquare size={12} /></span>{t('ob.sms.from')}</div>
          <div className="text-[14px] mt-1.5 font-medium">VELTRA</div>
          <div className="text-[14px] text-white/85">{t('ob.sms', { c: sent })}</div>
        </div>
      )}

      {cur === 'type' && (
        <>
          <OTitle title={t('ob.type.t')} sub={t('ob.type.d')} />
          <div className="space-y-3">
            {(['individual', 'business'] as const).map((ty) => (
              <button key={ty} onClick={() => { set('type', ty); next() }} className="w-full flex items-center gap-4 rounded-3xl bg-[#1a1c22] hover:bg-[#22252c] px-5 py-5 text-left cursor-pointer transition">
                <span className="grid place-items-center size-12 rounded-full bg-white/10">{ty === 'individual' ? <User size={22} /> : <Building2 size={22} />}</span>
                <span className="flex-1"><span className="block text-[17px] font-semibold">{t('auth.type.' + ty)}</span><span className="block text-[13px] text-white/55 mt-0.5">{t('auth.type.' + ty + '.d')}</span></span>
                <ChevronRight className="text-white/40" />
              </button>
            ))}
          </div>
          <p className="text-[15px] text-white/60 mt-10 text-center">{t('auth.haveAccount')} <Link to="/login" className="text-white font-semibold underline underline-offset-4">{t('auth.login')}</Link></p>
        </>
      )}

      {cur === 'country' && (
        <>
          <OTitle title={t('ob.country.t')} sub={t('ob.country.d')} />
          <label className="flex items-center gap-3 rounded-2xl bg-[#1a1c22] px-4 h-14 mb-3"><Search size={18} className="text-white/40" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ob.search')} className="flex-1 bg-transparent outline-none text-[17px] placeholder:text-white/30" /></label>
          <div className="rounded-3xl bg-[#1a1c22] divide-y divide-white/5 overflow-hidden">
            {countries.map(([c, n]) => (
              <button key={c} onClick={() => { set('country', c); next() }} className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-white/5 cursor-pointer">
                <span className="text-2xl">{flag(c)}</span><span className="flex-1 text-[16px]">{n}</span>{f.country === c && <Check size={18} className="text-white" />}
              </button>
            ))}
          </div>
        </>
      )}

      {cur === 'phone' && (
        <>
          <OTitle title={t('ob.phone.t')} sub={t('ob.phone.d')} />
          <div className="flex gap-2">
            <button onClick={() => setI(steps.indexOf('country'))} className="shrink-0 flex items-center gap-2 rounded-2xl bg-[#1a1c22] px-4 text-[18px] cursor-pointer">{flag(f.country)} {dial}</button>
            <div className="flex-1"><OInput autoFocus label={t('ob.phone.l')} inputMode="tel" autoComplete="tel-national" value={f.phone} onChange={(e) => set('phone', e.target.value.replace(/[^\d\s()-]/g, ''))} onKeyDown={(e) => e.key === 'Enter' && valid.phone && next()} /></div>
          </div>
        </>
      )}

      {cur === 'otp' && (
        <>
          <OTitle title={t('ob.otp.t')} sub={t('ob.otp.d', { p: fullPhone })} />
          <div className="relative">
            <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => { setOtpErr(false); setCode(e.target.value.replace(/\D/g, '')) }} className="absolute inset-0 opacity-0" aria-label={t('ob.otp.t')} />
            <div className="grid grid-cols-6 gap-2 pointer-events-none">
              {Array.from({ length: 6 }, (_, k) => <div key={k} className={`h-16 rounded-2xl bg-[#1a1c22] grid place-items-center text-[26px] font-semibold border ${otpErr ? 'border-rose-400' : k === code.length ? 'border-white/50' : 'border-transparent'}`}>{code[k] ?? ''}</div>)}
            </div>
          </div>
          {otpErr && <div className="text-rose-300 text-[14px] mt-3">{t('ob.otp.wrong')}</div>}
          <button onClick={sendCode} className="mt-8 text-[15px] font-semibold underline underline-offset-4 cursor-pointer">{t('ob.otp.resend')}</button>
        </>
      )}

      {cur === 'email' && (
        <>
          <OTitle title={t('ob.email.t')} sub={t('ob.email.d')} />
          <OInput autoFocus label={t('auth.email')} type="email" autoComplete="email" value={f.email} onChange={(e) => { setErr(''); set('email', e.target.value) }} onKeyDown={(e) => e.key === 'Enter' && valid.email && next()} />
          {err && <div className="text-rose-300 text-[14px] mt-3">{err}</div>}
        </>
      )}

      {cur === 'name' && (
        <>
          <OTitle title={t('ob.name.t')} sub={t('ob.name.d')} />
          <div className="space-y-3">
            <OInput autoFocus label={t('ob.first')} autoComplete="given-name" value={f.first} onChange={(e) => set('first', e.target.value)} />
            <OInput label={t('ob.last')} autoComplete="family-name" value={f.last} onChange={(e) => set('last', e.target.value)} onKeyDown={(e) => e.key === 'Enter' && valid.name && next()} />
          </div>
        </>
      )}

      {cur === 'company' && (
        <>
          <OTitle title={t('ob.company.t')} sub={t('ob.company.d')} />
          <OInput autoFocus label={t('kyb.legalName')} autoComplete="organization" value={f.businessName} onChange={(e) => set('businessName', e.target.value)} onKeyDown={(e) => e.key === 'Enter' && valid.company && next()} />
        </>
      )}

      {cur === 'password' && (
        <>
          <OTitle title={t('ob.pw.t')} sub={t('ob.pw.d')} />
          <OInput autoFocus label={t('auth.password')} type="password" autoComplete="new-password" value={f.password} onChange={(e) => set('password', e.target.value)} onKeyDown={(e) => e.key === 'Enter' && valid.password && next()} />
          <div className="flex gap-1.5 mt-4">{[0, 1, 2, 3].map((k) => <div key={k} className={`h-1 flex-1 rounded-full ${k < strength ? (strength < 3 ? 'bg-amber-400' : 'bg-[#43d18b]') : 'bg-white/10'}`} />)}</div>
          <ul className="mt-5 space-y-2.5">
            {['ob.pw.r1', 'ob.pw.r2', 'ob.pw.r3'].map((k, n) => (
              <li key={k} className={`flex items-center gap-3 text-[15px] ${rules[n] ? 'text-white' : 'text-white/45'}`}><span className={`grid place-items-center size-5 rounded-full ${rules[n] ? 'bg-[#43d18b] text-black' : 'bg-white/10'}`}>{rules[n] && <Check size={13} strokeWidth={3} />}</span>{t(k)}</li>
            ))}
          </ul>
        </>
      )}

      {cur === 'pin' && (<><OTitle title={t('ob.pin.t')} sub={t('ob.pin.d')} /><Passcode value={f.pin} onChange={(v) => set('pin', v)} /></>)}
      {cur === 'pin2' && (<><OTitle title={t('ob.pin2.t')} sub={pinErr ? <span className="text-rose-300">{t('ob.pin.mismatch')}</span> : t('ob.pin.d')} /><Passcode value={f.pin2} onChange={(v) => set('pin2', v)} error={pinErr} /></>)}

      {cur === 'terms' && (
        <>
          <OTitle title={t('ob.terms.t')} sub={t('ob.terms.d')} />
          <div className="rounded-3xl bg-[#1a1c22] divide-y divide-white/5">
            {([['terms', 'auth.terms'], ['privacy', 'auth.privacy'], ['marketing', 'ob.marketing']] as const).map(([k, l]) => (
              <label key={k} className="flex items-start gap-4 px-5 py-4 cursor-pointer">
                <input type="checkbox" checked={f[k]} onChange={(e) => set(k, e.target.checked)} className="sr-only peer" />
                <span className={`mt-0.5 grid place-items-center size-6 shrink-0 rounded-full border-2 ${f[k] ? 'bg-white border-white text-black' : 'border-white/30'}`}>{f[k] && <Check size={14} strokeWidth={3} />}</span>
                <span className="text-[15px] text-white/80 leading-snug">{t(l)}</span>
              </label>
            ))}
          </div>
          {err && <div className="text-rose-300 text-[14px] mt-3">{err}</div>}
        </>
      )}
    </OnboardShell>
  )
}
