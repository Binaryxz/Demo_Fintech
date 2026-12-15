import { useEffect, useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowRight, Check, Loader2, Zap, Wallet, Landmark, Copy as CopyIcon } from 'lucide-react'
import { useMe } from './AppLayout'
import { custBal } from '../../lib/store'
import { fmtMoney, useT } from '../../lib/i18n'
import { AssetIcon, PageHeader, Row, toast, Tabs, Field, Copy, useStepUp } from '../../components/ui'
import { CRYPTOS, FIATS, NETWORKS, type Crypto, type Fiat } from '../../lib/assets'
import { onRamp, offRamp, pixPayload, networkFee } from '../../lib/engine'
import { convert, useRates } from '../../lib/rates'
import { validAddress } from '../../lib/validators'
import { TxList } from '../../components/Tx'
import { sha256 } from '../../lib/crypto'
import type { Tx } from '../../lib/types'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default function Ramp() {
  const { t } = useT()
  const { me, db } = useMe()
  const [mode, setMode] = useState<'on' | 'off'>('on')
  const txs = useMemo(() => db.txs.filter((x) => x.userId === me.id && (x.type === 'onramp' || x.type === 'offramp')), [db.txs, me.id])
  return (
    <div className="fade-up">
      <PageHeader title={t('nav.ramp')} sub={t('ramp.sub')} right={<Tabs value={mode} onChange={setMode} items={[{ v: 'on', label: t('ramp.on') }, { v: 'off', label: t('ramp.off') }]} />} />
      <div className="grid xl:grid-cols-5 gap-6">
        <div className="xl:col-span-3">{mode === 'on' ? <OnRamp /> : <OffRamp />}</div>
        <div className="xl:col-span-2 space-y-6">
          <div className="card card-pad">
            <div className="font-bold mb-3">{t('ramp.how')}</div>
            {(mode === 'on' ? ['ramp.on.1', 'ramp.on.2', 'ramp.on.3', 'ramp.on.4'] : ['ramp.off.1', 'ramp.off.2', 'ramp.off.3', 'ramp.off.4']).map((k, i) => (
              <div key={k} className="flex gap-3 py-2"><div className="grid place-items-center size-7 rounded-full bg-brand-500/15 text-brand-300 text-xs font-bold shrink-0">{i + 1}</div><div className="text-sm text-ink-200">{t(k)}</div></div>
            ))}
            <div className="text-[11px] text-ink-400 mt-3">{t('ramp.fees', { on: db.fees.ramp.onPct, off: db.fees.ramp.offPct })}</div>
          </div>
          <div className="card card-pad"><div className="font-bold mb-2">{t('ramp.history')}</div><TxList txs={txs} limit={8} /></div>
        </div>
      </div>
    </div>
  )
}

