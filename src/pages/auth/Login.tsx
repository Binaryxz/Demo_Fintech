import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, User, Store, ShieldAlert, Crown, RotateCcw, Headphones, ChevronDown } from 'lucide-react'
import { toast } from '../../components/ui'
import { OnboardShell, OTitle, OButton, OInput } from '../../components/Onboard'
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
  const [team, setTeam] = useState(false)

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
    <OnboardShell onBack={twofa ? () => { setTwofa(null); setCode(''); setErr('') } : undefined}>
      {!twofa ? (
        <form onSubmit={submit}>
          <OTitle title={t('ob.login.t')} sub={t('ob.login.d')} />
          <div className="space-y-3">
            <OInput label={t('auth.email')} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            <div className="relative">
              <OInput label={t('auth.password')} type={show ? 'text' : 'password'} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required className="pr-10" />
              <button type="button" onClick={() => setShow(!show)} aria-label="Show password" className="absolute right-4 top-1/2 -translate-y-1/2 text-white/50 cursor-pointer">{show ? <EyeOff size={20} /> : <Eye size={20} />}</button>
            </div>
          </div>
          <button type="button" onClick={() => toast('info', t('ob.forgot'), email || t('auth.email'))} className="mt-4 text-[15px] font-semibold underline underline-offset-4 cursor-pointer">{t('ob.forgot')}</button>
          {err && <div className="mt-5 text-[14px] text-rose-300 bg-rose-500/10 rounded-2xl px-4 py-3">{err}</div>}
          <div className="mt-8"><OButton type="submit" disabled={!email || !pw}>{t('auth.login')}</OButton></div>
          <p className="text-[15px] text-white/60 mt-6 text-center">{t('auth.noAccount')} <Link to="/signup" className="text-white font-semibold underline underline-offset-4">{t('auth.openAccount')}</Link></p>

          <div className="mt-12 border-t border-white/10 pt-5">
            <button type="button" onClick={() => setTeam(!team)} className="w-full flex items-center justify-between text-[14px] text-white/50 cursor-pointer">{t('ob.team')}<ChevronDown size={16} className={`transition ${team ? 'rotate-180' : ''}`} /></button>
            {team && (
              <div className="mt-4">
                <div className="grid grid-cols-2 gap-2">
                  {quick.map((q) => (
                    <button type="button" key={q.k} onClick={() => { setEmail(q.c.email); setPw(q.c.password); submit(undefined, q.c.email, q.c.password) }} className="flex items-center gap-2.5 rounded-2xl bg-[#1a1c22] hover:bg-[#22252c] px-3 py-3 text-left cursor-pointer transition">
                      <span className="grid place-items-center size-8 rounded-full bg-white/10">{q.i}</span>
                      <span className="min-w-0"><span className="block text-[13px] font-semibold">{t('role.' + q.k)}</span><span className="block text-[11px] text-white/45 truncate">{q.c.email}</span></span>
                    </button>
                  ))}
                </div>
                <div className="text-[12px] text-white/40 mt-3">{t('auth.demoPins')}</div>
                {isTampered() && <div className="text-xs text-amber-300 mt-3">{t('sec.tamper')}</div>}
                <button type="button" onClick={() => { resetDB(seedBase, populate); toast('ok', t('auth.resetDone')) }} className="mt-3 text-[12px] text-white/40 hover:text-white flex items-center gap-1 cursor-pointer"><RotateCcw size={12} />{t('auth.reset')}</button>
              </div>
            )}
          </div>
        </form>
      ) : (
        <div>
          <OTitle title={t('auth.2faTitle')} sub={t('auth.2faSub')} />
          <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="w-full h-16 rounded-2xl bg-[#1a1c22] text-center text-[28px] tracking-[0.5em] outline-none border border-transparent focus:border-white/40" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && verify()} />
          {err && <div className="mt-3 text-[14px] text-rose-300">{err}</div>}
          <div className="mt-8"><OButton disabled={code.length < 6} onClick={verify}>{t('common.confirm')}</OButton></div>
        </div>
      )}
    </OnboardShell>
  )
}
