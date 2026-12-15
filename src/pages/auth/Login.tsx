import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, ShieldCheck, User, Store, ShieldAlert, Crown, RotateCcw, Headphones } from 'lucide-react'
import { Logo, Field, toast } from '../../components/ui'
import LangSwitch from '../../components/LangSwitch'
import { useT } from '../../lib/i18n'
import { check2FA, checkPassword } from '../../lib/auth'
import { DEMO, seedBase, populate } from '../../lib/seed'
import { findUser, getDB, resetDB, isTampered } from '../../lib/store'

export default function Login() {
  const { t } = useT()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  const [err, setErr] = useState('')
  const [twofa, setTwofa] = useState<string | null>(null)
  const [code, setCode] = useState('')

  const go = (userId: string) => {
    const u = findUser(getDB(), userId)!
    nav(['admin', 'compliance', 'support'].includes(u.role) ? '/admin' : u.kycStatus === 'none' ? '/kyc' : '/app')
  }
  const submit = (e?: React.FormEvent, em = email, p = pw) => {
    e?.preventDefault()
    setErr('')
    const r = checkPassword(em, p)
    if (!r.ok) { setErr(t(r.error) + (r.remaining !== undefined && r.error === 'auth.invalid' ? ` · ${t('auth.remaining', { n: r.remaining })}` : '')); return }
    if (r.needs2FA) { setTwofa(r.userId); return }
    go(r.userId)
  }
  const verify = async () => {
    if (await check2FA(twofa!, code)) go(twofa!)
    else setErr(t('sec.wrong2fa'))
  }
  const quick = [
    { k: 'customer', i: <User size={16} />, c: DEMO.customer },
    { k: 'merchant', i: <Store size={16} />, c: DEMO.merchant },
    { k: 'admin', i: <Crown size={16} />, c: DEMO.admin },
    { k: 'compliance', i: <ShieldAlert size={16} />, c: DEMO.compliance },
    { k: 'support', i: <Headphones size={16} />, c: DEMO.support },
  ]
  return (
    <div className="min-h-full grid lg:grid-cols-2">
      <div className="relative hidden lg:flex flex-col justify-between p-12 overflow-hidden gradient-brand">
        <div className="absolute inset-0 opacity-[0.08]" style={{ backgroundImage: 'repeating-linear-gradient(115deg,#fff 0 1px,transparent 1px 14px)' }} />
        <Link to="/" className="relative"><Logo /></Link>
        <div className="relative">
          <h2 className="text-5xl font-extrabold tracking-tight leading-[1.02] max-w-md">{t('auth.heroTitle')}</h2>
          <p className="text-white/80 mt-4 max-w-md">{t('auth.heroSub')}</p>
        </div>
        <div className="relative flex gap-6 text-xs text-white/70"><span>PCI DSS L1*</span><span>ISO 27001*</span><span>SOC 2 Type II*</span><span>* {t('auth.simulated')}</span></div>
      </div>
      <div className="flex flex-col p-6 md:p-12">
        <div className="flex justify-between items-center"><Link to="/" className="lg:hidden"><Logo /></Link><div className="ml-auto"><LangSwitch /></div></div>
        <div className="flex-1 grid place-items-center">
          <div className="w-full max-w-sm fade-up">
            {!twofa ? (
              <form onSubmit={submit}>
                <h1 className="text-3xl font-extrabold tracking-tight">{t('auth.welcome')}</h1>
                <p className="text-sm text-ink-300 mt-1 mb-8">{t('auth.loginSub')}</p>
                <div className="space-y-4">
                  <Field label={t('auth.email')}><input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
                  <Field label={t('auth.password')}>
                    <div className="relative">
                      <input className="input pr-12" type={show ? 'text' : 'password'} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
                      <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-3 text-ink-400 cursor-pointer">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                    </div>
                  </Field>
                </div>
                {err && <div className="mt-4 text-sm text-rose-300 bg-rose-500/10 rounded-xl px-3 py-2">{err}</div>}
                <button className="btn-primary w-full mt-6 h-12">{t('auth.login')}</button>
                <p className="text-sm text-ink-300 mt-5 text-center">{t('auth.noAccount')} <Link to="/signup" className="text-brand-300 font-semibold">{t('auth.openAccount')}</Link></p>
              </form>
            ) : (
              <div>
                <div className="grid place-items-center size-14 rounded-2xl bg-mint-500/15 text-mint-400 mb-5"><ShieldCheck /></div>
                <h1 className="text-2xl font-extrabold">{t('auth.2faTitle')}</h1>
                <p className="text-sm text-ink-300 mt-1 mb-6">{t('auth.2faSub')}</p>
                <input autoFocus inputMode="numeric" maxLength={6} className="input text-center text-2xl tracking-[0.5em] h-14" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && verify()} />
                {err && <div className="mt-3 text-sm text-rose-300">{err}</div>}
                <button disabled={code.length < 6} onClick={verify} className="btn-primary w-full mt-5 h-12">{t('common.confirm')}</button>
                <button onClick={() => { setTwofa(null); setCode('') }} className="btn-ghost w-full mt-2">{t('common.back')}</button>
              </div>
            )}

            <div className="mt-10">
              <div className="text-[11px] uppercase tracking-widest text-ink-400 font-semibold mb-3">{t('auth.demoAccess')}</div>
              <div className="grid grid-cols-2 gap-2">
                {quick.map((q) => (
                  <button key={q.k} onClick={() => { setEmail(q.c.email); setPw(q.c.password); submit(undefined, q.c.email, q.c.password) }} className="flex items-center gap-2 rounded-2xl border border-white/[0.06] bg-ink-800 hover:border-brand-500/50 px-3 py-3 text-left cursor-pointer transition">
                    <span className="grid place-items-center size-8 rounded-xl bg-brand-500/15 text-brand-300">{q.i}</span>
                    <span><span className="block text-xs font-bold">{t('role.' + q.k)}</span><span className="block text-[10px] text-ink-400">{q.c.email}</span></span>
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-ink-400 mt-3">{t('auth.demoPins')}</div>
              {isTampered() && <div className="text-xs text-amber-300 mt-3">{t('sec.tamper')}</div>}
              <button onClick={() => { resetDB(seedBase, populate); toast('ok', t('auth.resetDone')) }} className="mt-3 text-xs text-ink-400 hover:text-white flex items-center gap-1 cursor-pointer"><RotateCcw size={12} />{t('auth.reset')}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
