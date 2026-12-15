import type React from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams, useNavigate } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { Zap, CreditCard, Check, X, Loader2, Lock, ShieldCheck, Store } from 'lucide-react'
import { useDB } from '../lib/store'
import { fmtMoney, useT } from '../lib/i18n'
import { Logo, toast } from '../components/ui'
import LangSwitch from '../components/LangSwitch'
import { chooseChargeMethod, createCharge, payChargeWithCard, settleCharge } from '../lib/engine'

type Method = 'PIX' | 'DEBIT' | 'CREDIT'

const fmtPan = (v: string) => v.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ')
const fmtExp = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 4); return d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d }

/** Public hosted checkout for a POS payment link: the shopper pays in BRL, the merchant is settled in stablecoins. */
export default function PayPage() {
  const { t } = useT()
  const db = useDB()
  const nav = useNavigate()
  const { id } = useParams()
  const [qs] = useSearchParams()
  const charge = db.charges.find((c) => c.id === id)
  const m = charge ? db.merchants.find((x) => x.id === charge.merchantId) : undefined

  // link opened in another browser: rebuild the charge from the link parameters
  useEffect(() => {
    if (charge) return
    const amount = +(qs.get('a') ?? 0)
    const name = qs.get('m') ?? ''
    const mer = db.merchants.find((x) => x.name === name) ?? db.merchants[0]
    if (!mer || !(amount >= 1)) return
    try {
      const c = createCharge(mer.id, mer.terminals[0]?.id ?? 'web', amount, 'LINK', { description: qs.get('d') ?? undefined })
      nav(`/pay/${c.id}`, { replace: true })
    } catch { /* invalid link */ }
  }, [charge, db.merchants, qs, nav])

  const own = db.cards.find((c) => c.id === qs.get('c') && c.status !== 'cancelled')
  const [method, setMethod] = useState<Method>(own ? 'DEBIT' : 'PIX')
  const [inst, setInst] = useState(1)
  const [card, setCard] = useState({ pan: '', name: '', exp: '', cvv: '' })
  const [stage, setStage] = useState<'form' | 'pix' | 'processing' | 'threeDS' | 'done' | 'fail'>('form')
  const [err, setErr] = useState('')
  const [otp, setOtp] = useState('')
  const code = useMemo(() => String(Math.floor(100000 + Math.random() * 900000)), [stage === 'threeDS'])

  if (!charge || !m) return (
    <Shell><div className="text-center py-24 text-white/60"><Loader2 className="mx-auto animate-spin" /><div className="mt-4">{t('pp.loading')}</div></div></Shell>
  )
  const paid = charge.status === 'paid'
  const closed = charge.status !== 'awaiting' && !paid
  const cardOk = card.pan.replace(/\D/g, '').length >= 13 && card.name.length > 2 && /^\d{2}\/\d{2}$/.test(card.exp) && card.cvv.length >= 3

  const start = () => {
    setErr('')
    try {
      chooseChargeMethod(charge.id, method, inst)
      if (method === 'PIX') { setStage('pix'); return }
      setStage('threeDS')
    } catch (e: any) { setErr(t('err.' + e.message)); setStage('fail') }
  }
  const finishCard = () => {
    setStage('processing')
    setTimeout(() => {
      try { payChargeWithCard(charge.id, { pan: card.pan, online: true }); setStage('done') } catch (e: any) { setErr(e.reasons?.join(', ') || t('err.' + e.message)); setStage('fail') }
    }, 1400)
  }
  const simulatePix = () => {
    setStage('processing')
    setTimeout(() => { try { settleCharge(charge.id); setStage('done') } catch (e: any) { setErr(t('err.' + e.message)); setStage('fail') } }, 1400)
  }

  return (
    <Shell>
      <div className="grid md:grid-cols-[1fr_1.1fr] gap-6 md:gap-10 items-start">
        {/* order summary */}
        <section className="rounded-3xl bg-white/[0.04] border border-white/10 p-6">
          <div className="flex items-center gap-3">
            <span className="grid place-items-center size-11 rounded-2xl bg-[#305bf3]/20 text-[#6fbafc]"><Store size={20} /></span>
            <div className="min-w-0"><div className="font-semibold truncate">{m.name}</div><div className="text-xs text-white/50">{t('pp.secure')}</div></div>
          </div>
          {charge.description && <div className="mt-6 text-sm text-white/70">{charge.description}</div>}
          <div className="mt-6 text-xs text-white/50">{t('pp.total')}</div>
          <div className="text-4xl font-bold tracking-tight mt-1">{fmtMoney(charge.amountBRL, 'BRL')}</div>
          {method === 'CREDIT' && inst > 1 && !paid && <div className="text-sm text-white/60 mt-1">{inst}x {fmtMoney(charge.amountBRL / inst, 'BRL')}</div>}
          <div className="mt-6 pt-5 border-t border-white/10 text-xs text-white/50 space-y-2">
            <div className="flex justify-between"><span>{t('pp.ref')}</span><span className="font-mono">{charge.id}</span></div>
            <div className="flex items-center gap-1.5"><Lock size={12} />{t('pp.note')}</div>
          </div>
        </section>

        {/* payment */}
        <section className="rounded-3xl bg-white/[0.04] border border-white/10 p-6">
          {paid || stage === 'done' ? (
            <div className="text-center py-10">
              <div className="mx-auto grid place-items-center size-16 rounded-full bg-emerald-400 text-black"><Check size={32} /></div>
              <div className="text-2xl font-bold mt-5">{t('pp.paid')}</div>
              <div className="text-white/60 mt-1">{fmtMoney(charge.amountBRL, 'BRL')} · {t('pos.m.' + charge.method)}{charge.method === 'CREDIT' && (charge.installments ?? 1) > 1 ? ` ${charge.installments}x` : ''}{charge.cardLast4 ? ` ••${charge.cardLast4}` : ''}</div>
              <div className="text-xs text-white/40 mt-6">{t('pp.receipt')}</div>
            </div>
          ) : closed ? (
            <div className="text-center py-10"><X className="mx-auto text-rose-400" size={40} /><div className="font-semibold mt-3">{t('pp.closed')}</div></div>
          ) : stage === 'pix' ? (
            <div className="text-center">
              <div className="font-semibold">{t('pp.scanPix')}</div>
              <div className="bg-white p-4 rounded-2xl inline-block mt-5"><QRCodeSVG value={charge.payload} size={200} /></div>
              <button onClick={() => { navigator.clipboard?.writeText(charge.payload); toast('ok', t('common.copied')) }} className="mt-4 w-full h-12 rounded-full bg-white/10 hover:bg-white/15 font-semibold cursor-pointer">{t('pay.copyPaste')}</button>
              <button onClick={simulatePix} className="mt-3 w-full h-12 rounded-full bg-white text-black font-semibold cursor-pointer">{t('pp.simPix')}</button>
              <button onClick={() => setStage('form')} className="mt-3 text-sm text-white/60 cursor-pointer">{t('common.back')}</button>
            </div>
          ) : stage === 'threeDS' ? (
            <div>
              <div className="flex items-center gap-2 font-semibold"><ShieldCheck size={18} className="text-[#6fbafc]" />3-D Secure</div>
              <p className="text-sm text-white/60 mt-2">{t('pp.3ds', { c: code })}</p>
              <input autoFocus inputMode="numeric" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} className="mt-5 w-full h-14 rounded-2xl bg-white/[0.06] border border-white/10 text-center text-2xl tracking-[0.4em] font-bold outline-none focus:border-white/40" />
              <button disabled={otp !== code} onClick={finishCard} className="mt-4 w-full h-14 rounded-full bg-white text-black font-semibold disabled:bg-white/15 disabled:text-white/40 cursor-pointer">{t('common.confirm')}</button>
              <button onClick={() => setStage('form')} className="mt-3 w-full text-sm text-white/60 cursor-pointer">{t('common.back')}</button>
            </div>
          ) : stage === 'processing' ? (
            <div className="text-center py-16"><Loader2 className="mx-auto animate-spin text-[#6fbafc]" size={40} /><div className="mt-4 font-semibold">{t('pos.confirming')}</div></div>
          ) : stage === 'fail' ? (
            <div className="text-center py-10">
              <div className="mx-auto grid place-items-center size-16 rounded-full bg-rose-500"><X size={30} /></div>
              <div className="font-semibold mt-4">{t('cards.declined')}</div>
              {err && <div className="text-sm text-white/50 mt-1">{err}</div>}
              <button onClick={() => setStage('form')} className="mt-6 h-12 px-6 rounded-full bg-white/10 font-semibold cursor-pointer">{t('pp.tryAgain')}</button>
            </div>
          ) : (
            <div>
              <div className="font-semibold mb-4">{t('pos.howPay')}</div>
              <div className="grid grid-cols-3 gap-2">
                {(['PIX', 'DEBIT', 'CREDIT'] as const).map((x) => (
                  <button key={x} onClick={() => { setMethod(x); if (x !== 'CREDIT') setInst(1) }} className={`rounded-2xl border px-3 py-3 text-left cursor-pointer transition ${method === x ? 'border-white bg-white/10' : 'border-white/10 hover:border-white/30'}`}>
                    {x === 'PIX' ? <Zap size={18} /> : <CreditCard size={18} />}
                    <div className="text-sm font-semibold mt-2">{t('pos.m.' + x)}</div>
                  </button>
                ))}
              </div>
              {method === 'PIX' ? (
                <p className="text-sm text-white/60 mt-5">{t('pp.pixInfo')}</p>
              ) : (
                <div className="mt-5 space-y-3">
                  <In label={t('pp.cardNumber')} value={card.pan} onChange={(v) => setCard({ ...card, pan: fmtPan(v) })} inputMode="numeric" placeholder="0000 0000 0000 0000" />
                  <In label={t('pp.cardName')} value={card.name} onChange={(v) => setCard({ ...card, name: v.toUpperCase() })} placeholder="NAME SURNAME" />
                  <div className="grid grid-cols-2 gap-3">
                    <In label={t('pp.exp')} value={card.exp} onChange={(v) => setCard({ ...card, exp: fmtExp(v) })} inputMode="numeric" placeholder="MM/YY" />
                    <In label="CVV" value={card.cvv} onChange={(v) => setCard({ ...card, cvv: v.replace(/\D/g, '').slice(0, 4) })} inputMode="numeric" placeholder="123" />
                  </div>
                  {method === 'CREDIT' && (
                    <label className="block rounded-2xl bg-white/[0.06] px-4 pt-2.5 pb-2">
                      <span className="block text-[12px] text-white/50">{t('pp.installments')}</span>
                      <select value={inst} onChange={(e) => setInst(+e.target.value)} className="w-full bg-transparent outline-none text-[16px] py-1">
                        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n} className="bg-[#15171d]">{n}x {fmtMoney(charge.amountBRL / n, 'BRL')}{n === 1 ? ` (${t('pp.full')})` : ''}</option>)}
                      </select>
                    </label>
                  )}
                  <div className="flex gap-4 flex-wrap">
                    {own && <button type="button" onClick={() => setCard({ pan: fmtPan(own.pan), name: own.holder, exp: own.exp, cvv: own.cvv })} className="text-xs text-[#6fbafc] cursor-pointer">{t('pp.useCard', { l: own.pan.slice(-4) })}</button>}
                    <button type="button" onClick={() => setCard({ pan: '4111 1111 1111 1111', name: 'TEST SHOPPER', exp: '12/29', cvv: '123' })} className="text-xs text-[#6fbafc] cursor-pointer">{t('pp.testCard')}</button>
                  </div>
                </div>
              )}
              <button disabled={method !== 'PIX' && !cardOk} onClick={start} className="mt-6 w-full h-14 rounded-full bg-white text-black text-[17px] font-semibold disabled:bg-white/15 disabled:text-white/40 cursor-pointer">
                {t('pp.pay', { v: fmtMoney(charge.amountBRL, 'BRL') })}
              </button>
            </div>
          )}
        </section>
      </div>
    </Shell>
  )
}

function In({ label, value, onChange, ...rest }: { label: string; value: string; onChange: (v: string) => void; inputMode?: 'numeric'; placeholder?: string }) {
  return (
    <label className="block rounded-2xl bg-white/[0.06] px-4 pt-2.5 pb-2 border border-transparent focus-within:border-white/40">
      <span className="block text-[12px] text-white/50">{label}</span>
      <input {...rest} value={value} onChange={(e) => onChange(e.target.value)} className="w-full bg-transparent outline-none text-[16px] py-1 placeholder:text-white/25" />
    </label>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#0b0c10] text-white">
      <header className="max-w-4xl mx-auto px-5 h-16 flex items-center justify-between"><Logo size={26} /><LangSwitch /></header>
      <main className="max-w-4xl mx-auto px-5 pt-4 pb-16 fade-up">{children}</main>
    </div>
  )
}
