import { useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Plus, Download, Landmark, Loader2, Check, ArrowLeft } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMe } from './AppLayout'
import { custBal, heldBal, userAssets, mutate, audit, A, postJournal } from '../../lib/store'
import { useRates, convert } from '../../lib/rates'
import { fmtMoney, useT, fmtDate } from '../../lib/i18n'
import { usePrefs } from '../../lib/prefs'
import { AssetIcon, Modal, PageHeader, Row, Copy, Field, toast, Tabs } from '../../components/ui'
import { TxList } from '../../components/Tx'
import { ASSET_META, CRYPTOS, FIATS, NETWORKS, isCrypto, type Asset, type Fiat, type Crypto } from '../../lib/assets'
import { deposit, pixPayload } from '../../lib/engine'
import { sha256 } from '../../lib/crypto'
import type { User } from '../../lib/types'

export function accountDetails(u: User, a: Fiat) {
  const h = sha256(u.id + a)
  const num = (n: number, off = 0) => Array.from({ length: n }, (_, i) => parseInt(h[(i + off) % 64], 16) % 10).join('')
  switch (a) {
    case 'BRL': return { 'acct.bank': '999 — Veltra IP S.A.', 'acct.branch': '0001', 'acct.number': `${num(8)}-${num(1, 9)}`, 'acct.rails': 'PIX · TED · Boleto' }
    case 'EUR': return { IBAN: `LT${num(2)} 3250 0${num(3)} ${num(4, 5)} ${num(4, 9)}`, BIC: 'VLTRLT2XXXX', 'acct.rails': 'SEPA · SEPA Instant' }
    case 'GBP': return { 'Sort code': `04-00-${num(2)}`, 'acct.number': num(8), 'acct.rails': 'Faster Payments · BACS' }
    case 'USD': return { 'Routing (ABA)': '084106768', 'acct.number': num(10), 'acct.rails': 'ACH · Fedwire · SWIFT' }
    case 'MXN': return { CLABE: `646180${num(12)}`, 'acct.rails': 'SPEI' }
    default: return { IBAN: `GB${num(2)} VLTR 0400 ${num(4)} ${num(6, 4)}`, 'SWIFT/BIC': 'VLTRGB2LXXX', 'acct.rails': 'SWIFT' }
  }
}

