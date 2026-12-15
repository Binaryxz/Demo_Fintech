import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Send, ArrowLeftRight, Bitcoin, CreditCard, Repeat, ChevronRight, TrendingUp, TrendingDown } from 'lucide-react'
import { useMe } from './AppLayout'
import { userAssets } from '../../lib/store'
import { useRates, convert, change24h } from '../../lib/rates'
import { fmtMoney, useT } from '../../lib/i18n'
import { usePrefs } from '../../lib/prefs'
import { AssetIcon, Sparkline, Donut } from '../../components/ui'
import { TxList } from '../../components/Tx'
import { ASSET_META, isCrypto, type Asset, FIATS } from '../../lib/assets'
import { BankCard } from '../../components/BankCard'
import { DepositModal } from './Accounts'

export default function Home() {
  const { t } = useT()
  const { me, db } = useMe()
  const r = useRates()
  const { hide } = usePrefs()
  const [base, setBase] = useState<Asset>(me.country === 'BR' ? 'BRL' : 'USD')
  const [dep, setDep] = useState(false)
  const assets = useMemo(() => userAssets(db, me.id).filter((a) => a.amount > 1e-9), [db, me.id])
  const total = assets.reduce((s, a) => s + convert(a.amount, a.asset, base, r), 0)
  const fiatTotal = assets.filter((a) => !isCrypto(a.asset)).reduce((s, a) => s + convert(a.amount, a.asset, base, r), 0)
  const cryptoTotal = total - fiatTotal
  const txs = useMemo(() => db.txs.filter((x) => x.userId === me.id), [db.txs, me.id])
  const card = db.cards.find((c) => c.userId === me.id && c.status !== 'cancelled')
  const spend = useMemo(() => {
    const by: Record<string, number> = {}
    txs.filter((x) => x.type === 'card' && x.status === 'completed' && x.ts > Date.now() - 30 * 86400000).forEach((x) => { by[x.mcc ?? 'other'] = (by[x.mcc ?? 'other'] ?? 0) + x.usd })
    return by
  }, [txs])
  const spendTotal = Object.values(spend).reduce((a, b) => a + b, 0)
  const mccName = (m: string) => t('mcc.' + m) !== 'mcc.' + m ? t('mcc.' + m) : t('mcc.other')
  const palette = ['#7b61ff', '#00e0c6', '#f472b6', '#fbbf24', '#60a5fa', '#a78bfa', '#34d399']
  const portfolio = assets.map((a) => ({ ...a, v: convert(a.amount, a.asset, base, r) })).sort((a, b) => b.v - a.v)

  const actions = [
    { i: <Plus />, k: 'act.add', on: () => setDep(true) },
    { i: <Send />, k: 'act.send', to: '/app/payments' },
    { i: <ArrowLeftRight />, k: 'act.exchange', to: '/app/exchange' },
    { i: <Bitcoin />, k: 'act.crypto', to: '/app/crypto' },
    { i: <Repeat />, k: 'act.ramp', to: '/app/ramp' },
  ]
  return (
    <div className="space-y-6 fade-up">
      <div className="grid xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 relative overflow-hidden rounded-[32px] p-6 md:p-8 gradient-brand">
          <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(115deg,#fff 0 1px,transparent 1px 12px)' }} />
          <div className="relative">
            <div className="flex items-center justify-between">
              <div className="text-sm text-white/80 font-medium">{t('home.total')}</div>
              <select value={base} onChange={(e) => setBase(e.target.value as Asset)} className="bg-white/15 rounded-full text-xs font-bold px-3 h-8 outline-none cursor-pointer">{FIATS.map((f) => <option key={f} className="text-ink-900">{f}</option>)}</select>
            </div>
            <div className="text-4xl md:text-6xl font-extrabold tracking-[-0.04em] mt-3">{fmtMoney(total, base, { hide })}</div>
            <div className="flex gap-6 mt-3 text-sm text-white/80">
              <span>{t('home.fiat')}: <b className="text-white">{fmtMoney(fiatTotal, base, { hide, compact: true })}</b></span>
              <span>{t('home.cryptoV')}: <b className="text-white">{fmtMoney(cryptoTotal, base, { hide, compact: true })}</b></span>
            </div>
            <div className="grid grid-cols-5 gap-2 md:gap-4 mt-8 max-w-lg">
              {actions.map((a) => {
                const inner = <><span className="grid place-items-center size-12 md:size-14 rounded-full bg-white/15 group-hover:bg-white/25 transition">{a.i}</span><span className="text-[11px] md:text-xs font-semibold mt-2">{t(a.k)}</span></>
                return a.to ? <Link key={a.k} to={a.to} className="group flex flex-col items-center">{inner}</Link> : <button key={a.k} onClick={a.on} className="group flex flex-col items-center cursor-pointer">{inner}</button>
              })}
            </div>
          </div>
        </div>
        <div className="card card-pad flex flex-col">
          <div className="flex items-center justify-between mb-4"><div className="font-bold">{t('nav.cards')}</div><Link to="/app/cards" className="text-xs text-brand-300 font-semibold">{t('common.manage')}</Link></div>
          {card ? <div className="flex-1 grid place-items-center"><BankCard card={card} small /></div> : <Link to="/app/cards" className="flex-1 grid place-items-center rounded-2xl border border-dashed border-white/15 text-sm text-ink-300 py-10"><CreditCard />{t('cards.get')}</Link>}
          {spendTotal > 0 && <div className="mt-4 text-xs text-ink-300">{t('home.spent30')}: <b className="text-white">{fmtMoney(spendTotal, 'USD', { hide })}</b></div>}
        </div>
      </div>

      <div className="grid xl:grid-cols-3 gap-6">
        <div className="card card-pad xl:col-span-2">
          <div className="flex items-center justify-between mb-2"><div className="font-bold">{t('home.accounts')}</div><Link to="/app/accounts" className="text-xs text-brand-300 font-semibold flex items-center">{t('common.seeAll')}<ChevronRight size={14} /></Link></div>
          <div className="grid sm:grid-cols-2 gap-1">
            {portfolio.slice(0, 8).map((a) => (
              <Link key={a.asset} to={isCrypto(a.asset) ? '/app/crypto' : '/app/accounts'} className="flex items-center gap-3 p-3 rounded-2xl hover:bg-white/[0.03]">
                <AssetIcon a={a.asset} />
                <div className="flex-1 min-w-0"><div className="text-sm font-semibold">{a.asset === 'DEPIX' ? 'DePix' : a.asset}</div><div className="text-[11px] text-ink-400 truncate">{ASSET_META[a.asset].name}</div></div>
                <div className="text-right"><div className="text-sm font-bold">{fmtMoney(a.amount, a.asset, { hide })}</div>{a.asset !== base && <div className="text-[11px] text-ink-400">{fmtMoney(a.v, base, { hide })}</div>}</div>
              </Link>
            ))}
          </div>
        </div>
        <div className="card card-pad">
          <div className="font-bold mb-4">{t('home.allocation')}</div>
          <div className="flex items-center gap-5">
            <Donut parts={portfolio.slice(0, 7).map((p, i) => ({ v: p.v, c: ASSET_META[p.asset].color ?? palette[i] }))} size={130} />
            <div className="space-y-1.5 text-xs flex-1">
              {portfolio.slice(0, 6).map((p) => <div key={p.asset} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: ASSET_META[p.asset].color }} /><span className="flex-1">{p.asset}</span><span className="text-ink-300">{((p.v / (total || 1)) * 100).toFixed(1)}%</span></div>)}
            </div>
          </div>
        </div>
      </div>

      <div className="grid xl:grid-cols-3 gap-6">
        <div className="card card-pad xl:col-span-2">
          <div className="flex items-center justify-between mb-2"><div className="font-bold">{t('home.recent')}</div><Link to="/app/activity" className="text-xs text-brand-300 font-semibold flex items-center">{t('common.seeAll')}<ChevronRight size={14} /></Link></div>
          <TxList txs={txs} limit={7} />
        </div>
        <div className="space-y-6">
          <div className="card card-pad">
            <div className="flex items-center justify-between mb-3"><div className="font-bold">{t('home.markets')}</div><Link to="/app/crypto" className="text-xs text-brand-300 font-semibold">{t('common.seeAll')}</Link></div>
            {(['BTC', 'ETH', 'SOL', 'USDT'] as const).map((a) => {
              const ch = change24h(a, r)
              return (
                <div key={a} className="flex items-center gap-3 py-2">
                  <AssetIcon a={a} size={32} />
                  <div className="flex-1"><div className="text-sm font-semibold">{a}</div><div className="text-[11px] text-ink-400">{fmtMoney(convert(1, a, base, r), base)}</div></div>
                  <Sparkline data={r.history[a].slice(-40)} w={70} h={26} />
                  <div className={`text-xs font-bold w-16 text-right flex items-center justify-end gap-0.5 ${ch >= 0 ? 'text-mint-400' : 'text-rose-400'}`}>{ch >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{ch.toFixed(2)}%</div>
                </div>
              )
            })}
          </div>
          {spendTotal > 0 && (
            <div className="card card-pad">
              <div className="font-bold mb-3">{t('home.spending')}</div>
              {Object.entries(spend).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([m, v], i) => (
                <div key={m} className="mb-2.5">
                  <div className="flex justify-between text-xs mb-1"><span>{mccName(m)}</span><span className="text-ink-300">{fmtMoney(v, 'USD', { hide })}</span></div>
                  <div className="h-1.5 rounded-full bg-ink-700"><div className="h-full rounded-full" style={{ width: `${(v / spendTotal) * 100}%`, background: palette[i] }} /></div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <DepositModal open={dep} onClose={() => setDep(false)} />
    </div>
  )
}
