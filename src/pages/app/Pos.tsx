import { useEffect, useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Delete, Zap, Check, X, Plus, Store, Wifi, Printer, RotateCcw, Smartphone, Loader2, Nfc, CreditCard, Link as LinkIcon, Copy, ExternalLink, Bitcoin } from 'lucide-react'
import { useMe } from './AppLayout'
import { fmtMoney, fmtDate, useT } from '../../lib/i18n'
import { PageHeader, Field, Modal, toast, Status, Stat, Bars, Tabs, LogoMark } from '../../components/ui'
import { createCharge, settleCharge, refundCharge, payChargeWithCard } from '../../lib/engine'

/** simulated shopper card tapped on the terminal (external issuer, passes Luhn) */
const TEST_PAN = '4111111111111111'
import { audit, mutate, uid } from '../../lib/store'
import { maskCNPJ, genCNPJ } from '../../lib/validators'
import { randomHex } from '../../lib/crypto'
import type { Merchant, PosCharge } from '../../lib/types'
import { convert } from '../../lib/rates'
import { NETWORKS } from '../../lib/assets'

const SETTLE = ['USDT', 'USDC', 'DEPIX', 'BTC'] as const
/** POS defaults: BTC settles over Lightning (instant, sub-cent fees) */
export const settleNet = (a: Merchant['settlementAsset']) => (a === 'BTC' ? 'Lightning' : NETWORKS[a][0])
const aLabel = (a: string) => (a === 'DEPIX' ? 'DePix' : a === 'BTC' ? 'Bitcoin' : a)

const METHODS: { id: 'PIX' | 'DEBIT' | 'CREDIT'; color: string }[] = [
  { id: 'PIX', color: '#32bcad' },
  { id: 'DEBIT', color: '#6fbafc' },
  { id: 'CREDIT', color: '#305bf3' },
]
export const payLink = (c: PosCharge, merchantName: string) => `${location.origin}${location.pathname}#/pay/${c.id}?a=${c.amountBRL}&m=${encodeURIComponent(merchantName)}${c.description ? `&d=${encodeURIComponent(c.description)}` : ''}`