export default function Accounts() {
  const { t } = useT()
  const { me, db } = useMe()
  const r = useRates()
  const { hide } = usePrefs()
  const [sel, setSel] = useState<Asset>('BRL')
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  const assets = useMemo(() => userAssets(db, me.id), [db, me.id])
  const fiats = assets.filter((a) => !isCrypto(a.asset))
  const bal = custBal(db, me.id, sel)
  const held = heldBal(db, me.id, sel)
  const txs = useMemo(() => db.txs.filter((x) => x.userId === me.id && (x.asset === sel || x.toAsset === sel)), [db.txs, me.id, sel])
  const statement = () => {
    const rows = [['date', 'id', 'type', 'description', 'amount', 'asset', 'fee', 'status'], ...txs.map((x) => [new Date(x.ts).toISOString(), x.id, x.type, `"${x.description}"`, x.amount, x.asset, x.fee, x.status])]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([rows.map((x) => x.join(',')).join('\n')], { type: 'text/csv' }))
    a.download = `veltra-statement-${sel}.csv`
    a.click()
  }
  const openAccount = (a: Fiat) => {
    mutate((d) => { postJournal(d, 'open', `Open ${a} account`, [{ acct: A.cust(me.id, a), asset: a, dr: 0, cr: 0 }]); d.balances[A.cust(me.id, a)] = { [a]: 0 }; audit(d, me.email, 'ACCOUNT_OPENED', me.id, a) })
    setSel(a)
    setOpen(false)
    toast('ok', t('acct.opened', { c: a }))
  }
  return (
    <div className="fade-up">
      <PageHeader title={t('nav.accounts')} sub={t('acct.sub')} right={<div className="flex gap-2"><button onClick={() => setOpen(true)} className="btn-ghost"><Plus size={16} />{t('acct.new')}</button><button onClick={() => nav(`/app/add?asset=${sel}`)} className="btn-primary"><Download size={16} />{t('act.add')}</button></div>} />
      <div className="flex gap-3 overflow-x-auto pb-2 mb-6">
        {fiats.map((a) => (
          <button key={a.asset} onClick={() => setSel(a.asset)} className={`shrink-0 w-52 text-left rounded-3xl p-4 border transition cursor-pointer ${sel === a.asset ? 'border-brand-500 bg-brand-500/10' : 'border-white/5 bg-ink-800'}`}>
            <div className="flex items-center gap-2"><AssetIcon a={a.asset} size={28} /><span className="text-sm font-semibold">{a.asset}</span></div>
            <div className="text-xl font-bold mt-3">{fmtMoney(a.amount, a.asset, { hide })}</div>
            <div className="text-[11px] text-ink-400">{ASSET_META[a.asset].name}</div>
          </button>
        ))}
      </div>
      <div className="grid xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 card card-pad">
          <div className="flex items-start justify-between flex-wrap gap-3 mb-4">
            <div>
              <div className="text-xs text-ink-400">{t('acct.balance')} {sel}</div>
              <div className="text-4xl font-extrabold tracking-tight">{fmtMoney(bal, sel, { hide })}</div>
              {held > 0 && <div className="text-xs text-amber-300 mt-1">{t('acct.held')}: {fmtMoney(held, sel, { hide })}</div>}
              {sel !== 'USD' && <div className="text-xs text-ink-400 mt-1">≈ {fmtMoney(convert(bal, sel, 'USD', r), 'USD', { hide })}</div>}
            </div>
            <button onClick={statement} className="btn-ghost btn-sm"><Download size={14} />{t('acct.statement')}</button>
          </div>
          <TxList txs={txs} />
        </div>
        {!isCrypto(sel) && (
          <div className="card card-pad h-fit">
            <div className="flex items-center gap-2 font-bold mb-3"><Landmark size={18} className="text-brand-300" />{t('acct.details')}</div>
            {Object.entries(accountDetails(me, sel as Fiat)).map(([k, v]) => <Row key={k} k={k.startsWith('acct.') ? t(k) : k} v={<span className="font-mono text-xs">{v} {k !== 'acct.rails' && <Copy text={v} />}</span>} />)}
            <Row k={t('acct.holder')} v={me.businessName ?? me.name} />
            {sel === 'BRL' && me.pixKeys.length > 0 && (
              <div className="mt-4 pt-4 border-t border-white/5">
                <div className="text-xs font-semibold text-ink-300 mb-2">{t('acct.pixKeys')}</div>
                {me.pixKeys.map((k) => <div key={k.value} className="flex justify-between text-xs py-1"><span className="text-ink-400 uppercase">{k.type}</span><span className="font-mono truncate max-w-[60%]">{k.value}</span></div>)}
              </div>
            )}
            <div className="text-[11px] text-ink-400 mt-4">{t('acct.fscs')}</div>
          </div>
        )}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title={t('acct.new')}>
        <div className="grid grid-cols-2 gap-2">
          {FIATS.filter((f) => !fiats.some((x) => x.asset === f)).map((f) => (
            <button key={f} onClick={() => openAccount(f)} className="flex items-center gap-3 rounded-2xl border border-white/5 bg-ink-900 hover:border-brand-500 p-3 cursor-pointer"><AssetIcon a={f} size={30} /><div className="text-left"><div className="text-sm font-semibold">{f}</div><div className="text-[10px] text-ink-400">{ASSET_META[f].name}</div></div></button>
          ))}
        </div>
      </Modal>
    </div>
  )
}