function OnRamp() {
  const { t } = useT()
  const { me, db } = useMe()
  useRates()
  const [fiat, setFiat] = useState<Fiat>('BRL')
  const [crypto, setCrypto] = useState<Crypto>('USDT')
  const [network, setNetwork] = useState(NETWORKS.USDT[0])
  const [amount, setAmount] = useState('1000')
  const [dest, setDest] = useState<'wallet' | 'external'>('wallet')
  const [address, setAddress] = useState('')
  const [source, setSource] = useState<'PIX' | 'BALANCE'>('PIX')
  const [stage, setStage] = useState<'form' | 'pay' | 'processing' | 'done'>('form')
  const [timer, setTimer] = useState(600)
  const [res, setRes] = useState<Tx | null>(null)
  const step = useStepUp()
  const amt = +amount || 0
  const fee = Math.max((amt * db.fees.ramp.onPct) / 100, convert(db.fees.ramp.minUSD, 'USD', fiat))
  const nf = dest === 'external' ? networkFee(db, crypto, network) : 0
  const out = Math.max(0, (amt - fee) * convert(1, fiat, crypto) - nf)
  const ok = amt > 0 && out > 0 && (dest === 'wallet' || validAddress(crypto, network, address)) && (source === 'PIX' || amt <= custBal(db, me.id, fiat))
  useEffect(() => { if (stage !== 'pay') return; const i = setInterval(() => setTimer((x) => Math.max(0, x - 1)), 1000); return () => clearInterval(i) }, [stage])
  const exec = async () => {
    setStage('processing')
    await sleep(1800)
    try {
      const tx = onRamp(me.id, { fiat, amount: amt, crypto, network, address: dest === 'external' ? address : undefined, source })
      setRes(tx)
      setStage('done')
    } catch (e: any) { toast('err', t('err.' + e.message), e.reasons?.join(', ')); setStage('form') }
  }
  const start = () => { if (source === 'PIX') { setTimer(600); setStage('pay') } else step.ask(exec) }
  if (stage === 'pay') {
    const payload = pixPayload('veltra.ramp@veltra.one', 'VELTRA IP SA', 'SAO PAULO', amt, 'RAMP' + sha256(me.id + amt).slice(0, 10).toUpperCase())
    return (
      <div className="card card-pad text-center">
        <div className="text-sm text-ink-300">{t('ramp.payPix')}</div>
        <div className="text-3xl font-extrabold mt-1">{fmtMoney(amt, 'BRL')}</div>
        <div className="inline-block rounded-3xl bg-white p-5 mt-5"><QRCodeSVG value={payload} size={220} /></div>
        <div className="text-xs text-ink-400 mt-3">{t('ramp.expires')} {Math.floor(timer / 60)}:{String(timer % 60).padStart(2, '0')}</div>
        <div className="mt-3 rounded-xl bg-ink-900 p-3 font-mono text-[10px] break-all text-left max-w-md mx-auto">{payload}</div>
        <div className="mt-2"><Copy text={payload}><span className="inline-flex items-center gap-1"><CopyIcon size={12} />{t('pay.copyPaste')}</span></Copy></div>
        <div className="flex gap-3 mt-6 max-w-md mx-auto"><button onClick={() => setStage('form')} className="btn-ghost flex-1">{t('common.cancel')}</button><button onClick={exec} className="btn-mint flex-[2]"><Zap size={16} />{t('ramp.simPaid')}</button></div>
      </div>
    )
  }
  if (stage === 'processing') return <div className="card card-pad grid place-items-center py-20"><Loader2 className="animate-spin text-brand-300" size={40} /><div className="mt-4 font-semibold">{t('ramp.processing')}</div><div className="text-xs text-ink-400 mt-1">{t('ramp.processingSub')}</div></div>
  if (stage === 'done' && res) return (
    <div className="card card-pad text-center py-10">
      <div className={`mx-auto grid place-items-center size-16 rounded-full ${res.status === 'completed' ? 'bg-mint-500/15 text-mint-400' : 'bg-amber-500/15 text-amber-300'}`}><Check size={30} /></div>
      <div className="text-2xl font-extrabold mt-4">{t('pay.result.' + res.status)}</div>
      <div className="text-3xl font-extrabold mt-2 text-mint-400">{fmtMoney(res.toAmount ?? 0, crypto)}</div>
      {res.txHash && <div className="font-mono text-[11px] text-ink-400 mt-3">{res.txHash}</div>}
      <button onClick={() => { setStage('form'); setRes(null) }} className="btn-primary mt-6">{t('common.newOp')}</button>
    </div>
  )
  return (
    <div className="card card-pad space-y-5">
      <div className="flex items-center gap-3 text-sm font-semibold"><AssetIcon a={fiat} size={30} /><ArrowRight size={16} className="text-ink-400" /><AssetIcon a={crypto} size={30} /><span>{t('ramp.on')}: {fiat} → {crypto}</span></div>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label={t('ramp.payWith')}><select className="input" value={source} onChange={(e) => { const s = e.target.value as any; setSource(s); if (s === 'PIX') setFiat('BRL') }}><option value="PIX">PIX (BRL)</option><option value="BALANCE">{t('ramp.balance')}</option></select></Field>
        <Field label={t('common.currency')}><select className="input" value={fiat} disabled={source === 'PIX'} onChange={(e) => setFiat(e.target.value as Fiat)}>{FIATS.map((f) => <option key={f}>{f}</option>)}</select></Field>
        <Field label={t('common.amount')} hint={source === 'BALANCE' ? `${t('acct.balance')}: ${fmtMoney(custBal(db, me.id, fiat), fiat)}` : undefined}><input className="input text-lg font-bold" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} /></Field>
        <Field label={t('ramp.receive')}><select className="input" value={crypto} onChange={(e) => { const c = e.target.value as Crypto; setCrypto(c); setNetwork(NETWORKS[c][0]) }}>{CRYPTOS.map((c) => <option key={c} value={c}>{c === 'DEPIX' ? 'DePix' : c}</option>)}</select></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(['wallet', 'external'] as const).map((d) => <button key={d} onClick={() => setDest(d)} className={`rounded-2xl border p-4 text-left cursor-pointer ${dest === d ? 'border-brand-500 bg-brand-500/10' : 'border-white/10'}`}>{d === 'wallet' ? <Wallet className="text-brand-300" /> : <Landmark className="text-brand-300" />}<div className="text-sm font-semibold mt-2">{t('ramp.dest.' + d)}</div></button>)}
      </div>
      {dest === 'external' && (
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label={t('tx.network')}><select className="input" value={network} onChange={(e) => setNetwork(e.target.value)}>{NETWORKS[crypto].map((n) => <option key={n}>{n}</option>)}</select></Field>
          <div className="sm:col-span-2"><Field label={t('tx.address')} hint={address && !validAddress(crypto, network, address) ? <span className="text-rose-300">{t('cr.badAddr', { n: network })}</span> : undefined}><input className="input font-mono text-xs" value={address} onChange={(e) => setAddress(e.target.value.trim())} /></Field></div>
        </div>
      )}
      <div className="rounded-2xl bg-ink-900 border border-white/5 p-4">
        <Row k={t('ramp.youPay')} v={fmtMoney(amt, fiat)} />
        <Row k={t('ramp.fee', { p: db.fees.ramp.onPct })} v={fmtMoney(fee, fiat)} />
        {nf > 0 && <Row k={t('cr.netFee')} v={fmtMoney(nf, crypto)} />}
        <Row k={t('fx.rate')} v={`1 ${crypto} = ${fmtMoney(convert(1, crypto, fiat), fiat)}`} />
        <Row k={t('fx.youGet')} v={<span className="text-mint-400">{fmtMoney(out, crypto)}</span>} strong />
      </div>
      <button disabled={!ok} onClick={start} className="btn-primary w-full h-12">{t('ramp.continue')}</button>
      {step.el}
    </div>
  )
}

