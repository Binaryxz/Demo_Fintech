import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ShieldCheck, Smartphone, KeyRound, Fingerprint, MonitorSmartphone, BookUser, Activity, Lock, Plus, Trash2, Shield, AlertTriangle } from 'lucide-react'
import { useMe } from './AppLayout'
import { useT, fmtDate, fmtRel } from '../../lib/i18n'
import { PageHeader, Toggle, Modal, Field, toast, useStepUp, Copy, Status } from '../../components/ui'
import { audit, mutate, patchUser, uid } from '../../lib/store'
import { makeCredential, randomBase32, totp, verifyCredential, verifyTotp } from '../../lib/crypto'
import { passwordStrength, IDLE_LOCK_MS } from '../../lib/auth'
import { CRYPTOS, NETWORKS, type Crypto } from '../../lib/assets'
import { validAddress } from '../../lib/validators'

export default function Security() {
  const { t } = useT()
  const { me } = useMe()
  const [setup2fa, setSetup2fa] = useState(false)
  const [pw, setPw] = useState(false)
  const [pin, setPin] = useState(false)
  const [wl, setWl] = useState(false)
  const step = useStepUp()
  const upd = (p: Parameters<typeof patchUser>[2], action: string) => mutate((d) => { patchUser(d, me.id, p); audit(d, me.email, action, me.id) })
  const score = [me.twoFA, me.antiPhishing, me.whitelist.length > 0, me.devices.every((d) => d.trusted || d.lastSeen > Date.now() - 86400000 * 30), true].filter(Boolean).length
  return (
    <div className="fade-up">
      <PageHeader title={t('nav.security')} sub={t('sec.sub')} />
      <div className="grid xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <div className="card card-pad flex items-center gap-5">
            <div className="relative size-20 shrink-0">
              <svg viewBox="0 0 36 36" className="size-20 -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#262a34" strokeWidth="3" /><circle cx="18" cy="18" r="15.5" fill="none" stroke={score >= 4 ? '#6fbafc' : '#fbbf24'} strokeWidth="3" strokeDasharray={`${(score / 5) * 97} 97`} strokeLinecap="round" /></svg>
              <div className="absolute inset-0 grid place-items-center font-extrabold">{score}/5</div>
            </div>
            <div><div className="font-bold text-lg">{t('sec.score')}</div><div className="text-sm text-ink-300">{score >= 4 ? t('sec.scoreGood') : t('sec.scoreImprove')}</div></div>
          </div>
          <div className="card card-pad divide-y divide-white/5">
            <Item i={<Smartphone />} title={t('sec.2fa')} sub={t('sec.2faSub')} right={<Toggle on={me.twoFA} onChange={(v) => v ? setSetup2fa(true) : step.ask(() => { upd({ twoFA: false, totpSecret: undefined }, '2FA_DISABLED'); toast('ok', t('sec.2faOff')) })} />} />
            <Item i={<KeyRound />} title={t('sec.password')} sub={t('sec.passwordSub')} right={<button onClick={() => setPw(true)} className="btn-ghost btn-sm">{t('common.change')}</button>} />
            <Item i={<Lock />} title={t('sec.pinTitle')} sub={t('sec.pinSub')} right={<button onClick={() => setPin(true)} className="btn-ghost btn-sm">{t('common.change')}</button>} />
            <Item i={<Shield />} title={t('sec.antiPhishing')} sub={me.antiPhishing ? <span>{t('sec.antiPhishingSet')}: <b className="text-mint-400 font-mono">{me.antiPhishing}</b></span> : t('sec.antiPhishingSub')} right={<button onClick={() => { const c = prompt(t('sec.antiPhishingPrompt'), me.antiPhishing ?? ''); if (c !== null) upd({ antiPhishing: c.slice(0, 20) || undefined }, 'ANTIPHISHING_SET') }} className="btn-ghost btn-sm">{t('common.set')}</button>} />
            <Item i={<Fingerprint />} title={t('sec.biometrics')} sub={t('sec.biometricsSub')} right={<BioButton />} />
            <Item i={<Lock />} title={t('sec.autolock')} sub={t('sec.autolockSub', { m: IDLE_LOCK_MS / 60000 })} right={<span className="chip bg-mint-500/12 text-mint-400">ON</span>} />
          </div>
          <div className="card card-pad">
            <div className="flex items-center justify-between mb-3"><div className="font-bold flex items-center gap-2"><BookUser size={18} className="text-brand-300" />{t('sec.whitelist')}</div><button onClick={() => setWl(true)} className="btn-ghost btn-sm"><Plus size={14} />{t('common.add')}</button></div>
            <div className="text-xs text-ink-400 mb-3">{t('sec.whitelistSub')}</div>
            {me.whitelist.map((w) => (
              <div key={w.id} className="flex items-center gap-3 py-2.5 border-t border-white/5">
                <div className="flex-1 min-w-0"><div className="text-sm font-semibold">{w.label} <span className="chip bg-ink-700 text-ink-200 ml-1">{w.asset} · {w.network}</span></div><div className="font-mono text-[11px] text-ink-400 truncate">{w.address}</div></div>
                {Date.now() - w.addedAt < 86400000 ? <span className="chip bg-amber-500/12 text-amber-300">{t('sec.cooldown')}</span> : <span className="chip bg-mint-500/12 text-mint-400">{t('sec.active')}</span>}
                <button onClick={() => step.ask(() => upd((u) => ({ whitelist: u.whitelist.filter((x) => x.id !== w.id) }), 'WHITELIST_REMOVED'))} className="text-rose-300 cursor-pointer"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
          <div className="card card-pad">
            <div className="font-bold flex items-center gap-2 mb-3"><MonitorSmartphone size={18} className="text-brand-300" />{t('sec.devices')}</div>
            {me.devices.map((d, i) => (
              <div key={d.id} className="flex items-center gap-3 py-2.5 border-t border-white/5">
                <MonitorSmartphone size={18} className="text-ink-300" />
                <div className="flex-1"><div className="text-sm font-semibold">{d.label} {i === 0 && <span className="chip bg-brand-500/15 text-brand-300 ml-1">{t('sec.thisDevice')}</span>}</div><div className="text-[11px] text-ink-400">IP {d.ip} · {t('sec.lastSeen')} {fmtRel(d.lastSeen)} · ID {d.id}</div></div>
                <Toggle on={d.trusted} onChange={(v) => upd((u) => ({ devices: u.devices.map((x) => x.id === d.id ? { ...x, trusted: v } : x) }), 'DEVICE_TRUST')} />
                {i > 0 && <button onClick={() => upd((u) => ({ devices: u.devices.filter((x) => x.id !== d.id) }), 'DEVICE_REVOKED')} className="text-rose-300 text-xs cursor-pointer">{t('sec.revoke')}</button>}
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-6">
          <div className="card card-pad">
            <div className="font-bold flex items-center gap-2 mb-3"><Activity size={18} className="text-brand-300" />{t('sec.events')}</div>
            <div className="space-y-2 max-h-[520px] overflow-y-auto">
              {me.security.slice(0, 40).map((e) => (
                <div key={e.id} className="rounded-xl bg-ink-900 px-3 py-2.5">
                  <div className="flex justify-between text-xs"><span className={`font-semibold ${/FAIL|NEW_DEVICE|IMPERSON/.test(e.type) ? 'text-amber-300' : ''}`}>{e.type}</span><span className="text-ink-400">{fmtRel(e.ts)}</span></div>
                  <div className="text-[11px] text-ink-400 mt-0.5">{e.detail} · {e.ip}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="card card-pad text-xs text-ink-300 space-y-2">
            <div className="font-bold text-sm text-white flex items-center gap-2"><ShieldCheck size={16} className="text-mint-400" />{t('sec.stack')}</div>
            {['sec.stack.1', 'sec.stack.2', 'sec.stack.3', 'sec.stack.4', 'sec.stack.5', 'sec.stack.6', 'sec.stack.7'].map((k) => <div key={k}>• {t(k)}</div>)}
          </div>
        </div>
      </div>
      <TwoFASetup open={setup2fa} onClose={() => setSetup2fa(false)} />
      <ChangeSecret open={pw} onClose={() => setPw(false)} kind="password" />
      <ChangeSecret open={pin} onClose={() => setPin(false)} kind="pin" />
      <AddWhitelist open={wl} onClose={() => setWl(false)} />
      {step.el}
    </div>
  )
}

function Item({ i, title, sub, right }: { i: React.ReactNode; title: string; sub: React.ReactNode; right: React.ReactNode }) {
  return <div className="flex items-center gap-4 py-4 first:pt-0 last:pb-0"><div className="grid place-items-center size-10 rounded-2xl bg-brand-500/12 text-brand-300 shrink-0">{i}</div><div className="flex-1 min-w-0"><div className="font-semibold text-sm">{title}</div><div className="text-xs text-ink-400">{sub}</div></div>{right}</div>
}

function BioButton() {
  const { t } = useT()
  const [ok, setOk] = useState(false)
  const supported = typeof window !== 'undefined' && 'PublicKeyCredential' in window
  return <button disabled={!supported} onClick={async () => {
    try {
      await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Veltra' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'veltra-user', displayName: 'Veltra' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: { userVerification: 'preferred' }, timeout: 60000 } })
      setOk(true); toast('ok', t('sec.passkeyOk'))
    } catch { toast('info', t('sec.passkeySim')); setOk(true) }
  }} className="btn-ghost btn-sm">{ok ? '✓ Passkey' : t('common.enable')}</button>
}

function TwoFASetup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT()
  const { me } = useMe()
  const [secret] = useState(randomBase32(32))
  const [code, setCode] = useState('')
  const [hint, setHint] = useState('')
  useEffect(() => { if (!open) return; const f = async () => setHint(await totp(secret)); f(); const i = setInterval(f, 5000); return () => clearInterval(i) }, [open, secret])
  const uri = `otpauth://totp/Veltra:${encodeURIComponent(me.email)}?secret=${secret}&issuer=Veltra&algorithm=SHA1&digits=6&period=30`
  const confirm = async () => {
    if (!(await verifyTotp(secret, code))) { toast('err', t('sec.wrong2fa')); return }
    mutate((d) => { patchUser(d, me.id, (u) => ({ twoFA: true, totpSecret: secret, security: [{ id: uid('sec'), ts: Date.now(), type: '2FA_ENABLED', detail: 'TOTP authenticator', ip: '—' }, ...u.security] })); audit(d, me.email, '2FA_ENABLED', me.id) })
    toast('ok', t('sec.2faOn'))
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title={t('sec.2fa')}>
      <p className="text-sm text-ink-300 mb-4">{t('sec.2faScan')}</p>
      <div className="grid place-items-center"><div className="bg-white p-4 rounded-2xl"><QRCodeSVG value={uri} size={180} /></div></div>
      <div className="mt-3 rounded-xl bg-ink-900 p-3 font-mono text-xs break-all flex justify-between gap-2">{secret}<Copy text={secret} /></div>
      <div className="mt-4"><Field label={t('sec.totp')}><input className="input text-center text-xl tracking-[0.5em]" maxLength={6} inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></Field></div>
      <div className="text-[11px] text-ink-400 mt-2 flex items-center gap-1"><AlertTriangle size={12} />{t('sec.demoCode')}: <b className="font-mono text-mint-400">{hint}</b></div>
      <button disabled={code.length !== 6} onClick={confirm} className="btn-primary w-full mt-5">{t('common.enable')}</button>
    </Modal>
  )
}

function ChangeSecret({ open, onClose, kind }: { open: boolean; onClose: () => void; kind: 'password' | 'pin' }) {
  const { t } = useT()
  const { me } = useMe()
  const [cur, setCur] = useState('')
  const [n1, setN1] = useState('')
  const [n2, setN2] = useState('')
  const ok = kind === 'pin' ? /^\d{4,6}$/.test(n1) && n1 === n2 : passwordStrength(n1) >= 3 && n1 === n2
  const save = () => {
    if (!verifyCredential(cur, kind === 'pin' ? me.pin : me.password)) { toast('err', t(kind === 'pin' ? 'sec.wrongPin' : 'auth.invalid')); return }
    mutate((d) => { patchUser(d, me.id, kind === 'pin' ? { pin: makeCredential(n1) } : { password: makeCredential(n1) }); audit(d, me.email, kind === 'pin' ? 'PIN_CHANGED' : 'PASSWORD_CHANGED', me.id) })
    toast('ok', t('sec.updated')); setCur(''); setN1(''); setN2(''); onClose()
  }
  const type = 'password'
  const im = kind === 'pin' ? 'numeric' : 'text'
  return (
    <Modal open={open} onClose={onClose} title={kind === 'pin' ? t('sec.pinTitle') : t('sec.password')}>
      <div className="space-y-4">
        <Field label={t('sec.current')}><input className="input" type={type} inputMode={im as any} value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
        <Field label={t('sec.new')}><input className="input" type={type} inputMode={im as any} value={n1} onChange={(e) => setN1(e.target.value)} /></Field>
        <Field label={t('sec.repeat')}><input className="input" type={type} inputMode={im as any} value={n2} onChange={(e) => setN2(e.target.value)} /></Field>
        <button disabled={!ok} onClick={save} className="btn-primary w-full">{t('common.save')}</button>
      </div>
    </Modal>
  )
}

function AddWhitelist({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT()
  const { me } = useMe()
  const step = useStepUp()
  const [f, setF] = useState({ asset: 'USDT' as Crypto, network: NETWORKS.USDT[0], address: '', label: '' })
  const ok = validAddress(f.asset, f.network, f.address) && f.label
  return (
    <Modal open={open} onClose={onClose} title={t('sec.whitelist')}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('common.asset')}><select className="input" value={f.asset} onChange={(e) => { const a = e.target.value as Crypto; setF({ ...f, asset: a, network: NETWORKS[a][0] }) }}>{CRYPTOS.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label={t('tx.network')}><select className="input" value={f.network} onChange={(e) => setF({ ...f, network: e.target.value })}>{NETWORKS[f.asset].map((n) => <option key={n}>{n}</option>)}</select></Field>
        </div>
        <Field label={t('tx.address')}><input className="input font-mono text-xs" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value.trim() })} /></Field>
        <Field label={t('cards.label')}><input className="input" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></Field>
        <div className="text-xs text-amber-300">{t('sec.cooldownInfo')}</div>
        <button disabled={!ok} onClick={() => step.ask(() => { mutate((d) => { patchUser(d, me.id, (u) => ({ whitelist: [...u.whitelist, { id: uid('wl'), ...f, addedAt: Date.now() }] })); audit(d, me.email, 'WHITELIST_ADDED', me.id, f.address) }); toast('ok', t('sec.updated')); onClose() })} className="btn-primary w-full">{t('common.add')}</button>
      </div>
      {step.el}
    </Modal>
  )
}