export function AddMoney() {
  const { t } = useT()
  const { me } = useMe()
  const nav = useNavigate()
  const [qs] = useSearchParams()
  const initial = (qs.get('asset') as Asset) || 'BRL'
  const [mode, setMode] = useState<'fiat' | 'crypto'>(isCrypto(initial) ? 'crypto' : 'fiat')
  const [asset, setAsset] = useState<Asset>(isCrypto(initial) ? 'BRL' : initial)
  const [crypto, setCrypto] = useState<Crypto>(isCrypto(initial) ? initial : 'USDT')
  const [network, setNetwork] = useState(NETWORKS[isCrypto(initial) ? initial : 'USDT'][0])
  const [amount, setAmount] = useState('500')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const rail = asset === 'BRL' ? 'PIX' : asset === 'EUR' ? 'SEPA' : asset === 'GBP' ? 'FPS' : asset === 'USD' ? 'ACH' : asset === 'MXN' ? 'SPEI' : asset === 'COP' ? 'PSE' : 'SWIFT'
  const amt = +amount || 0
  const addr = useMemo(() => {
    const h = sha256(me.id + crypto + network)
    return network.startsWith('Tron') ? 'T' + h.slice(0, 33).replace(/[0lIO]/g, 'x') : network === 'Bitcoin' ? 'bc1q' + h.slice(0, 38) : network === 'Lightning' ? 'lnbc1' + h.slice(0, 50) : network === 'Solana' ? h.slice(0, 44).replace(/[0lIO]/g, 'z') : network === 'Liquid Network' ? 'lq1qq' + h.slice(0, 50) : network === 'Stellar' ? 'G' + (h + h).slice(0, 55).toUpperCase().replace(/[^A-Z2-7]/g, 'Q') : '0x' + h.slice(0, 40)
  }, [me.id, crypto, network])
  const simulate = async () => {
    setBusy(true)
    await new Promise((r) => setTimeout(r, 1400))
    try {
      const tx = mode === 'fiat' ? deposit(me.id, asset, amt, rail, `${me.name} — external bank`) : deposit(me.id, crypto, amt, 'ONCHAIN', 'External wallet', undefined, { network })
      setDone(true)
      toast(tx.status === 'completed' ? 'ok' : 'info', tx.status === 'completed' ? t('dep.received') : t('dep.held'), fmtMoney(amt, mode === 'fiat' ? asset : crypto))
    } catch (e: any) { toast('err', t('err.' + e.message), e.reasons?.join(', ')) } finally { setBusy(false) }
  }
  const cur = mode === 'fiat' ? asset : crypto
  return (
    <div className="fade-up max-w-5xl">
      <button onClick={() => nav(-1)} className="flex items-center gap-2 text-sm text-ink-300 hover:text-white mb-4 cursor-pointer"><ArrowLeft size={16} />{t('common.back')}</button>
      <PageHeader title={t('act.add')} sub={t('dep.pageSub')} right={<Tabs value={mode} onChange={(v) => { setMode(v); setDone(false) }} items={[{ v: 'fiat', label: t('dep.fiat') }, { v: 'crypto', label: t('dep.crypto') }]} />} />
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="card card-pad space-y-4">
          {mode === 'fiat' ? (<>
            <Field label={t('common.currency')}><select className="input" value={asset} onChange={(e) => { setAsset(e.target.value as Asset); setDone(false) }}>{FIATS.map((f) => <option key={f} value={f}>{ASSET_META[f].flag} {f} · {ASSET_META[f].name}</option>)}</select></Field>
            <Field label={t('common.amount')}><input className="input text-lg font-bold" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.'))} /></Field>
            <Row k={t('tx.rail')} v={<b>{rail}</b>} />
          </>) : (<>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('common.asset')}><select className="input" value={crypto} onChange={(e) => { const c = e.target.value as Crypto; setCrypto(c); setNetwork(NETWORKS[c][0]); setDone(false) }}>{CRYPTOS.map((c) => <option key={c} value={c}>{c === 'DEPIX' ? 'DePix' : c}</option>)}</select></Field>
              <Field label={t('tx.network')}><select className="input" value={network} onChange={(e) => setNetwork(e.target.value)}>{NETWORKS[crypto].map((n) => <option key={n}>{n}</option>)}</select></Field>
            </div>
            <div className="text-xs text-amber-300">{t('dep.networkWarn', { a: crypto, n: network })}</div>
            <Field label={t('dep.simAmount')}><input className="input text-lg font-bold" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.'))} /></Field>
          </>)}
          {mode === 'fiat' && <p className="text-xs text-ink-400">{t('dep.simInfo', { r: rail })}</p>}
          {done ? <div className="flex items-center justify-center gap-2 text-mint-400 font-semibold py-3"><Check />{t('dep.received')} · {fmtMoney(amt, cur)}</div> : (
            <button disabled={busy || amt <= 0} onClick={simulate} className="btn-primary w-full h-12">{busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}{t('dep.simulate')}</button>
          )}
        </div>
        <div className="card card-pad">
          {mode === 'fiat' && asset === 'BRL' ? (<>
            <div className="font-bold mb-4">PIX</div>
            <div className="rounded-2xl bg-white p-4 grid place-items-center"><QRCodeSVG value={pixPayload(me.pixKeys[0]?.value ?? me.email, me.name, 'SAO PAULO', amt, 'DEP' + me.id.slice(-6))} size={200} /></div>
            <div className="mt-4 text-xs">{Object.entries(accountDetails(me, 'BRL')).map(([k, v]) => <Row key={k} k={k.startsWith('acct.') ? t(k) : k} v={<span className="font-mono">{v}</span>} />)}</div>
          </>) : mode === 'fiat' ? (<>
            <div className="font-bold mb-4">{t('acct.details')} · {asset}</div>
            <div className="text-sm">{Object.entries(accountDetails(me, asset as Fiat)).map(([k, v]) => <Row key={k} k={k.startsWith('acct.') ? t(k) : k} v={<span className="font-mono flex items-center gap-2">{v}<Copy text={String(v)} /></span>} />)}</div>
          </>) : (<>
            <div className="font-bold mb-4">{t('cr.receive')} {crypto === 'DEPIX' ? 'DePix' : crypto} · {network}</div>
            <div className="rounded-2xl bg-white p-4 grid place-items-center"><QRCodeSVG value={addr} size={200} /></div>
            <div className="mt-4 rounded-xl bg-ink-900 p-3 font-mono text-[11px] break-all flex justify-between gap-2">{addr}<Copy text={addr} /></div>
          </>)}
        </div>
      </div>
    </div>
  )
}