function OffRamp() {
  const { t } = useT()
  const { me, db } = useMe()
  useRates()
  const [crypto, setCrypto] = useState<Crypto>('USDT')
  const [network, setNetwork] = useState(NETWORKS.USDT[0])
  const [fiat, setFiat] = useState<Fiat>('BRL')
  const [amount, setAmount] = useState('200')
  const [source, setSource] = useState<'BALANCE' | 'EXTERNAL'>('BALANCE')
  const [payout, setPayout] = useState<'PIX' | 'BALANCE' | 'SEPA' | 'ACH' | 'FPS' | 'SPEI'>('PIX')
  const [pixKey, setPixKey] = useState(me.pixKeys[0]?.value ?? '')
  const [stage, setStage] = useState<'form' | 'deposit' | 'processing' | 'done'>('form')
  const [res, setRes] = useState<Tx | null>(null)
  const [confs, setConfs] = useState(0)
  const step = useStepUp()
  const amt = +amount || 0
  const gross = amt * convert(1, crypto, fiat)
  const fee = Math.max((gross * db.fees.ramp.offPct) / 100, convert(db.fees.ramp.minUSD, 'USD', fiat))
  const out = Math.max(0, gross - fee)
  const bal = custBal(db, me.id, crypto)
  const ok = amt > 0 && out > 0 && (source === 'EXTERNAL' || amt <= bal) && (payout !== 'PIX' || pixKey.length > 3)
  const depAddr = useMemo(() => { const h = sha256('off' + me.id + crypto + network); return network.startsWith('Tron') ? 'T' + h.slice(0, 33) : network === 'Liquid Network' ? 'lq1qq' + h.slice(0, 50) : network === 'Stellar' ? 'G' + (h + h).slice(0, 55).toUpperCase().replace(/[^A-Z2-7]/g, 'Q') : network === 'Bitcoin' ? 'bc1q' + h.slice(0, 38) : '0x' + h.slice(0, 40) }, [me.id, crypto, network])
  const exec = async () => {
    setStage('processing')
    if (source === 'EXTERNAL') for (let i = 1; i <= 3; i++) { setConfs(i); await sleep(700) }
    await sleep(900)
    try {
      const tx = offRamp(me.id, { crypto, amount: amt, fiat, source, payout, payoutTo: payout === 'PIX' ? pixKey : undefined, network })
      setRes(tx); setStage('done')
    } catch (e: any) { toast('err', t('err.' + e.message), e.reasons?.join(', ')); setStage('form') }
  }
  if (stage === 'deposit') return (
    <div className="card card-pad text-center">
      <div className="text-sm text-ink-300">{t('ramp.sendTo', { a: crypto, n: network })}</div>
      <div className="text-3xl font-extrabold mt-1">{fmtMoney(amt, crypto)}</div>
      <div className="inline-block rounded-3xl bg-white p-5 mt-5"><QRCodeSVG value={depAddr} size={200} /></div>
      <div className="mt-3 rounded-xl bg-ink-900 p-3 font-mono text-[11px] break-all max-w-md mx-auto">{depAddr}</div>
      <div className="mt-2"><Copy text={depAddr} /></div>
      <div className="flex gap-3 mt-6 max-w-md mx-auto"><button onClick={() => setStage('form')} className="btn-ghost flex-1">{t('common.cancel')}</button><button onClick={exec} className="btn-mint flex-[2]"><Zap size={16} />{t('ramp.simSent')}</button></div>
    </div>
  )
  if (stage === 'processing') return <div className="card card-pad grid place-items-center py-20"><Loader2 className="animate-spin text-brand-300" size={40} /><div className="mt-4 font-semibold">{source === 'EXTERNAL' ? t('ramp.confs', { n: confs }) : t('ramp.processing')}</div><div className="text-xs text-ink-400 mt-1">{t('ramp.payoutSub', { p: payout })}</div></div>
  if (stage === 'done' && res) return (
    <div className="card card-pad text-center py-10">
      <div className={`mx-auto grid place-items-center size-16 rounded-full ${res.status === 'completed' ? 'bg-mint-500/15 text-mint-400' : 'bg-amber-500/15 text-amber-300'}`}><Check size={30} /></div>
      <div className="text-2xl font-extrabold mt-4">{t('pay.result.' + res.status)}</div>
      <div className="text-3xl font-extrabold mt-2 text-mint-400">{fmtMoney(res.toAmount ?? 0, fiat)}</div>
      <div className="text-sm text-ink-300 mt-1">{payout === 'PIX' ? `PIX → ${pixKey}` : t('ramp.creditedBalance')}</div>
      <button onClick={() => { setStage('form'); setRes(null) }} className="btn-primary mt-6">{t('common.newOp')}</button>
    </div>
  )
  return (
    <div className="card card-pad space-y-5">
      <div className="flex items-center gap-3 text-sm font-semibold"><AssetIcon a={crypto} size={30} /><ArrowRight size={16} className="text-ink-400" /><AssetIcon a={fiat} size={30} /><span>{t('ramp.off')}: {crypto} → {fiat}</span></div>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label={t('ramp.source')}><select className="input" value={source} onChange={(e) => setSource(e.target.value as any)}><option value="BALANCE">{t('ramp.balance')}</option><option value="EXTERNAL">{t('ramp.extWallet')}</option></select></Field>
        <Field label={t('common.asset')}><select className="input" value={crypto} onChange={(e) => { const c = e.target.value as Crypto; setCrypto(c); setNetwork(NETWORKS[c][0]) }}>{CRYPTOS.map((c) => <option key={c} value={c}>{c === 'DEPIX' ? 'DePix' : c}</option>)}</select></Field>
        {source === 'EXTERNAL' && <Field label={t('tx.network')}><select className="input" value={network} onChange={(e) => setNetwork(e.target.value)}>{NETWORKS[crypto].map((n) => <option key={n}>{n}</option>)}</select></Field>}
        <Field label={t('common.amount')} hint={source === 'BALANCE' ? `${t('acct.balance')}: ${fmtMoney(bal, crypto)}` : undefined}><input className="input text-lg font-bold" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} /></Field>
        <Field label={t('ramp.payout')}><select className="input" value={payout} onChange={(e) => { const p = e.target.value as any; setPayout(p); setFiat(p === 'PIX' ? 'BRL' : p === 'SEPA' ? 'EUR' : p === 'ACH' ? 'USD' : p === 'FPS' ? 'GBP' : p === 'SPEI' ? 'MXN' : fiat) }}><option value="PIX">PIX (BRL)</option><option value="SEPA">SEPA (EUR)</option><option value="ACH">ACH (USD)</option><option value="FPS">Faster Payments (GBP)</option><option value="SPEI">SPEI (MXN)</option><option value="BALANCE">{t('ramp.toBalance')}</option></select></Field>
        {payout === 'BALANCE' && <Field label={t('common.currency')}><select className="input" value={fiat} onChange={(e) => setFiat(e.target.value as Fiat)}>{FIATS.map((f) => <option key={f}>{f}</option>)}</select></Field>}
        {payout === 'PIX' && <Field label={t('pay.pixKey')}><input className="input" value={pixKey} onChange={(e) => setPixKey(e.target.value)} /></Field>}
      </div>
      <div className="rounded-2xl bg-ink-900 border border-white/5 p-4">
        <Row k={t('ramp.youSend')} v={fmtMoney(amt, crypto)} />
        <Row k={t('fx.rate')} v={`1 ${crypto} = ${fmtMoney(convert(1, crypto, fiat), fiat)}`} />
        <Row k={t('ramp.fee', { p: db.fees.ramp.offPct })} v={fmtMoney(fee, fiat)} />
        <Row k={t('fx.youGet')} v={<span className="text-mint-400">{fmtMoney(out, fiat)}</span>} strong />
        <Row k={t('pay.eta')} v={['PIX', 'BALANCE', 'FPS', 'SPEI'].includes(payout) ? t('eta.instant') : t('eta.1day')} />
      </div>
      <button disabled={!ok} onClick={() => source === 'EXTERNAL' ? setStage('deposit') : step.ask(exec)} className="btn-primary w-full h-12">{t('ramp.continue')}</button>
      {step.el}
    </div>
  )
}
