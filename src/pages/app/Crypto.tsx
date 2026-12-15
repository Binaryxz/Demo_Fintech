import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ShieldCheck, AlertTriangle, BookUser } from 'lucide-react'
import { useMe } from './AppLayout'
import { custBal } from '../../lib/store'
import { fmtMoney, useT, fmtNum } from '../../lib/i18n'
import { AssetIcon, PageHeader, Row, toast, AreaChart, Sparkline, Tabs, Field, Modal, useStepUp } from '../../components/ui'
import { CRYPTOS, FIATS, NETWORKS, ASSET_META, type Crypto, type Fiat } from '../../lib/assets'
import { exchange, quoteFx, sendCrypto, networkFee } from '../../lib/engine'
import { useRates, convert, change24h } from '../../lib/rates'
import { TxList } from '../../components/Tx'
import { DepositModal } from './Accounts'
import { addressRisk } from '../../lib/compliance'
import { validAddress } from '../../lib/validators'
import { COUNTRIES } from '../../lib/assets'

export default function CryptoPage() {
  const { t } = useT()
  const { me, db } = useMe()
  const r = useRates()
  const [sel, setSel] = useState<Crypto>('BTC')
  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  const [fiat, setFiat] = useState<Fiat>('BRL')
  const [amount, setAmount] = useState('500')
  const [send, setSend] = useState(false)
  const [recv, setRecv] = useState(false)
  const step = useStepUp()
  const amt = +amount || 0
  const from = side === 'buy' ? fiat : sel
  const to = side === 'buy' ? sel : fiat
  const q = quoteFx(db, me, from, to, amt)
  const holding = custBal(db, me.id, sel)
  const fiatBal = custBal(db, me.id, fiat)
  const portfolio = CRYPTOS.map((c) => ({ c, amt: custBal(db, me.id, c), v: convert(custBal(db, me.id, c), c, fiat, r) }))
  const pTotal = portfolio.reduce((s, x) => s + x.v, 0)
  const txs = useMemo(() => db.txs.filter((x) => x.userId === me.id && (x.asset === sel || x.toAsset === sel)), [db.txs, me.id, sel])
  const trade = () => {
    try {
      const tx = exchange(me.id, from, to, amt)
      toast(tx.status === 'completed' ? 'ok' : 'err', tx.status === 'completed' ? t(side === 'buy' ? 'cr.bought' : 'cr.sold', { a: sel }) : t('pay.result.' + tx.status), `${fmtMoney(amt, from)} → ${fmtMoney(tx.toAmount ?? 0, to)}`)
    } catch (e: any) { toast('err', t('err.' + e.message), e.reasons?.join(', ')) }
  }
  const ch = change24h(sel, r)
  return (
    <div className="fade-up">
      <PageHeader title={t('nav.crypto')} sub={t('cr.sub')} right={<div className="flex gap-2"><button onClick={() => setRecv(true)} className="btn-ghost"><ArrowDownLeft size={16} />{t('cr.receive')}</button><button onClick={() => setSend(true)} className="btn-ghost"><ArrowUpRight size={16} />{t('cr.send')}</button></div>} />
      <div className="grid xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <div className="card card-pad">
            <div className="flex items-start justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3"><AssetIcon a={sel} size={44} /><div><div className="text-sm text-ink-300">{ASSET_META[sel].name}</div><div className="text-3xl font-extrabold tracking-tight">{fmtMoney(convert(1, sel, fiat, r), fiat)}</div></div></div>
              <div className={`chip ${ch >= 0 ? 'bg-mint-500/12 text-mint-400' : 'bg-rose-500/12 text-rose-300'} !text-sm`}>{ch >= 0 ? '+' : ''}{ch.toFixed(2)}% · 24h</div>
            </div>
            <div className="mt-5"><AreaChart data={r.history[sel].map((v) => v / r.usd[fiat])} h={240} color={ch >= 0 ? '#6fbafc' : '#d06978'} labels={(v) => fmtMoney(v, fiat)} /></div>
            <div className="grid grid-cols-3 gap-3 mt-5">
              <div className="rounded-2xl bg-ink-900 p-3"><div className="text-[11px] text-ink-400">{t('cr.holding')}</div><div className="font-bold">{fmtMoney(holding, sel)}</div></div>
              <div className="rounded-2xl bg-ink-900 p-3"><div className="text-[11px] text-ink-400">{t('cr.value')}</div><div className="font-bold">{fmtMoney(convert(holding, sel, fiat, r), fiat)}</div></div>
              <div className="rounded-2xl bg-ink-900 p-3"><div className="text-[11px] text-ink-400">{t('cr.networks')}</div><div className="font-bold text-xs mt-1">{NETWORKS[sel].length}</div></div>
            </div>
          </div>
          <div className="card card-pad">
            <div className="flex items-center justify-between mb-2"><div className="font-bold">{t('home.markets')}</div><div className="text-xs text-ink-400">{t('cr.portfolio')}: <b className="text-white">{fmtMoney(pTotal, fiat)}</b></div></div>
            <table className="tbl"><thead><tr><th>{t('common.asset')}</th><th>{t('cr.price')}</th><th>24h</th><th className="hidden md:table-cell">7d</th><th className="text-right">{t('cr.holding')}</th></tr></thead>
              <tbody>
                {CRYPTOS.map((c) => { const x = change24h(c, r); const p = portfolio.find((y) => y.c === c)!; return (
                  <tr key={c} onClick={() => setSel(c)} className={`cursor-pointer ${sel === c ? 'bg-white/[0.03]' : ''}`}>
                    <td><div className="flex items-center gap-2.5"><AssetIcon a={c} size={30} /><div><div className="font-semibold">{c === 'DEPIX' ? 'DePix' : c}</div><div className="text-[11px] text-ink-400">{ASSET_META[c].name}</div></div></div></td>
                    <td className="font-semibold">{fmtMoney(convert(1, c, fiat, r), fiat)}</td>
                    <td className={x >= 0 ? 'text-mint-400' : 'text-rose-400'}>{x.toFixed(2)}%</td>
                    <td className="hidden md:table-cell"><Sparkline data={r.history[c].slice(-50)} w={90} h={26} /></td>
                    <td className="text-right"><div className="font-semibold">{fmtMoney(p.amt, c)}</div><div className="text-[11px] text-ink-400">{fmtMoney(p.v, fiat)}</div></td>
                  </tr>) })}
              </tbody>
            </table>
          </div>
        </div>
        <div className="space-y-6">
          <div className="card card-pad">
            <Tabs value={side} onChange={setSide} items={[{ v: 'buy', label: t('cr.buy') }, { v: 'sell', label: t('cr.sell') }]} />
            <div className="grid grid-cols-2 gap-3 mt-5">
              <Field label={t('common.asset')}><select className="input" value={sel} onChange={(e) => setSel(e.target.value as Crypto)}>{CRYPTOS.map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label={side === 'buy' ? t('cr.payWith') : t('cr.receiveIn')}><select className="input" value={fiat} onChange={(e) => setFiat(e.target.value as Fiat)}>{FIATS.map((c) => <option key={c}>{c}</option>)}</select></Field>
            </div>
            <div className="mt-4"><Field label={`${t('common.amount')} (${from})`} hint={`${t('acct.balance')}: ${fmtMoney(side === 'buy' ? fiatBal : holding, from)}`}><input className="input text-xl font-bold" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} /></Field></div>
            <div className="flex gap-2 mt-2">{[25, 50, 75, 100].map((p) => <button key={p} onClick={() => setAmount(String(Math.floor((side === 'buy' ? fiatBal : holding) * p) / 100))} className="flex-1 chip bg-ink-700 text-ink-200 justify-center !py-1.5 cursor-pointer">{p}%</button>)}</div>
            <div className="rounded-2xl bg-ink-900 border border-white/5 p-4 mt-4">
              <Row k={t('fx.youGet')} v={<span className="text-mint-400">{fmtMoney(q.out, to)}</span>} strong />
              <Row k={t('fx.rate')} v={`${fmtNum(convert(1, sel, fiat, r), 2)} ${fiat}`} />
              <Row k={t('fx.fee', { p: q.spreadPct.toFixed(2) })} v={fmtMoney(q.fee, from)} />
            </div>
            <button disabled={amt <= 0 || amt > (side === 'buy' ? fiatBal : holding)} onClick={() => step.ask(trade, <><Row k={side === 'buy' ? t('cr.buy') : t('cr.sell')} v={sel} /><Row k={t('common.amount')} v={fmtMoney(amt, from)} /><Row k={t('fx.youGet')} v={fmtMoney(q.out, to)} strong /></>)} className={`${side === 'buy' ? 'btn-mint' : 'btn-primary'} w-full h-12 mt-4`}>{side === 'buy' ? t('cr.buy') : t('cr.sell')} {sel}</button>
            <p className="text-[11px] text-ink-400 mt-3">{t('cr.risk')}</p>
          </div>
          <div className="card card-pad"><div className="font-bold mb-2">{t('nav.activity')}</div><TxList txs={txs} limit={6} /></div>
        </div>
      </div>
      <SendCrypto open={send} onClose={() => setSend(false)} initial={sel} />
      <DepositModal open={recv} onClose={() => setRecv(false)} initial={sel} />
      {step.el}
    </div>
  )
}

