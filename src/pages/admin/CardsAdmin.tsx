import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, CreditCard, Snowflake, Truck, Ban, Sliders, Search, Landmark, Download } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtMoney, fmtDate } from '../../lib/i18n'
import { PageHeader, Stat, Status, Modal, Field, toast, Tabs } from '../../components/ui'
import { BankCard, CARD_SKINS } from '../../components/BankCard'
import { issueCard, updateCard } from '../../lib/engine'
import { A } from '../../lib/store'
import { convert } from '../../lib/rates'
import { FIATS, type Asset } from '../../lib/assets'
import type { Card } from '../../lib/types'

export default function CardsAdmin() {
  const { t } = useT()
  const { db, can, me } = useStaff()
  const [q, setQ] = useState('')
  const [st, setSt] = useState<'all' | Card['status']>('all')
  const [kind, setKind] = useState<'all' | Card['kind']>('all')
  const [issue, setIssue] = useState(false)
  const [limits, setLimits] = useState<Card | null>(null)
  const users = useMemo(() => Object.fromEntries(db.users.map((u) => [u.id, u])), [db.users])
  const list = db.cards.filter((c) => (st === 'all' || c.status === st) && (kind === 'all' || c.kind === kind) && (!q || `${users[c.userId]?.name} ${users[c.userId]?.email} ${c.pan.slice(-4)} ${c.label}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => b.createdAt - a.createdAt)
  const cnt = (s: Card['status']) => db.cards.filter((c) => c.status === s).length
  const spentToday = db.cards.reduce((s, c) => s + c.spentToday, 0)
  const cardVol30 = db.txs.filter((x) => x.type === 'card' && x.status === 'completed' && x.ts > Date.now() - 30 * 86400000).reduce((s, x) => s + x.usd, 0)
  const schemePayable = Object.entries(db.balances).filter(([k]) => k.startsWith('L:card_scheme:')).map(([k, v]) => ({ a: k.split(':')[2] as Asset, v: -(v[k.split(':')[2] as Asset] ?? 0) })).filter((x) => Math.abs(x.v) > 0.001)
  const issuanceRev = Object.values(db.balances[A.rev('card_issuance')] ?? {}).reduce((s, v) => s + -(v ?? 0), 0)
  const admin = can('*')
  const act = (c: Card, patch: Partial<Card>, msg: string) => { updateCard(c.id, patch, me.email); toast('ok', msg) }
  const exportCsv = () => {
    const rows = [['id', 'holder', 'email', 'brand', 'last4', 'kind', 'form', 'status', 'funding', 'perTxUSD', 'dailyUSD', 'issued'], ...list.map((c) => [c.id, c.holder, users[c.userId]?.email, c.brand, c.pan.slice(-4), c.kind, c.form, c.status, c.fundingAsset, c.limits.perTxUSD, c.limits.dailyUSD, new Date(c.createdAt).toISOString()])]
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' })); a.download = 'veltra-cards.csv'; a.click()
  }
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.cards')} sub={t('adm.cardsSub')} right={<div className="flex gap-2"><button onClick={exportCsv} className="btn-ghost"><Download size={16} />CSV</button>{admin && <button onClick={() => setIssue(true)} className="btn-primary"><Plus size={16} />{t('adm.issueCard')}</button>}</div>} />
      <div className="grid grid-cols-2 xl:grid-cols-5 gap-4 mb-6">
        <Stat label={t('adm.cardsActive')} value={cnt('active')} icon={<CreditCard size={18} />} />
        <Stat label={t('st.frozen')} value={cnt('frozen')} icon={<Snowflake size={18} />} tone="mint" />
        <Stat label={t('adm.toShip')} value={cnt('shipping')} icon={<Truck size={18} />} tone="amber" />
        <Stat label={t('cards.spentToday')} value={fmtMoney(spentToday, 'USD')} sub={`30d: ${fmtMoney(cardVol30, 'USD', { compact: true })}`} icon={<CreditCard size={18} />} />
        <Stat label={t('adm.schemePayable')} value={fmtMoney(schemePayable.reduce((s, x) => s + convert(x.v, x.a, 'USD'), 0), 'USD')} sub={`${t('adm.issuanceRevenue')}: ${fmtMoney(issuanceRev, 'BRL')}`} icon={<Landmark size={18} />} tone="rose" />
      </div>

      <div className="grid xl:grid-cols-4 gap-6">
        <div className="card card-pad xl:col-span-3 overflow-hidden">
          <div className="flex flex-wrap gap-3 mb-4">
            <div className="relative flex-1 min-w-52"><Search size={16} className="absolute left-4 top-4 text-ink-400" /><input className="input pl-10" placeholder={t('adm.searchCards')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <Tabs value={st} onChange={setSt} items={[{ v: 'all', label: t('common.all') }, { v: 'active', label: t('st.active') }, { v: 'frozen', label: t('st.frozen') }, { v: 'shipping', label: t('st.shipping') }, { v: 'cancelled', label: t('st.cancelled') }]} />
            <Tabs value={kind} onChange={setKind} items={[{ v: 'all', label: t('common.allTypes') }, { v: 'debit', label: t('cards.kind.debit') }, { v: 'crypto', label: t('cards.kind.crypto') }]} />
          </div>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>{t('adm.card')}</th><th>{t('acct.holder')}</th><th>{t('cards.type')}</th><th>{t('cards.funding')}</th><th>{t('cards.limits')}</th><th>{t('cards.spentToday')}</th><th>{t('adm.issued')}</th><th>Status</th><th /></tr></thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id}>
                    <td><div className="flex items-center gap-3"><span className="h-7 w-11 rounded-md border border-white/15" style={{ background: CARD_SKINS[c.design].bg }} /><div><div className="font-medium">{c.brand} •••• {c.pan.slice(-4)}</div><div className="text-[11px] text-ink-400">{c.label}</div></div></div></td>
                    <td><Link to={`/admin/users/${c.userId}`} className="hover:text-brand-300"><div>{users[c.userId]?.name}</div><div className="text-[11px] text-ink-400">{users[c.userId]?.email}</div></Link></td>
                    <td className="text-xs">{t('cards.kind.' + c.kind)}<div className="text-ink-400 capitalize">{c.form}</div></td>
                    <td>{c.fundingAsset}</td>
                    <td className="text-xs">{fmtMoney(c.limits.perTxUSD, 'USD', { compact: true })} / {fmtMoney(c.limits.dailyUSD, 'USD', { compact: true })}</td>
                    <td>{fmtMoney(c.spentToday, 'USD')}</td>
                    <td className="text-xs text-ink-300">{fmtDate(c.createdAt, false)}</td>
                    <td><Status s={c.status} /></td>
                    <td>
                      <div className="flex gap-1 justify-end">
                        {c.status === 'shipping' && <button title={t('adm.markDelivered')} onClick={() => act(c, { status: 'active' }, t('adm.cardDelivered'))} className="icon-bubble size-8 cursor-pointer text-amber-300"><Truck size={14} /></button>}
                        {(c.status === 'active' || c.status === 'frozen') && <button title={c.status === 'frozen' ? t('cards.unfreeze') : t('cards.freeze')} onClick={() => act(c, { status: c.status === 'frozen' ? 'active' : 'frozen' }, c.status === 'frozen' ? t('cards.unfrozen') : t('cards.frozen'))} className="icon-bubble size-8 cursor-pointer text-brand-300"><Snowflake size={14} /></button>}
                        {admin && c.status !== 'cancelled' && <button title={t('cards.limits')} onClick={() => setLimits(c)} className="icon-bubble size-8 cursor-pointer text-ink-200"><Sliders size={14} /></button>}
                        {admin && c.status !== 'cancelled' && <button title={t('cards.cancel')} onClick={() => { if (confirm(t('adm.cancelCardConfirm'))) act(c, { status: 'cancelled' }, t('cards.cancelled')) }} className="icon-bubble size-8 cursor-pointer text-rose-400"><Ban size={14} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!list.length && <div className="text-center text-sm text-ink-400 py-10">{t('common.empty')}</div>}
          </div>
        </div>
        <div className="space-y-6">
          <div className="card card-pad">
            <div className="font-bold mb-3">{t('adm.cardProgram')}</div>
            {[['Issuer processor', 'Veltra Issuing (sim.)'], ['VISA BIN', '4532 71xx'], ['Mastercard BIN', '5412 75xx'], ['Tokenization', 'VTS / MDES'], ['3-D Secure', '3DS 2.2 + SCA'], ['PCI DSS', 'Level 1 (sim.)'], ['Physical fee', fmtMoney(db.fees.card.physicalIssueUSD, 'USD')], ['Crypto card FX', `${db.fees.card.cryptoCardPct}%`]].map(([k, v]) => <div key={k} className="flex justify-between py-1.5 text-sm border-b border-white/[0.04] last:border-0"><span className="text-ink-300">{k}</span><span className="font-medium text-right">{v}</span></div>)}
          </div>
          <div className="card card-pad">
            <div className="font-bold mb-3">{t('adm.byDesign')}</div>
            {(Object.keys(CARD_SKINS) as Card['design'][]).map((d) => { const n = db.cards.filter((c) => c.design === d).length; return <div key={d} className="flex items-center gap-3 py-1.5 text-sm"><span className="h-5 w-8 rounded border border-white/15" style={{ background: CARD_SKINS[d].bg }} /><span className="flex-1">{CARD_SKINS[d].label}</span><span className="text-ink-300">{n}</span></div> })}
          </div>
        </div>
      </div>
      {issue && <IssueCardModal onClose={() => setIssue(false)} />}
      {limits && <LimitsModal card={limits} onClose={() => setLimits(null)} />}
    </div>
  )
}

export function IssueCardModal({ onClose, userId }: { onClose: () => void; userId?: string }) {
  const { t } = useT()
  const { db, me } = useStaff()
  const eligible = db.users.filter((u) => (u.role === 'customer' || u.role === 'merchant') && u.status === 'active')
  const [f, setF] = useState({ userId: userId ?? eligible.find((u) => u.kycLevel >= 2)?.id ?? '', kind: 'debit' as Card['kind'], form: 'virtual' as Card['form'], brand: 'VISA' as Card['brand'], design: 'aurora' as Card['design'], fundingAsset: 'BRL' as Asset, label: '', perTxUSD: 5000, dailyUSD: 10000, atmUSD: 1000 })
  const u = db.users.find((x) => x.id === f.userId)
  const funding: Asset[] = f.kind === 'crypto' ? ['USDT', 'USDC', 'BTC', 'ETH', 'DEPIX'] : [...FIATS]
  const submit = () => {
    try {
      const c = issueCard(f.userId, { kind: f.kind, form: f.form, brand: f.brand, design: f.design, fundingAsset: f.fundingAsset, label: f.label || undefined, limits: { perTxUSD: f.perTxUSD, dailyUSD: f.dailyUSD, atmUSD: f.atmUSD }, actor: me.email })
      toast('ok', t('cards.issued'), `${c.brand} •••• ${c.pan.slice(-4)} · ${u?.name}`)
      onClose()
    } catch (e: any) { toast('err', t('err.' + e.message) !== 'err.' + e.message ? t('err.' + e.message) : e.message) }
  }
  return (
    <Modal open onClose={onClose} title={t('adm.issueCard')} wide>
      <div className="grid md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <Field label={t('adm.customer')} hint={u && u.kycLevel < 2 ? <span className="text-amber-300">{t('err.KYC_LEVEL_2_REQUIRED')}</span> : u ? `KYC L${u.kycLevel} · ${u.country} · ${u.tier}` : undefined}>
            <select className="input" value={f.userId} disabled={!!userId} onChange={(e) => setF({ ...f, userId: e.target.value })}>{eligible.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.email} · L{x.kycLevel}</option>)}</select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('cards.type')}><select className="input" value={f.kind} onChange={(e) => { const k = e.target.value as Card['kind']; setF({ ...f, kind: k, fundingAsset: k === 'crypto' ? 'USDT' : 'BRL' }) }}><option value="debit">{t('cards.kind.debit')}</option><option value="crypto">{t('cards.kind.crypto')}</option></select></Field>
            <Field label={t('cards.form')}><select className="input" value={f.form} onChange={(e) => setF({ ...f, form: e.target.value as Card['form'] })}><option value="virtual">{t('cards.virtual')}</option><option value="physical">{t('cards.physical')}</option><option value="disposable">{t('cards.disposable')}</option></select></Field>
            <Field label={t('cards.network')}><select className="input" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value as Card['brand'] })}><option>VISA</option><option>MASTERCARD</option></select></Field>
            <Field label={t('cards.funding')}><select className="input" value={f.fundingAsset} onChange={(e) => setF({ ...f, fundingAsset: e.target.value as Asset })}>{funding.map((a) => <option key={a}>{a}</option>)}</select></Field>
          </div>
          <Field label={t('cards.label')}><input className="input" value={f.label} placeholder={t('cards.labelPh')} onChange={(e) => setF({ ...f, label: e.target.value })} /></Field>
          <div className="grid grid-cols-3 gap-3">
            {(['perTxUSD', 'dailyUSD', 'atmUSD'] as const).map((k) => <Field key={k} label={t('cards.lim.' + k)}><input type="number" className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: +e.target.value })} /></Field>)}
          </div>
        </div>
        <div>
          <div className="label">{t('cards.design')}</div>
          <div className="flex gap-2 mb-5">{(Object.keys(CARD_SKINS) as Card['design'][]).map((d) => <button key={d} onClick={() => setF({ ...f, design: d })} className={`h-10 flex-1 rounded-xl border-2 text-[10px] font-bold cursor-pointer ${f.design === d ? 'border-white' : 'border-transparent'}`} style={{ background: CARD_SKINS[d].bg }}>{CARD_SKINS[d].label}</button>)}</div>
          <div className="grid place-items-center"><BankCard card={{ design: f.design, brand: f.brand, pan: f.brand === 'VISA' ? '4532710000000000' : '5412750000000000', exp: '••/••', cvv: '', holder: (u?.name ?? '').toUpperCase(), kind: f.kind, status: 'active', form: f.form, label: f.label || (f.kind === 'crypto' ? 'Crypto Card' : 'Debit Card') }} /></div>
          <div className="text-xs text-ink-400 mt-4">{t('adm.issueInfo')}</div>
          <button disabled={!u || u.kycLevel < 2} onClick={submit} className="btn-primary w-full mt-4 h-12"><CreditCard size={16} />{t('cards.issue')}</button>
        </div>
      </div>
    </Modal>
  )
}

function LimitsModal({ card, onClose }: { card: Card; onClose: () => void }) {
  const { t } = useT()
  const { me } = useStaff()
  const [l, setL] = useState(card.limits)
  return (
    <Modal open onClose={onClose} title={`${t('cards.limits')} · •••• ${card.pan.slice(-4)}`}>
      <div className="space-y-3">
        {(['perTxUSD', 'dailyUSD', 'atmUSD'] as const).map((k) => <Field key={k} label={`${t('cards.lim.' + k)} (USD)`}><input type="number" className="input" value={l[k]} onChange={(e) => setL({ ...l, [k]: +e.target.value })} /></Field>)}
        <button onClick={() => { updateCard(card.id, { limits: l }, me.email); toast('ok', t('adm.updated')); onClose() }} className="btn-primary w-full">{t('common.save')}</button>
      </div>
    </Modal>
  )
}
