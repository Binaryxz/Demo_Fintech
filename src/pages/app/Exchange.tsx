import { useEffect, useMemo, useState } from 'react'
import { ArrowDownUp, Lock, Timer } from 'lucide-react'
import { useMe } from './AppLayout'
import { custBal } from '../../lib/store'
import { fmtMoney, useT, fmtNum } from '../../lib/i18n'
import { AssetIcon, PageHeader, Row, toast, AreaChart, useStepUp } from '../../components/ui'
import { FIATS, CRYPTOS, type Asset, isCrypto } from '../../lib/assets'
import { exchange, quoteFx } from '../../lib/engine'
import { useRates, convert } from '../../lib/rates'
import { TxList } from '../../components/Tx'

export function AssetSelect({ value, onChange, only }: { value: Asset; onChange: (a: Asset) => void; only?: 'fiat' | 'crypto' }) {
  const list = only === 'fiat' ? FIATS : only === 'crypto' ? CRYPTOS : [...FIATS, ...CRYPTOS]
  return (
    <div className="relative">
      <div className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2"><AssetIcon a={value} size={26} /></div>
      <select value={value} onChange={(e) => onChange(e.target.value as Asset)} className="h-11 rounded-full bg-ink-700 pl-10 pr-4 text-sm font-bold outline-none cursor-pointer appearance-none">
        {list.map((a) => <option key={a} value={a}>{a === 'DEPIX' ? 'DePix' : a}</option>)}
      </select>
    </div>
  )
}

export default function Exchange() {
  const { t } = useT()
  const { me, db } = useMe()
  const r = useRates()
  const [from, setFrom] = useState<Asset>('BRL')
  const [to, setTo] = useState<Asset>('USD')
  const [amount, setAmount] = useState('1000')
  const [lockAt, setLockAt] = useState(Date.now())
  const [, force] = useState(0)
  const step = useStepUp()
  useEffect(() => { const i = setInterval(() => force((x) => x + 1), 1000); return () => clearInterval(i) }, [])
  const left = Math.max(0, 30 - Math.floor((Date.now() - lockAt) / 1000))
  useEffect(() => { if (left === 0) setLockAt(Date.now()) }, [left])
  const amt = +amount || 0
  const q = useMemo(() => quoteFx(db, me, from, to, amt), [db, me, from, to, amt, lockAt])
  const bal = custBal(db, me.id, from)
  const pairHist = useMemo(() => r.history[from].map((v, i) => v / r.history[to][i]), [r, from, to])
  const txs = useMemo(() => db.txs.filter((x) => x.userId === me.id && ['fx', 'crypto_buy', 'crypto_sell'].includes(x.type)), [db.txs, me.id])
  const weekend = [0, 6].includes(new Date().getDay())
  const go = () => {
    try {
      const tx = exchange(me.id, from, to, amt)
      toast(tx.status === 'completed' ? 'ok' : 'err', tx.status === 'completed' ? t('fx.done') : t('pay.result.' + tx.status), `${fmtMoney(amt, from)} → ${fmtMoney(tx.toAmount ?? 0, to)}`)
      setLockAt(Date.now())
    } catch (e: any) { toast('err', t('err.' + e.message), e.reasons?.join(', ')) }
  }
  const usd = convert(amt, from, 'USD')
  return (
    <div className="fade-up">
      <PageHeader title={t('nav.exchange')} sub={t('fx.sub')} />
      <div className="grid xl:grid-cols-5 gap-6">
        <div className="xl:col-span-2 card card-pad">
          <div className="rounded-3xl bg-ink-900 border border-white/5 p-4">
            <div className="flex justify-between text-xs text-ink-400 mb-2"><span>{t('fx.youSell')}</span><button onClick={() => setAmount(String(Math.floor(bal * 100) / 100))} className="cursor-pointer hover:text-white">{t('acct.balance')}: {fmtMoney(bal, from)}</button></div>
            <div className="flex items-center gap-3"><input inputMode="decimal" className="flex-1 min-w-0 bg-transparent text-3xl font-extrabold outline-none" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} /><AssetSelect value={from} onChange={(a) => { if (a === to) setTo(from); setFrom(a) }} /></div>
          </div>
          <div className="flex justify-center -my-3 relative z-10"><button onClick={() => { setFrom(to); setTo(from) }} className="grid place-items-center size-10 rounded-full bg-brand-500 border-4 border-ink-800 cursor-pointer"><ArrowDownUp size={16} /></button></div>
          <div className="rounded-3xl bg-ink-900 border border-white/5 p-4">
            <div className="text-xs text-ink-400 mb-2">{t('fx.youGet')}</div>
            <div className="flex items-center gap-3"><div className="flex-1 min-w-0 text-3xl font-extrabold truncate text-mint-400">{fmtNum(q.out, isCrypto(to) && to !== 'USDT' && to !== 'USDC' && to !== 'DEPIX' ? 6 : 2)}</div><AssetSelect value={to} onChange={(a) => { if (a === from) setFrom(to); setTo(a) }} /></div>
          </div>
          <div className="mt-4 rounded-2xl border border-white/5 p-4">
            <Row k={t('fx.rate')} v={`1 ${from} = ${q.mid < 0.001 ? q.mid.toExponential(4) : fmtNum(q.mid, q.mid < 1 ? 6 : 4)} ${to}`} />
            <Row k={t('fx.fee', { p: q.spreadPct.toFixed(2) })} v={fmtMoney(q.fee, from)} />
            {q.iof > 0 && <Row k={`IOF (${q.iofPct}%)`} v={fmtMoney(q.iof, from)} />}
            <Row k={t('fx.plan')} v={<span className="capitalize">{me.tier}</span>} />
            {weekend && !isCrypto(from) && !isCrypto(to) && <div className="text-[11px] text-amber-300">{t('fx.weekend', { p: db.fees.fxWeekendMarkup })}</div>}
            <div className="flex items-center gap-2 text-[11px] text-ink-400 mt-2"><Lock size={12} />{t('fx.locked')} <Timer size={12} className="ml-auto" />{left}s</div>
          </div>
          <button disabled={amt <= 0 || amt > bal} onClick={() => usd > 500 ? step.ask(go, <><Row k={t('fx.youSell')} v={fmtMoney(amt, from)} /><Row k={t('fx.youGet')} v={fmtMoney(q.out, to)} strong /></>) : go()} className="btn-primary w-full h-12 mt-5">{amt > bal ? t('err.INSUFFICIENT_FUNDS') : t('fx.exchangeNow')}</button>
        </div>
        <div className="xl:col-span-3 space-y-6">
          <div className="card card-pad">
            <div className="flex items-center justify-between mb-4"><div className="font-bold">{from}/{to}</div><div className="text-sm font-semibold">{fmtNum(pairHist[pairHist.length - 1], pairHist[pairHist.length - 1] < 1 ? 6 : 4)}</div></div>
            <AreaChart data={pairHist} h={220} color="#6fbafc" labels={(v) => fmtNum(v, v < 1 ? 6 : 4)} />
          </div>
          <div className="card card-pad">
            <div className="font-bold mb-2">{t('fx.history')}</div>
            <TxList txs={txs} limit={8} />
          </div>
        </div>
      </div>
      {step.el}
    </div>
  )
}