function SendCrypto({ open, onClose, initial }: { open: boolean; onClose: () => void; initial: Crypto }) {
  const { t } = useT()
  const { me, db } = useMe()
  const [asset, setAsset] = useState<Crypto>(initial === 'DEPIX' ? 'DEPIX' : initial)
  const [network, setNetwork] = useState(NETWORKS[initial][0])
  const [address, setAddress] = useState('')
  const [amount, setAmount] = useState('')
  const [travel, setTravel] = useState({ name: me.name, country: me.country, vasp: 'Self-hosted', own: true })
  const step = useStepUp()
  const amt = +amount || 0
  const fee = networkFee(db, asset, network)
  const bal = custBal(db, me.id, asset)
  const okAddr = validAddress(asset, network, address)
  const risk = okAddr ? addressRisk(address, db.rules.blacklistedAddresses) : null
  const usd = convert(amt, asset, 'USD')
  const needTravel = usd >= db.rules.travelRuleUSD
  const wl = me.whitelist.filter((w) => w.asset === asset)
  const isWl = wl.some((w) => w.address === address)
  const submit = () => {
    try {
      const tx = sendCrypto(me.id, asset, amt, network, address, travel)
      toast(tx.status === 'completed' ? 'ok' : tx.status === 'pending_review' ? 'info' : 'err', t('pay.result.' + tx.status), tx.txHash ? `tx ${tx.txHash.slice(0, 14)}…` : undefined)
      onClose()
    } catch (e: any) { toast('err', t('err.' + e.message), e.reasons?.join(', ')) }
  }
  return (
    <Modal open={open} onClose={onClose} title={t('cr.send')}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('common.asset')}><select className="input" value={asset} onChange={(e) => { const a = e.target.value as Crypto; setAsset(a); setNetwork(NETWORKS[a][0]) }}>{CRYPTOS.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label={t('tx.network')}><select className="input" value={network} onChange={(e) => setNetwork(e.target.value)}>{NETWORKS[asset].map((n) => <option key={n}>{n}</option>)}</select></Field>
        </div>
        {wl.length > 0 && <div className="flex flex-wrap gap-2">{wl.map((w) => <button key={w.id} onClick={() => { setAddress(w.address); setNetwork(w.network) }} className="chip bg-ink-700 text-ink-100 !py-1.5 cursor-pointer"><BookUser size={12} />{w.label}</button>)}</div>}
        <Field label={t('tx.address')} hint={address && !okAddr ? <span className="text-rose-300">{t('cr.badAddr', { n: network })}</span> : undefined}><input className="input font-mono text-xs" value={address} onChange={(e) => setAddress(e.target.value.trim())} /></Field>
        {risk && (
          <div className={`rounded-2xl p-3 text-xs flex gap-2 ${risk.score > 60 ? 'bg-rose-500/10 text-rose-200' : risk.score > 30 ? 'bg-amber-500/10 text-amber-200' : 'bg-mint-500/10 text-mint-300'}`}>
            {risk.score > 30 ? <AlertTriangle size={16} /> : <ShieldCheck size={16} />}<div><b>{t('cr.addrRisk')}: {risk.score}/100</b> · {risk.category}{isWl && <span> · {t('sec.whitelisted')}</span>}</div>
          </div>
        )}
        <Field label={t('common.amount')} hint={`${t('acct.balance')}: ${fmtMoney(bal, asset)} · ${t('cr.netFee')}: ${fmtMoney(fee, asset)}`}><input className="input text-lg font-bold" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} /></Field>
        {needTravel && (
          <div className="rounded-2xl border border-brand-500/30 bg-brand-500/5 p-4 space-y-3">
            <div className="text-xs font-semibold text-brand-200">{t('cr.travelRule', { v: db.rules.travelRuleUSD })}</div>
            <label className="flex items-center gap-2 text-xs cursor-pointer"><input type="checkbox" className="accent-brand-500" checked={travel.own} onChange={(e) => setTravel({ ...travel, own: e.target.checked, name: e.target.checked ? me.name : '' })} />{t('cr.ownWallet')}</label>
            {!travel.own && <div className="grid grid-cols-2 gap-2"><input className="input" placeholder={t('pay.benName')} value={travel.name} onChange={(e) => setTravel({ ...travel, name: e.target.value })} /><select className="input" value={travel.country} onChange={(e) => setTravel({ ...travel, country: e.target.value })}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>}
            <select className="input" value={travel.vasp} onChange={(e) => setTravel({ ...travel, vasp: e.target.value })}>{['Self-hosted', 'Binance', 'Coinbase', 'Kraken', 'Mercado Bitcoin', 'OKX', 'Other VASP'].map((v) => <option key={v}>{v}</option>)}</select>
          </div>
        )}
        <div className="rounded-2xl bg-ink-900 p-4"><Row k={t('pay.total')} v={fmtMoney(amt + fee, asset)} strong /><Row k="≈ USD" v={fmtMoney(usd, 'USD')} /></div>
        {!isWl && address && okAddr && <div className="text-[11px] text-amber-300">{t('cr.newAddrWarn')}</div>}
        <button disabled={!okAddr || amt <= 0 || amt + fee > bal || (needTravel && !travel.name)} onClick={() => step.ask(submit, <><Row k={t('common.amount')} v={fmtMoney(amt, asset)} strong /><Row k={t('tx.network')} v={network} /><Row k={t('tx.address')} v={<span className="font-mono text-[10px]">{address.slice(0, 12)}…{address.slice(-6)}</span>} /></>)} className="btn-primary w-full h-12">{t('cr.send')}</button>
      </div>
      {step.el}
    </Modal>
  )
}
