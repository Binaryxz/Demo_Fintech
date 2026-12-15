import type React from 'react'
import { useMemo, useState } from 'react'
import { Snowflake, Eye, Plus, Trash2, ShoppingBag, Truck, Sun, Globe2, Wifi, Banknote, Dice5, CreditCard, ArrowDownToLine, ShieldCheck, Smartphone, Store, ExternalLink } from 'lucide-react'
import { useMe } from './AppLayout'
import { fmtMoney, useT } from '../../lib/i18n'
import { PageHeader, Toggle, Modal, Field, toast, useStepUp, Row, Status } from '../../components/ui'
import { BankCard, CARD_SKINS, MiniCard } from '../../components/BankCard'
import { custBal } from '../../lib/store'
import { convert } from '../../lib/rates'
import { cardBalance, cardPurchase, createCharge, issueCard, topUpCard, updateCard, MERCHANTS } from '../../lib/engine'
import { TxList } from '../../components/Tx'
import type { Card } from '../../lib/types'
import { FIATS, type Asset } from '../../lib/assets'

const STABLES: Asset[] = ['USDT', 'USDC', 'DEPIX']

export default function Cards() {
  const { t } = useT()
  const { me, db } = useMe()
  const cards = db.cards.filter((c) => c.userId === me.id && c.status !== 'cancelled')
  const [selId, setSelId] = useState<string | undefined>(cards[0]?.id)
  const card = cards.find((c) => c.id === selId) ?? cards[0]
  const [reveal, setReveal] = useState(false)
  const [newOpen, setNewOpen] = useState(false)
  const [buyOpen, setBuyOpen] = useState(false)
  const [topOpen, setTopOpen] = useState(false)
  const step = useStepUp()
  const txs = useMemo(() => db.txs.filter((x) => x.cardId === card?.id), [db.txs, card?.id])
  const set = (p: Partial<Card>) => card && updateCard(card.id, p, me.email)
  const ctrl: { k: keyof Card['controls']; i: React.ReactElement }[] = [
    { k: 'online', i: <Globe2 size={16} /> }, { k: 'contactless', i: <Wifi size={16} /> }, { k: 'atm', i: <Banknote size={16} /> },
    { k: 'abroad', i: <Sun size={16} /> }, { k: 'magstripe', i: <CreditCard size={16} /> }, { k: 'gambling', i: <Dice5 size={16} /> },
  ]
  return (
    <div className="fade-up">
      <PageHeader title={t('nav.cards')} sub={t('cards.sub')} right={<button onClick={() => setNewOpen(true)} className="btn-primary"><Plus size={16} />{t('cards.new')}</button>} />
      {cards.length === 0 ? (
        <div className="card card-pad text-center py-16"><CreditCard size={40} className="mx-auto text-ink-400" /><div className="mt-3 text-ink-300">{t('cards.none')}</div><button onClick={() => setNewOpen(true)} className="btn-primary mt-5">{t('cards.get')}</button></div>
      ) : (
        <div className="grid xl:grid-cols-5 gap-6">
          <div className="xl:col-span-2 space-y-5">
            <div className="card card-pad"><div className="text-center text-sm font-bold uppercase tracking-[0.18em] mb-4">{t('home.myCards')}</div><div className="flex gap-3 overflow-x-auto pb-2 pt-1">{<button onClick={() => setNewOpen(true)} className="shrink-0 w-12 h-[168px] rounded-[18px] border border-dashed border-white/20 grid place-items-center text-ink-300 hover:text-white cursor-pointer"><Plus size={18} /></button>}{cards.map((c) => <MiniCard key={c.id} card={c} active={c.id === card.id} balance={c.prepaid ? fmtMoney(cardBalance(db, c.id), 'USD', { compact: true }) : fmtMoney(custBal(db, me.id, c.fundingAsset), c.fundingAsset, { compact: true })} onClick={() => { setSelId(c.id); setReveal(false) }} />)}</div></div>
            <div className="grid place-items-center"><BankCard card={card} reveal={reveal} /></div>
            <div className="grid grid-cols-4 gap-2">
              <button onClick={() => reveal ? setReveal(false) : step.ask(() => { setReveal(true); setTimeout(() => setReveal(false), 30000) })} className="card p-3 flex flex-col items-center gap-1.5 text-[11px] font-semibold cursor-pointer hover:border-brand-500/40"><Eye size={18} />{reveal ? t('cards.hide') : t('cards.show')}</button>
              <button onClick={() => { set({ status: card.status === 'frozen' ? 'active' : 'frozen' }); toast('ok', card.status === 'frozen' ? t('cards.unfrozen') : t('cards.frozen')) }} disabled={card.status === 'shipping'} className="card p-3 flex flex-col items-center gap-1.5 text-[11px] font-semibold cursor-pointer hover:border-brand-500/40 disabled:opacity-40"><Snowflake size={18} className={card.status === 'frozen' ? 'text-sky-300' : ''} />{card.status === 'frozen' ? t('cards.unfreeze') : t('cards.freeze')}</button>
              <button onClick={() => setBuyOpen(true)} className="card p-3 flex flex-col items-center gap-1.5 text-[11px] font-semibold cursor-pointer hover:border-brand-500/40"><ShoppingBag size={18} />{t('cards.simulate')}</button>
              <button onClick={() => step.ask(() => { set({ status: 'cancelled' }); setSelId(undefined); toast('ok', t('cards.cancelled')) })} className="card p-3 flex flex-col items-center gap-1.5 text-[11px] font-semibold text-rose-300 cursor-pointer hover:border-rose-500/40"><Trash2 size={18} />{t('cards.cancel')}</button>
            </div>
            <PosTestLink cardId={card.id} />
            {card.status === 'shipping' && (
              <div className="card card-pad">
                <div className="flex items-center gap-2 font-semibold"><Truck size={18} className="text-brand-300" />{t('cards.shipping')}</div>
                <div className="flex gap-1 mt-4">{[1, 1, 1, 0].map((x, i) => <div key={i} className={`h-1.5 flex-1 rounded-full ${x ? 'bg-mint-400' : 'bg-ink-600'}`} />)}</div>
                <div className="text-xs text-ink-400 mt-2">{t('cards.shippingSub')}</div>
                <button onClick={() => step.ask(() => { set({ status: 'active' }); toast('ok', t('cards.activated')) })} className="btn-mint w-full mt-4">{t('cards.activate')}</button>
              </div>
            )}
            <div className="card card-pad">
              <Row k={t('cards.type')} v={<span className="capitalize">{card.kind} · {card.form} · {card.brand}</span>} />
              {card.prepaid ? <Row k={t('cards.balance')} v={<b>{fmtMoney(cardBalance(db, card.id), 'USD')}</b>} /> : <Row k={t('cards.funding')} v={card.kind === 'crypto' ? (
                <select value={card.fundingAsset} onChange={(e) => set({ fundingAsset: e.target.value as Asset })} className="bg-ink-700 rounded-lg px-2 py-1 text-xs">{STABLES.map((c) => <option key={c}>{c}</option>)}</select>
              ) : <span>{t('cards.autoFx')} ({card.fundingAsset})</span>} />}
              <Row k="Status" v={<Status s={card.status} />} />
              <Row k={t('cards.spentToday')} v={fmtMoney(card.spentToday, 'USD')} />
              {card.kind === 'crypto' && <div className="text-[11px] text-ink-400 mt-2">{t('cards.cryptoInfo', { p: db.fees.card.cryptoCardPct })}</div>}
            </div>
          </div>
          <div className="xl:col-span-3 space-y-6">
            {card.prepaid && (
              <div className="card card-pad">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div><div className="text-xs text-ink-400">{t('cards.balance')}</div><div className="text-3xl font-bold mt-1">{fmtMoney(cardBalance(db, card.id), 'USD')}</div></div>
                  <button onClick={() => setTopOpen(true)} disabled={card.status === 'cancelled'} className="btn-primary"><ArrowDownToLine size={16} />{t('cards.topup')}</button>
                </div>
                <div className="grid sm:grid-cols-3 gap-2 mt-5">
                  {(['applePay', 'googlePay'] as const).map((w) => (
                    <div key={w} className="flex items-center justify-between rounded-2xl bg-ink-900 px-4 py-3">
                      <span className="flex items-center gap-2.5 text-sm"><Smartphone size={16} />{t('cards.' + w)}</span>
                      <Toggle on={!!card.wallets?.[w]} onChange={(v) => { set({ wallets: { applePay: !!card.wallets?.applePay, googlePay: !!card.wallets?.googlePay, [w]: v } }); toast('ok', t(v ? 'cards.walletOn' : 'cards.walletOff', { w: t('cards.' + w) })) }} />
                    </div>
                  ))}
                  <div className="flex items-center justify-between rounded-2xl bg-ink-900 px-4 py-3" title={t('cards.threeDSd')}>
                    <span className="flex items-center gap-2.5 text-sm"><ShieldCheck size={16} />{t('cards.threeDS')}</span>
                    <Toggle on={card.threeDS !== false} onChange={(v) => step.ask(() => set({ threeDS: v }))} />
                  </div>
                </div>
                <div className="text-[11px] text-ink-400 mt-2">{t('cards.threeDSd')}</div>
                <div className="mt-5 pt-4 border-t border-white/5">
                  <div className="text-sm font-semibold mb-2">{t('cards.feeSchedule')}</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                    {[[t('cards.fee.issue'), `US$ ${db.fees.card.cryptoIssueUSD}`], [t('cards.fee.topup'), `${db.fees.card.topUpPct}%`], [t('cards.fee.monthly'), `US$ ${db.fees.card.monthlyUSD}`], [t('cards.fee.usage'), `${db.fees.card.cryptoCardPct}%`]].map(([k, v]) => (
                      <div key={k} className="rounded-2xl bg-ink-900 px-3 py-3"><div className="text-[11px] text-ink-400">{k}</div><div className="font-bold mt-0.5">{v}</div></div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div className="card card-pad">
              <div className="font-bold mb-4">{t('cards.security')}</div>
              <div className="grid sm:grid-cols-2 gap-2">
                {ctrl.map((c) => (
                  <div key={c.k} className="flex items-center justify-between rounded-2xl bg-ink-900 px-4 py-3">
                    <span className="flex items-center gap-2.5 text-sm">{c.i}{t('cards.ctrl.' + c.k)}</span>
                    <Toggle on={card.controls[c.k]} onChange={(v) => set({ controls: { ...card.controls, [c.k]: v } })} />
                  </div>
                ))}
              </div>
            </div>
            <div className="card card-pad">
              <div className="font-bold mb-4">{t('cards.limits')}</div>
              {(['perTxUSD', 'dailyUSD', 'atmUSD'] as const).map((k) => (
                <div key={k} className="mb-4">
                  <div className="flex justify-between text-sm mb-2"><span className="text-ink-300">{t('cards.lim.' + k)}</span><b>{fmtMoney(card.limits[k], 'USD')}</b></div>
                  <input type="range" min={0} max={k === 'atmUSD' ? 5000 : 25000} step={50} value={card.limits[k]} onChange={(e) => set({ limits: { ...card.limits, [k]: +e.target.value } })} className="w-full accent-brand-500" />
                </div>
              ))}
            </div>
            <div className="card card-pad"><div className="font-bold mb-2">{t('cards.txs')}</div><TxList txs={txs} limit={10} /></div>
          </div>
        </div>
      )}
      <NewCard open={newOpen} onClose={() => setNewOpen(false)} onCreated={(id) => setSelId(id)} />
      {card && <SimPurchase open={buyOpen} onClose={() => setBuyOpen(false)} card={card} />}
      {card?.prepaid && <TopUp open={topOpen} onClose={() => setTopOpen(false)} card={card} />}
      {step.el}
    </div>
  )
}

function NewCard({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const { t } = useT()
  const { me, db } = useMe()
  const [f, setF] = useState<{ kind: Card['kind']; form: Card['form']; brand: Card['brand']; design: Card['design']; fundingAsset: Asset; label: string }>({ kind: 'debit', form: 'virtual', brand: 'VISA', design: 'aurora', fundingAsset: 'BRL', label: '' })
  const create = () => {
    try {
      const c = issueCard(me.id, { ...f, label: f.label || undefined })
      toast('ok', t('cards.issued'), `•••• ${c.pan.slice(-4)}`)
      onCreated(c.id)
      onClose()
    } catch (e: any) { toast('err', t('err.' + e.message)) }
  }
  const designs: Card['design'][] = me.tier === 'metal' ? ['aurora', 'midnight', 'mint', 'metal', 'gold'] : ['aurora', 'midnight', 'mint']
  return (
    <Modal open={open} onClose={onClose} title={t('cards.new')} wide>
      <div className="grid md:grid-cols-2 gap-6">
        <div className="grid place-items-center"><BankCard card={{ ...f, pan: '0000000000000000', exp: '••/••', cvv: '', holder: me.name.toUpperCase(), status: 'active' }} /></div>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">{(['debit', 'crypto'] as const).map((k) => <button key={k} onClick={() => setF({ ...f, kind: k, fundingAsset: k === 'crypto' ? 'USDT' : 'BRL', design: k === 'crypto' ? 'mint' : 'aurora' })} className={`rounded-2xl border p-3 text-left text-sm font-semibold cursor-pointer ${f.kind === k ? 'border-brand-500 bg-brand-500/10' : 'border-white/10'}`}>{t('cards.kind.' + k)}<div className="text-[11px] font-normal text-ink-400 mt-1">{t('cards.kind.' + k + '.d')}</div></button>)}</div>
          <Field label={t('cards.form')}><select className="input" value={f.form} onChange={(e) => setF({ ...f, form: e.target.value as any })}><option value="virtual">{t('cards.virtual')}</option><option value="physical">{t('cards.physical')} (+USD {db.fees.card.physicalIssueUSD})</option><option value="disposable">{t('cards.disposable')}</option></select></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('cards.network')}><select className="input" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value as any })}><option>VISA</option><option>MASTERCARD</option></select></Field>
            <Field label={t('cards.funding')}><select className="input" value={f.fundingAsset} onChange={(e) => setF({ ...f, fundingAsset: e.target.value as Asset })}>{(f.kind === 'crypto' ? STABLES : FIATS).map((a) => <option key={a}>{a}</option>)}</select></Field>
          </div>
          <div><div className="label">{t('cards.design')}</div><div className="flex gap-2">{designs.map((d) => <button key={d} onClick={() => setF({ ...f, design: d })} className={`h-9 flex-1 rounded-xl border-2 capitalize text-[10px] font-bold cursor-pointer ${f.design === d ? 'border-white' : 'border-transparent'}`} style={{ background: CARD_SKINS[d].bg }}>{CARD_SKINS[d].label}</button>)}</div></div>
          <Field label={t('cards.label')}><input className="input" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder={t('cards.labelPh')} /></Field>
          {f.kind === 'crypto' && <div className="text-xs text-ink-300 rounded-2xl bg-ink-900 px-4 py-3">{t('cards.instant')}<br />{t('cards.issueFee', { v: db.fees.card.cryptoIssueUSD, a: f.fundingAsset })}</div>}
          <button onClick={create} className="btn-primary w-full h-12">{t('cards.issue')}</button>
          {me.kycLevel < 2 && <div className="text-xs text-amber-300">{t('err.KYC_LEVEL_2_REQUIRED')}</div>}
        </div>
      </div>
    </Modal>
  )
}

function SimPurchase({ open, onClose, card }: { open: boolean; onClose: () => void; card: Card }) {
  const { t } = useT()
  const [m, setM] = useState(0)
  const [amount, setAmount] = useState('49.90')
  const [res, setRes] = useState<{ ok: boolean; text: string; sub?: string } | null>(null)
  const merchant = MERCHANTS[m]
  const run = () => {
    try {
      const tx = cardPurchase(card.id, merchant as any, +amount)
      if (tx.status === 'completed') setRes({ ok: true, text: t('cards.approved'), sub: `${fmtMoney(+amount, merchant.ccy as Asset)} · ${t('cards.charged')} ${fmtMoney(tx.amount, tx.asset)}` })
      else setRes({ ok: false, text: t('cards.declined'), sub: t('pay.result.' + tx.status) + (tx.risk.rules.length ? ' · ' + tx.risk.rules.join(', ') : '') })
    } catch (e: any) { setRes({ ok: false, text: t('cards.declined'), sub: e.reasons?.join(', ') ?? t('err.' + e.message) }) }
  }
  return (
    <Modal open={open} onClose={() => { setRes(null); onClose() }} title={t('cards.simulate')}>
      <div className="space-y-4">
        <Field label={t('cards.merchant')}><select className="input" value={m} onChange={(e) => { setM(+e.target.value); setRes(null) }}>{MERCHANTS.map((x, i) => <option key={x.name} value={i}>{x.name} · {x.ccy} · MCC {x.mcc}{x.online ? ' · online' : ''}</option>)}</select></Field>
        <Field label={`${t('common.amount')} (${merchant.ccy})`}><input className="input text-lg font-bold" value={amount} onChange={(e) => { setAmount(e.target.value.replace(',', '.')); setRes(null) }} /></Field>
        <div className="text-xs text-ink-400">{t('cards.simInfo')}</div>
        {res && <div className={`rounded-2xl p-4 text-center ${res.ok ? 'bg-mint-500/10 text-mint-300' : 'bg-rose-500/10 text-rose-200'}`}><div className="font-bold text-lg">{res.ok ? '✓' : '✕'} {res.text}</div>{res.sub && <div className="text-xs mt-1 opacity-80">{res.sub}</div>}</div>}
        <button onClick={run} className="btn-primary w-full h-12">{t('cards.authorize')}</button>
      </div>
    </Modal>
  )
}

function TopUp({ open, onClose, card }: { open: boolean; onClose: () => void; card: Card }) {
  const { t } = useT()
  const { me, db } = useMe()
  const [asset, setAsset] = useState<Asset>('USDT')
  const [amount, setAmount] = useState('100')
  const step = useStepUp()
  const amt = +amount || 0
  const bal = custBal(db, me.id, asset)
  const fee = (amt * db.fees.card.topUpPct) / 100
  const out = convert(amt - fee, asset, 'USD')
  const ok = amt > 0 && amt <= bal
  const go = () => step.ask(() => {
    try {
      const tx = topUpCard(card.id, asset, amt)
      toast(tx.status === 'completed' ? 'ok' : 'info', tx.status === 'completed' ? t('cards.topped') : t('pay.result.' + tx.status), fmtMoney(tx.toAmount ?? out, 'USD'))
      onClose()
    } catch (e: any) { toast('err', t('err.' + e.message), e.reasons?.join(', ')) }
  })
  return (
    <Modal open={open} onClose={onClose} title={t('cards.topupT')}>
      <div className="space-y-4">
        <Field label={t('cards.topupFrom')} hint={t('cards.available', { v: fmtMoney(bal, asset) })}><select className="input" value={asset} onChange={(e) => setAsset(e.target.value as Asset)}>{STABLES.map((a) => <option key={a} value={a}>{a === 'DEPIX' ? 'DePix' : a}</option>)}</select></Field>
        <Field label={t('common.amount')}><input className="input text-lg font-bold" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.'))} /></Field>
        <div className="rounded-2xl bg-ink-900 px-4 py-3">
          <Row k={t('cards.topupFee', { p: db.fees.card.topUpPct })} v={fmtMoney(fee, asset)} />
          <Row k={t('cards.youGet')} v={fmtMoney(Math.max(0, out), 'USD')} strong />
        </div>
        <button onClick={go} disabled={!ok} className="btn-primary w-full h-12">{t('cards.topup')}</button>
      </div>
      {step.el}
    </Modal>
  )
}

/** Opens a hosted payment page (simulated store POS) to pay with this card on debit or credit. */
function PosTestLink({ cardId }: { cardId: string }) {
  const { t } = useT()
  const { db } = useMe()
  const m = db.merchants.find((x) => x.status === 'active')
  if (!m) return null
  const open = () => {
    try {
      const c = createCharge(m.id, m.terminals[0]?.id ?? 'web', 49.9, 'LINK', { description: t('cards.testPosDesc') })
      window.open(`${location.origin}${location.pathname}#/pay/${c.id}?c=${cardId}`, '_blank')
    } catch (e: any) { toast('err', t('err.' + e.message)) }
  }
  return (
    <button onClick={open} className="card p-4 w-full flex items-center gap-3 text-left cursor-pointer hover:border-brand-500/40">
      <span className="grid place-items-center size-10 rounded-xl bg-brand-500/15 text-brand-300"><Store size={18} /></span>
      <span className="flex-1 min-w-0"><span className="block text-sm font-semibold">{t('cards.testPos')}</span><span className="block text-[11px] text-ink-400">{t('cards.testPosD', { m: m.name })}</span></span>
      <ExternalLink size={16} className="text-ink-400" />
    </button>
  )
}
