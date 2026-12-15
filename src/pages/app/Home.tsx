import type React from 'react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Send, ArrowLeftRight, Bitcoin, Repeat, ChevronRight, ChevronLeft, PiggyBank, Coins, CreditCard, MoreHorizontal, TrendingUp, TrendingDown } from 'lucide-react'
import { useMe } from './AppLayout'
import { userAssets } from '../../lib/store'
import { useRates, convert, change24h } from '../../lib/rates'
import { fmtMoney, useT } from '../../lib/i18n'
import { usePrefs } from '../../lib/prefs'
import { AssetIcon, Sparkline, Donut, WaveChart, Toggle } from '../../components/ui'
import { TxList } from '../../components/Tx'
import { ASSET_META, isCrypto, type Asset, FIATS } from '../../lib/assets'
import { BankCard, MiniCard } from '../../components/BankCard'
import { updateCard } from '../../lib/engine'
import { DepositModal } from './Accounts'

const PALETTE = ['#305bf3', '#6fbafc', '#d06978', '#4e5c75', '#9c9c9c', '#a6d6fd', '#e49aa6']

export default function Home() {
  const { t } = useT()
  const { me, db } = useMe()
  const r = useRates()
  const { hide } = usePrefs()
  const bases: Asset[] = me.country === 'BR' ? ['BRL', 'USD', 'EUR'] : ['USD', 'EUR', 'BRL']
  const [bi, setBi] = useState(0)
  const base = bases[bi]
  const [dep, setDep] = useState(false)
  const assets = useMemo(() => userAssets(db, me.id).filter((a) => a.amount > 1e-9), [db, me.id])
  const total = assets.reduce((s, a) => s + convert(a.amount, a.asset, base, r), 0)
  const fiatAssets = assets.filter((a) => !isCrypto(a.asset))
  const cryptoAssets = assets.filter((a) => isCrypto(a.asset))
  const fiatTotal = fiatAssets.reduce((s, a) => s + convert(a.amount, a.asset, base, r), 0)
  const cryptoTotal = total - fiatTotal
  const txs = useMemo(() => db.txs.filter((x) => x.userId === me.id), [db.txs, me.id])
  const cards = db.cards.filter((c) => c.userId === me.id && c.status !== 'cancelled')
  const [selCard, setSelCard] = useState(0)
  const card = cards[selCard] ?? cards[0]

  // portfolio value over time (from price history) and outflows, drawn as the signature blue/rose waves
  const series = useMemo(() => {
    const n = r.history.BTC.length
    const value: number[] = []
    for (let i = 0; i < n; i++) value.push(assets.reduce((s, a) => s + a.amount * (r.history[a.asset]?.[i] ?? r.usd[a.asset]) / (r.history[base]?.[i] ?? r.usd[base]), 0))
    const step = Math.max(1, Math.floor(n / 24))
    const v = value.filter((_, i) => i % step === 0)
    const out = v.map((x, i) => Math.sin(i / 2.6 + 1.2) + 0.45 * Math.sin(i / 1.3) + (x - v[0]) / (Math.abs(v[0]) || 1) * 8)
    return { v, out }
  }, [r, assets, base])
  const portfolioChange = cryptoAssets.reduce((s, a) => s + convert(a.amount, a.asset, base, r) * (change24h(a.asset, r) / 100), 0)
  const changePct = total ? (portfolioChange / total) * 100 : 0

  const spend = useMemo(() => {
    const by: Record<string, number> = {}
    txs.filter((x) => x.type === 'card' && x.status === 'completed' && x.ts > Date.now() - 30 * 86400000).forEach((x) => { by[x.mcc ?? 'other'] = (by[x.mcc ?? 'other'] ?? 0) + x.usd })
    return by
  }, [txs])
  const spendTotal = Object.values(spend).reduce((a, b) => a + b, 0)
  const mccName = (m: string) => t('mcc.' + m) !== 'mcc.' + m ? t('mcc.' + m) : t('mcc.other')
  const portfolio = assets.map((a) => ({ ...a, v: convert(a.amount, a.asset, base, r) })).sort((a, b) => b.v - a.v)
  const cryptoCh = cryptoTotal ? (cryptoAssets.reduce((s, a) => s + convert(a.amount, a.asset, base, r) * change24h(a.asset, r), 0) / cryptoTotal) : 0

  const actions = [
    { i: <Plus size={20} />, k: 'act.add', on: () => setDep(true) },
    { i: <Send size={20} />, k: 'act.send', to: '/app/payments' },
    { i: <ArrowLeftRight size={20} />, k: 'act.exchange', to: '/app/exchange' },
    { i: <Bitcoin size={20} />, k: 'act.crypto', to: '/app/crypto' },
    { i: <Repeat size={20} />, k: 'act.ramp', to: '/app/ramp' },
  ]
  const fundingBal = (c: typeof cards[number]) => {
    const a = userAssets(db, me.id).find((x) => x.asset === c.fundingAsset)
    return fmtMoney(a?.amount ?? 0, c.fundingAsset, { hide, compact: true })
  }
  return (
    <div className="space-y-6 fade-up">
      <div className="grid xl:grid-cols-3 gap-6">
        {/* Balance hero */}
        <div className="xl:col-span-2 card overflow-hidden flex flex-col">
          <div className="absolute inset-0 glow-blue opacity-70" />
          <div className="absolute -left-20 top-10 size-72 rounded-full border border-white/[0.04]" />
          <div className="relative pt-7 md:pt-9 flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-center gap-4 md:gap-8 px-6">
              <button onClick={() => setBi((bi + bases.length - 1) % bases.length)} className="text-ink-300 hover:text-white cursor-pointer"><ChevronLeft size={26} /></button>
              <div className="text-center min-w-0">
                <div className="text-[11px] uppercase tracking-[0.2em] text-ink-400">{t('home.total')} · {base}</div>
                <div className="text-[clamp(28px,8.5vw,60px)] font-medium tracking-[-0.03em] leading-tight mt-1 whitespace-nowrap">{fmtMoney(total, base, { hide })}</div>
                <div className="flex items-center justify-center gap-4 text-xs text-ink-300 mt-1">
                  <span>{t('home.fiat')}: <span className="text-brand-300">{fmtMoney(fiatTotal, base, { hide, compact: true })}</span></span>
                  <span>24h: <span className={changePct >= 0 ? 'text-up' : 'text-rose-400'}>{changePct >= 0 ? '+' : ''}{changePct.toFixed(2)}%</span></span>
                </div>
              </div>
              <button onClick={() => setBi((bi + 1) % bases.length)} className="text-ink-300 hover:text-white cursor-pointer"><ChevronRight size={26} /></button>
            </div>
            <WaveChart className="my-6" h={210} independent series={[{ data: series.v, color: '#6fbafc' }, { data: series.out, color: '#d06978' }]} />
            <div className="grid grid-cols-5 gap-2 px-4 md:px-10 pb-6 pt-2 max-w-xl mx-auto">
              {actions.map((a) => {
                const inner = <><span className="icon-bubble size-12 md:size-14 text-brand-300 group-hover:text-white transition">{a.i}</span><span className="text-[11px] md:text-xs text-ink-200 mt-2">{t(a.k)}</span></>
                return a.to ? <Link key={a.k} to={a.to} className="group flex flex-col items-center">{inner}</Link> : <button key={a.k} onClick={a.on} className="group flex flex-col items-center cursor-pointer">{inner}</button>
              })}
            </div>
          </div>
        </div>

        {/* My cards */}
        <div className="card card-pad flex flex-col">
          <div className="text-center text-sm font-bold uppercase tracking-[0.18em] mb-4">{t('home.myCards')}</div>
          <div className="flex gap-3 overflow-x-auto pb-3 -mx-1 px-1">
            <Link to="/app/cards" className="shrink-0 w-12 h-[168px] rounded-[18px] border border-dashed border-white/20 grid place-items-center text-ink-300 hover:text-white"><Plus size={18} /></Link>
            {cards.map((c, i) => <MiniCard key={c.id} card={c} balance={fundingBal(c)} active={i === selCard} onClick={() => setSelCard(i)} />)}
          </div>
          {card ? (
            <>
              <div className="flex items-center justify-between mt-3">
                <div><div className="font-bold text-lg">{t('home.defaultCard')}</div><div className="text-xs text-ink-300">{t('acct.balance')}: {fundingBal(card)}</div></div>
                <Link to="/app/cards" className="text-ink-300 hover:text-white"><MoreHorizontal /></Link>
              </div>
              <div className="mt-4 grid place-items-center"><BankCard card={card} /></div>
              <div className="flex items-center justify-between mt-5 text-sm">
                <span className="text-ink-200">{t('home.cardActive')}</span>
                <Toggle on={card.status === 'active'} disabled={card.status === 'shipping'} onChange={(v) => updateCard(card.id, { status: v ? 'active' : 'frozen' }, me.email)} />
              </div>
            </>
          ) : <Link to="/app/cards" className="flex-1 grid place-items-center rounded-2xl border border-dashed border-white/15 text-sm text-ink-300 py-10"><CreditCard />{t('cards.get')}</Link>}
        </div>
      </div>

      <div className="grid xl:grid-cols-3 gap-6">
        {/* My assets */}
        <div className="card card-pad xl:col-span-2 overflow-hidden">
          <div className="absolute inset-0 glow-rose pointer-events-none" />
          <div className="relative">
            <div className="flex items-center justify-between mb-3"><div className="text-lg font-bold">{t('home.myAssets')}</div><Link to="/app/accounts" className="text-xs text-brand-300 flex items-center">{t('common.seeAll')}<ChevronRight size={14} /></Link></div>
            <AssetRow icon={<PiggyBank size={18} />} title={t('home.fundsBalance')} sub={`${fiatAssets.length} ${t('home.currencies')}`} value={fmtMoney(fiatTotal, base, { hide })} right={<button onClick={() => setDep(true)} className="text-brand-300 cursor-pointer">+{t('home.addFunds')}</button>} />
            <AssetRow icon={<Coins size={18} />} title={t('home.cryptoV')} sub={`${cryptoAssets.length} ${t('home.currencies')}`} value={fmtMoney(cryptoTotal, base, { hide })} right={<span className={cryptoCh >= 0 ? 'text-up' : 'text-rose-400'}>{cryptoCh >= 0 ? '+' : ''}{cryptoCh.toFixed(2)}%</span>} />
            <AssetRow icon={<CreditCard size={18} />} title={t('home.spent30')} sub={`${cards.length} ${t('nav.cards').toLowerCase()}`} value={fmtMoney(spendTotal, 'USD', { hide })} right={<Link to="/app/cards" className="text-brand-300">{t('common.manage')}</Link>} />
            <div className="grid sm:grid-cols-2 gap-1 mt-3 pt-3 border-t border-white/[0.05]">
              {portfolio.slice(0, 8).map((a) => (
                <Link key={a.asset} to={isCrypto(a.asset) ? '/app/crypto' : '/app/accounts'} className="flex items-center gap-3 p-2.5 rounded-2xl hover:bg-white/[0.03]">
                  <AssetIcon a={a.asset} size={34} />
                  <div className="flex-1 min-w-0"><div className="text-sm font-medium">{a.asset === 'DEPIX' ? 'DePix' : a.asset}</div><div className="text-[11px] text-ink-400 truncate">{ASSET_META[a.asset].name}</div></div>
                  <div className="text-right"><div className="text-sm font-medium">{fmtMoney(a.amount, a.asset, { hide })}</div>{a.asset !== base && <div className="text-[11px] text-ink-400">{fmtMoney(a.v, base, { hide })}</div>}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Analytics */}
        <div className="card card-pad">
          <div className="text-lg font-bold mb-4">{t('home.analytics')}</div>
          <div className="grid grid-cols-2 gap-3 mb-5">
            <div className="rounded-2xl glass p-3"><div className="text-[11px] text-ink-300">{t('home.fiat')}</div><div className="font-bold mt-1">{total ? ((fiatTotal / total) * 100).toFixed(0) : 0}%</div></div>
            <div className="rounded-2xl glass p-3"><div className="text-[11px] text-ink-300">{t('home.cryptoV')}</div><div className="font-bold mt-1">{total ? ((cryptoTotal / total) * 100).toFixed(0) : 0}%</div></div>
          </div>
          <div className="flex items-center gap-5">
            <Donut parts={portfolio.slice(0, 7).map((p, i) => ({ v: p.v, c: PALETTE[i] }))} size={128} />
            <div className="space-y-1.5 text-xs flex-1">
              {portfolio.slice(0, 6).map((p, i) => <div key={p.asset} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: PALETTE[i] }} /><span className="flex-1">{p.asset}</span><span className="text-ink-300">{((p.v / (total || 1)) * 100).toFixed(1)}%</span></div>)}
            </div>
          </div>
          {spendTotal > 0 && (
            <div className="mt-6">
              <div className="text-sm font-bold mb-3">{t('home.spending')}</div>
              {Object.entries(spend).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m, v], i) => (
                <div key={m} className="mb-2.5">
                  <div className="flex justify-between text-xs mb-1"><span>{mccName(m)}</span><span className="text-ink-300">{fmtMoney(v, 'USD', { hide })}</span></div>
                  <div className="h-1.5 rounded-full bg-white/[0.05]"><div className="h-full rounded-full" style={{ width: `${(v / spendTotal) * 100}%`, background: PALETTE[i], boxShadow: `0 0 10px ${PALETTE[i]}` }} /></div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid xl:grid-cols-3 gap-6">
        <div className="card card-pad xl:col-span-2">
          <div className="flex items-center justify-between mb-2"><div className="text-lg font-bold">{t('home.recent')}</div><Link to="/app/activity" className="text-xs text-brand-300 flex items-center">{t('common.seeAll')}<ChevronRight size={14} /></Link></div>
          <TxList txs={txs} limit={7} />
        </div>
        <div className="card card-pad">
          <div className="flex items-center justify-between mb-3"><div className="text-lg font-bold">{t('home.markets')}</div><Link to="/app/crypto" className="text-xs text-brand-300">{t('common.seeAll')}</Link></div>
          {(['BTC', 'ETH', 'SOL', 'USDT', 'USDC'] as const).map((a) => {
            const ch = change24h(a, r)
            return (
              <div key={a} className="flex items-center gap-3 py-2.5">
                <AssetIcon a={a} size={34} />
                <div className="flex-1"><div className="text-sm font-medium">{a}</div><div className="text-[11px] text-ink-400">{fmtMoney(convert(1, a, base, r), base)}</div></div>
                <Sparkline data={r.history[a].slice(-40)} w={70} h={26} color={ch >= 0 ? '#6fbafc' : '#d06978'} />
                <div className={`text-xs font-medium w-16 text-right flex items-center justify-end gap-0.5 ${ch >= 0 ? 'text-up' : 'text-rose-400'}`}>{ch >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{ch.toFixed(2)}%</div>
              </div>
            )
          })}
        </div>
      </div>
      <DepositModal open={dep} onClose={() => setDep(false)} />
    </div>
  )
}

function AssetRow({ icon, title, sub, value, right }: { icon: React.ReactNode; title: string; sub: string; value: string; right: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="icon-bubble size-11 text-white">{icon}</span>
      <div className="flex-1 min-w-0"><div className="text-sm font-medium">{title}</div><div className="text-[11px] text-ink-400">{sub}</div></div>
      <div className="text-right"><div className="text-sm font-bold">{value}</div><div className="text-[11px]">{right}</div></div>
    </div>
  )
}