export default function Pos() {
  const { t } = useT()
  const { me, db } = useMe()
  const merchants = db.merchants.filter((m) => m.ownerId === me.id)
  const [mid, setMid] = useState(merchants[0]?.id)
  const m = merchants.find((x) => x.id === mid) ?? merchants[0]
  const [tab, setTab] = useState<'terminal' | 'sales' | 'devices' | 'settings'>('terminal')
  const [onb, setOnb] = useState(false)
  if (!m) return (
    <div className="fade-up">
      <PageHeader title={t('nav.pos')} sub={t('pos.sub')} />
      <div className="card card-pad text-center py-16 max-w-xl mx-auto">
        <Store size={44} className="mx-auto text-brand-300" />
        <div className="text-xl font-extrabold mt-4">{t('pos.become')}</div>
        <p className="text-sm text-ink-300 mt-2">{t('pos.becomeSub')}</p>
        <button onClick={() => setOnb(true)} className="btn-primary mt-6"><Plus size={16} />{t('pos.createMerchant')}</button>
      </div>
      <MerchantOnboarding open={onb} onClose={() => setOnb(false)} onDone={(id) => setMid(id)} />
    </div>
  )
  const charges = db.charges.filter((c) => c.merchantId === m.id)
  return (
    <div className="fade-up">
      <PageHeader title={<span className="flex items-center gap-3">{m.name}<Status s={m.status} /></span>} sub={t('pos.sub')} right={<div className="flex gap-2 flex-wrap">{merchants.length > 1 && <select className="input !h-10 !w-auto" value={m.id} onChange={(e) => setMid(e.target.value)}>{merchants.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}<Tabs value={tab} onChange={setTab} items={[{ v: 'terminal', label: t('pos.terminal') }, { v: 'sales', label: t('pos.sales') }, { v: 'devices', label: t('pos.devices') }, { v: 'settings', label: t('nav.settings') }]} /></div>} />
      {tab === 'terminal' && <TerminalSim m={m} charges={charges} />}
      {tab === 'sales' && <Sales charges={charges} m={m} />}
      {tab === 'devices' && <Devices m={m} />}
      {tab === 'settings' && <MerchantSettings m={m} />}
    </div>
  )
}

function TerminalSim({ m, charges }: { m: Merchant; charges: PosCharge[] }) {
  const { t } = useT()
  const { db } = useMe()
  const [terminal, setTerminal] = useState(m.terminals.find((x) => x.status === 'online')?.id ?? m.terminals[0]?.id)
  const [digits, setDigits] = useState('')
  const [screen, setScreen] = useState<'amount' | 'method' | 'installments' | 'qr' | 'card' | 'processing' | 'ok' | 'fail'>('amount')
  const [charge, setCharge] = useState<PosCharge | null>(null)
  const [left, setLeft] = useState(900)
  const [err, setErr] = useState('')
  const { me } = useMe()
  const setSettle = (a: Merchant['settlementAsset']) => { mutate((d) => { d.merchants = d.merchants.map((x) => (x.id === m.id ? { ...x, settlementAsset: a, settlementNetwork: settleNet(a) } : x)); audit(d, me.email, 'MERCHANT_UPDATE', m.id, `settlement ${a}`) }); toast('ok', t('pos.settleSet', { a: aLabel(a) })) }
  const amount = (+digits || 0) / 100
  const live = charge ? db.charges.find((c) => c.id === charge.id) ?? charge : null
  useEffect(() => { if (screen !== 'qr') return; const i = setInterval(() => setLeft((x) => { if (x <= 1) { setScreen('fail'); return 0 } return x - 1 }), 1000); return () => clearInterval(i) }, [screen])
  const key = (k: string) => { if (screen !== 'amount') return; if (k === 'del') setDigits((d) => d.slice(0, -1)); else if (k === 'C') setDigits(''); else if (digits.length < 9) setDigits((d) => (d + k).replace(/^0+/, '')) }
  const start = (method: 'PIX' | 'DEBIT' | 'CREDIT', installments = 1) => {
    try {
      const c = createCharge(m.id, terminal!, amount, method, { installments })
      setCharge(c); setLeft(900); setErr(''); setScreen(method === 'PIX' ? 'qr' : 'card')
      if (method !== 'PIX') setTimeout(() => tapCard(c.id), 2400)
    } catch (e: any) { toast('err', t('err.' + e.message)) }
  }
  const tapCard = (id: string) => {
    setScreen('processing')
    setTimeout(() => {
      try { payChargeWithCard(id, { pan: TEST_PAN, online: false }); setScreen('ok') } catch (e: any) { setErr(e.reasons?.join(', ') ?? ''); setScreen('fail') }
    }, 1300)
  }
  const pay = (id = charge!.id) => {
    setScreen('processing')
    setTimeout(() => { try { settleCharge(id); setScreen('ok') } catch { setScreen('fail') } }, 1500)
  }
  const reset = () => { setDigits(''); setCharge(null); setErr(''); setScreen('amount') }
  const today = charges.filter((c) => c.status === 'paid' && c.paidAt! > Date.now() - 86400000)
  const fees = db.fees.pos
  const est = (pct: number) => convert(amount * (1 - pct / 100), 'BRL', m.settlementAsset) * (1 - fees.conversionPct / 100)
  const label = (x: { method: string; installments?: number }) => x.method === 'CREDIT' ? `${t('pos.m.CREDIT')}${(x.installments ?? 1) > 1 ? ` ${x.installments}x` : ''}` : t('pos.m.' + x.method)
  return (
    <div className="grid xl:grid-cols-5 gap-6">
      <div className="xl:col-span-2 flex flex-col items-center">
        <select className="input !w-auto !h-10 mb-3" value={terminal} onChange={(e) => setTerminal(e.target.value)}>{m.terminals.map((x) => <option key={x.id} value={x.id}>{x.serial} · {x.model}</option>)}</select>
        <div className="flex items-center gap-2 mb-4 text-xs text-ink-300">{t('pos.receiveIn')}
          <div className="flex rounded-full bg-ink-900 p-1">{SETTLE.map((a) => <button key={a} onClick={() => setSettle(a)} className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer ${m.settlementAsset === a ? (a === 'BTC' ? 'bg-[#f7931a] text-ink-950' : 'bg-brand-500 text-white') : 'text-ink-300 hover:text-white'}`}>{a === 'BTC' ? <span className="flex items-center gap-1"><Bitcoin size={13} />BTC</span> : aLabel(a)}</button>)}</div>
        </div>
        <div className="w-[330px] max-w-full rounded-[44px] bg-gradient-to-b from-[#23263a] to-[#15171d] p-3 shadow-[0_40px_80px_-20px_rgba(0,0,0,.9)] border border-white/10">
          <div className="flex items-center justify-between px-5 pt-2 pb-3 text-[10px] text-ink-300"><span className="flex items-center gap-1"><LogoMark size={14} />Veltra Pay</span><span className="flex items-center gap-1.5"><Wifi size={11} />4G ▮▮▮</span></div>
          <div className="rounded-[28px] bg-ink-950 border border-white/5 h-[400px] p-5 flex flex-col overflow-hidden">
            {screen === 'amount' && (<>
              <div className="text-[11px] text-ink-400">{m.name}</div>
              <div className="text-[11px] text-ink-400">{t('pos.enterAmount')}</div>
              <div className="flex-1 grid place-items-center"><div className="text-4xl font-extrabold tracking-tight">{fmtMoney(amount, 'BRL')}</div></div>
              <button disabled={amount < 1} onClick={() => setScreen('method')} className="btn-mint w-full">{t('pos.charge')}</button>
            </>)}
            {screen === 'method' && (<>
              <div className="text-center"><div className="text-[11px] text-ink-400">{t('pos.howPay')}</div><div className="text-2xl font-extrabold">{fmtMoney(amount, 'BRL')}</div></div>
              <div className="flex-1 flex flex-col gap-2 mt-4">
                {METHODS.map((x) => (
                  <button key={x.id} onClick={() => (x.id === 'CREDIT' ? setScreen('installments') : start(x.id))} className="rounded-2xl border border-white/10 px-4 py-3 text-left cursor-pointer hover:border-white/30 flex items-center gap-3">
                    <span className="grid place-items-center size-9 rounded-xl" style={{ background: x.color + '33', color: x.color }}>{x.id === 'PIX' ? <Zap size={16} /> : <CreditCard size={16} />}</span>
                    <span className="flex-1"><span className="block text-sm font-bold">{t('pos.m.' + x.id)}</span><span className="block text-[10px] text-ink-400">{x.id === 'PIX' ? t('pos.m.PIX.d') : <span className="flex items-center gap-1"><Nfc size={11} />{t('pos.tap')}</span>}</span></span>
                  </button>
                ))}
              </div>
              <div className="text-[10px] text-ink-400 text-center mb-2">{t('pos.youReceive', { a: aLabel(m.settlementAsset) })}</div>
              <button onClick={() => setScreen('amount')} className="btn-ghost w-full btn-sm">{t('common.back')}</button>
            </>)}
            {screen === 'installments' && (<>
              <div className="text-center"><div className="text-[11px] text-ink-400">{t('pos.m.CREDIT')}</div><div className="text-xl font-extrabold">{fmtMoney(amount, 'BRL')}</div></div>
              <div className="flex-1 grid grid-cols-3 gap-2 mt-3 content-start overflow-y-auto">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                  <button key={n} onClick={() => start('CREDIT', n)} className="rounded-xl border border-white/10 py-2 cursor-pointer hover:border-white/30"><div className="text-sm font-bold">{n}x</div><div className="text-[9px] text-ink-400">{fmtMoney(amount / n, 'BRL')}</div></button>
                ))}
              </div>
              <button onClick={() => setScreen('method')} className="btn-ghost w-full btn-sm mt-2">{t('common.back')}</button>
            </>)}
            {screen === 'qr' && live && (<>
              <div className="text-center"><div className="text-[11px] text-ink-400">PIX</div><div className="text-xl font-extrabold">{fmtMoney(live.amountBRL, 'BRL')}</div></div>
              <div className="flex-1 grid place-items-center"><div className="bg-white p-3 rounded-2xl"><QRCodeSVG value={live.payload} size={170} /></div></div>
              {live.settleAsset === 'BTC' && <div className="text-center text-[10px] text-[#f7931a] font-semibold -mt-1 mb-1">PIX → {fmtMoney(live.settleAmount, 'BTC')} · ⚡ {Math.round(live.settleAmount * 1e8).toLocaleString()} sats</div>}
              <div className="text-center text-[10px] text-ink-400 mb-2">{t('pos.waiting')} · {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</div>
              <button onClick={reset} className="btn-ghost w-full btn-sm">{t('common.cancel')}</button>
            </>)}
            {(screen === 'card' || screen === 'processing') && (
              <div className="flex-1 grid place-items-center text-center"><div>
                {screen === 'card' ? <Nfc size={56} className="mx-auto text-brand-300 animate-pulse" /> : <Loader2 size={48} className="mx-auto text-brand-300 animate-spin" />}
                <div className="mt-4 font-semibold text-sm">{screen === 'card' ? t('pos.approachCard') : t('pos.confirming')}</div>
                {live && <div className="text-[11px] text-ink-400 mt-1">{label(live)} · {fmtMoney(live.amountBRL, 'BRL')}</div>}
              </div></div>
            )}
            {screen === 'ok' && live && (
              <div className="flex-1 flex flex-col items-center justify-center text-center">
                <div className="grid place-items-center size-16 rounded-full bg-mint-500 text-ink-950 pulse-ring"><Check size={32} /></div>
                <div className="text-lg font-extrabold mt-4">{t('pos.approved')}</div>
                <div className="text-2xl font-extrabold">{fmtMoney(live.amountBRL, 'BRL')}</div>
                <div className="text-[11px] text-ink-400 mt-1">{label(live)}{live.cardLast4 ? ` ••${live.cardLast4}` : ''}</div>
                <div className="text-[11px] text-ink-400 mt-2">{t('pos.settled')}: <b className="text-mint-400">{fmtMoney(live.settleAmount, live.settleAsset)}</b></div>
                <div className="flex gap-2 mt-6 w-full"><button onClick={() => toast('info', t('pos.printed'))} className="btn-ghost btn-sm flex-1"><Printer size={14} /></button><button onClick={reset} className="btn-mint btn-sm flex-[3]">{t('pos.newSale')}</button></div>
              </div>
            )}
            {screen === 'fail' && <div className="flex-1 flex flex-col items-center justify-center text-center"><div className="grid place-items-center size-16 rounded-full bg-rose-500 text-white"><X size={32} /></div><div className="font-bold mt-4">{t('pos.failed')}</div>{err && <div className="text-[11px] text-ink-400 mt-1">{err}</div>}<button onClick={reset} className="btn-ghost btn-sm mt-6">{t('pos.newSale')}</button></div>}
          </div>
          <div className="grid grid-cols-3 gap-2 p-3 pt-4">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'del'].map((k) => (
              <button key={k} onClick={() => key(k)} className={`h-12 rounded-2xl text-lg font-bold cursor-pointer active:scale-95 transition ${k === 'C' ? 'bg-amber-500/80 text-ink-950' : k === 'del' ? 'bg-rose-500/80' : 'bg-white/[0.07] hover:bg-white/10'}`}>{k === 'del' ? <Delete size={18} className="mx-auto" /> : k}</button>
            ))}
          </div>
        </div>
        {screen === 'qr' && <button onClick={() => pay()} className="btn-mint mt-5"><Smartphone size={16} />{t('pos.simPay')}</button>}
      </div>
      <div className="xl:col-span-3 space-y-6">
        <div className="grid sm:grid-cols-3 gap-4">
          <Stat label={t('pos.todaySales')} value={fmtMoney(today.reduce((s, c) => s + c.amountBRL, 0), 'BRL')} sub={`${today.length} ${t('pos.txs')}`} />
          <Stat label={t('pos.settledIn', { a: m.settlementAsset })} value={fmtMoney(today.filter((c) => c.settleAsset === m.settlementAsset).reduce((s, c) => s + c.settleAmount, 0), m.settlementAsset)} tone="mint" />
          <Stat label="MDR" value={fmtMoney(today.reduce((s, c) => s + c.mdr, 0), 'BRL')} sub={`PIX ${fees.mdrPix}% · ${t('pos.m.DEBIT')} ${fees.mdrDebit}% · ${t('pos.m.CREDIT')} ${fees.mdrCredit}%`} tone="amber" />
        </div>
        <PayLinkCard m={m} terminal={terminal!} />
        {amount >= 1 && screen === 'method' && <div className="card card-pad text-sm"><div className="font-bold mb-2">{t('pos.estimate')}</div>{METHODS.map((x) => <div key={x.id} className="flex justify-between py-1"><span className="text-ink-300">{t('pos.m.' + x.id)}</span><b className="text-mint-400">≈ {fmtMoney(est(x.id === 'PIX' ? fees.mdrPix : x.id === 'DEBIT' ? fees.mdrDebit : fees.mdrCredit), m.settlementAsset)}</b></div>)}</div>}
        <div className="card card-pad">
          <div className="font-bold mb-2">{t('pos.lastCharges')}</div>
          <ChargeTable charges={charges.slice(0, 10)} />
        </div>
      </div>
    </div>
  )
}

function PayLinkCard({ m, terminal }: { m: Merchant; terminal: string }) {
  const { t } = useT()
  const { db } = useMe()
  const [amount, setAmount] = useState('120.00')
  const [desc, setDesc] = useState('')
  const [cid, setCid] = useState<string | null>(null)
  const c = cid ? db.charges.find((x) => x.id === cid) : undefined
  const url = c ? payLink(c, m.name) : ''
  const gen = () => {
    try { const ch = createCharge(m.id, terminal, +amount || 0, 'LINK', { description: desc || undefined }); setCid(ch.id); toast('ok', t('pos.linkCreated')) } catch (e: any) { toast('err', t('err.' + e.message)) }
  }
  return (
    <div className="card card-pad">
      <div className="flex items-center gap-2 font-bold"><LinkIcon size={18} className="text-brand-300" />{t('pos.link')}</div>
      <p className="text-xs text-ink-400 mt-1 mb-4">{t('pos.linkSub', { a: aLabel(m.settlementAsset) })}</p>
      <div className="grid sm:grid-cols-[1fr_1.4fr_auto] gap-3 items-end">
        <Field label={t('common.amount') + ' (BRL)'}><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.'))} /></Field>
        <Field label={t('pos.linkDesc')}><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('pos.linkDescPh')} /></Field>
        <button disabled={!(+amount >= 1)} onClick={gen} className="btn-primary h-12">{t('pos.linkGen')}</button>
      </div>
      {c && (
        <div className="mt-5 grid sm:grid-cols-[auto_1fr] gap-5 items-center rounded-2xl bg-ink-900 p-4">
          <div className="bg-white p-2 rounded-xl justify-self-center"><QRCodeSVG value={url} size={120} /></div>
          <div className="min-w-0">
            <div className="flex items-center gap-2"><b>{fmtMoney(c.amountBRL, 'BRL')}</b><Status s={c.status} /></div>
            <div className="font-mono text-[11px] text-ink-300 break-all mt-2">{url}</div>
            <div className="flex gap-2 mt-3 flex-wrap">
              <button onClick={() => { navigator.clipboard?.writeText(url); toast('ok', t('common.copied')) }} className="btn-ghost btn-sm"><Copy size={14} />{t('common.copy')}</button>
              <a href={url} target="_blank" rel="noreferrer" className="btn-mint btn-sm"><ExternalLink size={14} />{t('pos.linkOpen')}</a>
            </div>
            {c.status === 'paid' && <div className="text-xs text-mint-400 mt-3">{t('pos.settled')}: {fmtMoney(c.settleAmount, c.settleAsset)} · {c.method}</div>}
          </div>
        </div>
      )}
    </div>
  )
}

function ChargeTable({ charges }: { charges: PosCharge[] }) {
  const { t } = useT()
  const { me } = useMe()
  return (
    <div className="overflow-x-auto">
      <table className="tbl"><thead><tr><th>{t('tx.date')}</th><th>{t('pos.method')}</th><th>{t('common.amount')}</th><th>{t('pos.paid')}</th><th>{t('pos.settled')}</th><th>Status</th><th /></tr></thead>
        <tbody>{charges.map((c) => (
          <tr key={c.id}>
            <td className="text-xs text-ink-300">{fmtDate(c.createdAt)}</td>
            <td><span className="chip bg-ink-700 text-ink-100">{t('pos.m.' + c.method)}{c.method === 'CREDIT' && (c.installments ?? 1) > 1 ? ` ${c.installments}x` : ''}</span></td>
            <td className="font-semibold">{fmtMoney(c.amountBRL, 'BRL')}</td>
            <td className="text-xs">{c.status === 'paid' || c.status === 'refunded' ? fmtMoney(c.payAmount, c.payAsset) : '—'}</td>
            <td className="text-xs text-mint-400">{c.status === 'paid' || c.status === 'refunded' ? fmtMoney(c.settleAmount, c.settleAsset) : '—'}</td>
            <td><Status s={c.status} /></td>
            <td>{c.status === 'paid' && <button onClick={() => { refundCharge(c.id, me.email); toast('ok', t('pos.refunded')) }} className="text-xs text-ink-300 hover:text-white flex items-center gap-1 cursor-pointer"><RotateCcw size={12} />{t('pos.refund')}</button>}</td>
          </tr>))}</tbody>
      </table>
    </div>
  )
}

function Sales({ charges, m }: { charges: PosCharge[]; m: Merchant }) {
  const { t } = useT()
  const paid = charges.filter((c) => c.status === 'paid')
  const days = Array.from({ length: 14 }, (_, i) => { const d0 = new Date(); d0.setHours(0, 0, 0, 0); const s = d0.getTime() - (13 - i) * 86400000; return { label: new Date(s).getDate().toString(), v: paid.filter((c) => c.paidAt! >= s && c.paidAt! < s + 86400000).reduce((a, c) => a + c.amountBRL, 0) } })
  const byMethod = METHODS.map((x) => ({ ...x, label: t('pos.m.' + x.id), v: paid.filter((c) => c.method === x.id).reduce((a, c) => a + c.amountBRL, 0) }))
  const total = paid.reduce((a, c) => a + c.amountBRL, 0)
  const exportCsv = () => {
    const rows = [['id', 'created', 'method', 'network', 'amount_brl', 'pay_amount', 'pay_asset', 'mdr', 'settle_amount', 'settle_asset', 'status', 'tx_hash'], ...charges.map((c) => [c.id, new Date(c.createdAt).toISOString(), c.method, c.network ?? '', c.amountBRL, c.payAmount, c.payAsset, c.mdr, c.settleAmount, c.settleAsset, c.status, c.txHash ?? ''])]
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' })); a.download = `pos-${m.name}.csv`; a.click()
  }
  return (
    <div className="space-y-6">
      <div className="grid sm:grid-cols-4 gap-4">
        <Stat label={t('pos.gross')} value={fmtMoney(total, 'BRL')} />
        <Stat label={t('pos.txs')} value={paid.length} />
        <Stat label={t('pos.ticket')} value={fmtMoney(total / (paid.length || 1), 'BRL')} />
        <Stat label="MDR" value={fmtMoney(paid.reduce((a, c) => a + c.mdr, 0), 'BRL')} tone="amber" />
      </div>
      <div className="grid xl:grid-cols-3 gap-6">
        <div className="card card-pad xl:col-span-2"><div className="font-bold mb-4">{t('pos.last14')}</div><Bars data={days} h={160} /></div>
        <div className="card card-pad"><div className="font-bold mb-4">{t('pos.byMethod')}</div>{byMethod.map((x) => <div key={x.id} className="mb-3"><div className="flex justify-between text-xs mb-1"><span>{x.label}</span><span className="text-ink-300">{fmtMoney(x.v, 'BRL')}</span></div><div className="h-1.5 rounded-full bg-ink-700"><div className="h-full rounded-full" style={{ width: `${(x.v / (total || 1)) * 100}%`, background: x.color }} /></div></div>)}</div>
      </div>
      <div className="card card-pad"><div className="flex justify-between mb-2"><div className="font-bold">{t('pos.allCharges')}</div><button onClick={exportCsv} className="btn-ghost btn-sm">CSV</button></div><ChargeTable charges={charges} /></div>
    </div>
  )
}

function Devices({ m }: { m: Merchant }) {
  const { t } = useT()
  const { me } = useMe()
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ model: 'Veltra Pay P9 (Android POS)', location: '' })
  const upd = (fn: (mm: Merchant) => Merchant, action: string) => mutate((d) => { d.merchants = d.merchants.map((x) => (x.id === m.id ? fn(x) : x)); audit(d, me.email, action, m.id) })
  return (
    <div className="card card-pad">
      <div className="flex justify-between items-center mb-4"><div className="font-bold">{t('pos.devices')}</div><button onClick={() => setOpen(true)} className="btn-primary btn-sm"><Plus size={14} />{t('pos.addDevice')}</button></div>
      <table className="tbl"><thead><tr><th>Serial</th><th>{t('pos.model')}</th><th>{t('pos.location')}</th><th>{t('pos.lastSeen')}</th><th>Status</th><th /></tr></thead>
        <tbody>{m.terminals.map((x) => (
          <tr key={x.id}><td className="font-mono text-xs">{x.serial}</td><td>{x.model}</td><td>{x.location}</td><td className="text-xs text-ink-300">{fmtDate(x.lastSeen)}</td><td><Status s={x.status} /></td>
            <td><button onClick={() => upd((mm) => ({ ...mm, terminals: mm.terminals.map((y) => y.id === x.id ? { ...y, status: y.status === 'blocked' ? 'online' : 'blocked' } : y) }), 'POS_TERMINAL_TOGGLE')} className="text-xs text-ink-300 hover:text-white cursor-pointer">{x.status === 'blocked' ? t('common.unblock') : t('common.block')}</button></td></tr>))}</tbody>
      </table>
      <Modal open={open} onClose={() => setOpen(false)} title={t('pos.addDevice')}>
        <div className="space-y-4">
          <Field label={t('pos.model')}><select className="input" value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })}>{['Veltra Pay P9 (Android POS)', 'Veltra Pay Mini M3', 'Tap-to-Pay (SoftPOS)', 'Veltra Kiosk K1'].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label={t('pos.location')}><input className="input" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></Field>
          <div className="rounded-2xl bg-ink-900 p-4 text-xs text-ink-300">{t('pos.pairInfo')}<div className="font-mono text-2xl text-white mt-2 tracking-widest">{randomHex(3).toUpperCase()}</div></div>
          <button onClick={() => { upd((mm) => ({ ...mm, terminals: [...mm.terminals, { id: uid('trm'), serial: 'VLT-' + randomHex(4).toUpperCase(), model: f.model, status: 'online', location: f.location || '—', lastSeen: Date.now() }] }), 'POS_TERMINAL_ADDED'); setOpen(false); toast('ok', t('pos.paired')) }} className="btn-primary w-full">{t('pos.pair')}</button>
        </div>
      </Modal>
    </div>
  )
}

function MerchantSettings({ m }: { m: Merchant }) {
  const { t } = useT()
  const { me, db } = useMe()
  const set = (p: Partial<Merchant>) => mutate((d) => { d.merchants = d.merchants.map((x) => (x.id === m.id ? { ...x, ...p } : x)); audit(d, me.email, 'MERCHANT_UPDATE', m.id, JSON.stringify(p)) })
  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="card card-pad">
        <div className="font-bold mb-1">{t('pos.settlement')}</div>
        <p className="text-xs text-ink-400 mb-4">{t('pos.settlementSub')}</p>
        <div className="grid grid-cols-2 gap-2">{SETTLE.map((a) => <button key={a} onClick={() => set({ settlementAsset: a, settlementNetwork: settleNet(a) })} className={`rounded-2xl border p-4 text-left cursor-pointer ${m.settlementAsset === a ? 'border-brand-500 bg-brand-500/10' : 'border-white/10'}`}><div className="font-bold flex items-center gap-1.5">{a === 'BTC' && <Bitcoin size={16} className="text-[#f7931a]" />}{aLabel(a)}</div><div className="text-[11px] text-ink-400">{a === 'BTC' ? t('pos.settleBtc') : t('pos.settleCrypto')}</div></button>)}</div>
        <Field label={t('tx.network')}><select className="input mt-4" value={m.settlementNetwork ?? settleNet(m.settlementAsset)} onChange={(e) => set({ settlementNetwork: e.target.value })}>{NETWORKS[m.settlementAsset].map((n) => <option key={n}>{n}</option>)}</select></Field>
      </div>
      <div className="card card-pad">
        <div className="font-bold mb-4">{t('pos.pricing')}</div>
        {[['PIX', db.fees.pos.mdrPix], [t('pos.m.DEBIT'), db.fees.pos.mdrDebit], [t('pos.m.CREDIT') + ' 1x', db.fees.pos.mdrCredit], [t('pos.installmentFee'), db.fees.pos.mdrInstallment], [t('pos.conversion'), db.fees.pos.conversionPct]].map(([k, v]) => <div key={k as string} className="flex justify-between py-2 text-sm border-b border-white/5"><span className="text-ink-300">{k}</span><b>{v}%</b></div>)}
        <div className="text-xs text-ink-400 mt-4">CNPJ {maskCNPJ(m.taxId)} · MCC {m.mcc}</div>
      </div>
    </div>
  )
}

function MerchantOnboarding({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (id: string) => void }) {
  const { t } = useT()
  const { me } = useMe()
  const [f, setF] = useState({ name: me.businessName ?? '', taxId: genCNPJ(), mcc: '5812', settlementAsset: 'USDT' as Merchant['settlementAsset'] })
  const create = () => {
    if (me.kycLevel < 2) { toast('err', t('err.KYC_LEVEL_2_REQUIRED')); return }
    const id = uid('mch')
    mutate((d) => { d.merchants.push({ id, ownerId: me.id, name: f.name, taxId: f.taxId.replace(/\D/g, ''), mcc: f.mcc, settlementAsset: f.settlementAsset, settlementNetwork: settleNet(f.settlementAsset), createdAt: Date.now(), status: 'active', terminals: [{ id: uid('trm'), serial: 'VLT-SOFT-' + randomHex(3).toUpperCase(), model: 'Tap-to-Pay (SoftPOS)', status: 'online', location: '—', lastSeen: Date.now() }] }); audit(d, me.email, 'MERCHANT_CREATED', id, f.name) })
    onDone(id); onClose(); toast('ok', t('pos.merchantCreated'))
  }
  return (
    <Modal open={open} onClose={onClose} title={t('pos.createMerchant')}>
      <div className="space-y-4">
        <Field label={t('kyb.tradeName')}><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="CNPJ"><input className="input" value={f.taxId} onChange={(e) => setF({ ...f, taxId: maskCNPJ(e.target.value) })} /></Field>
        <Field label="MCC"><select className="input" value={f.mcc} onChange={(e) => setF({ ...f, mcc: e.target.value })}>{[['5812', 'Restaurants'], ['5814', 'Fast food / Café'], ['5411', 'Grocery'], ['5651', 'Clothing'], ['5732', 'Electronics'], ['7230', 'Beauty']].map(([k, n]) => <option key={k} value={k}>{k} · {n}</option>)}</select></Field>
        <Field label={t('pos.settlement')}><select className="input" value={f.settlementAsset} onChange={(e) => setF({ ...f, settlementAsset: e.target.value as any })}>{SETTLE.map((a) => <option key={a} value={a}>{aLabel(a)}</option>)}</select></Field>
        <button disabled={f.name.length < 2} onClick={create} className="btn-primary w-full">{t('pos.createMerchant')}</button>
      </div>
    </Modal>
  )
}
