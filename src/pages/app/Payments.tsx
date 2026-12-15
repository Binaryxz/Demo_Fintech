import type React from 'react'
import { useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Send, Zap, Globe2, Users, QrCode, Clock, Check, ShieldAlert, Star } from 'lucide-react'
import { useMe } from './AppLayout'
import { custBal, mutate, uid } from '../../lib/store'
import { fmtMoney, useT } from '../../lib/i18n'
import { Field, PageHeader, Row, Tabs, toast, useStepUp, Copy, Status } from '../../components/ui'
import { COUNTRIES, FIATS, type Fiat } from '../../lib/assets'
import { feeForRail, sendFiat, pixPayload } from '../../lib/engine'
import { convert } from '../../lib/rates'
import { validIBAN } from '../../lib/validators'
import type { Tx } from '../../lib/types'

const RAILS: { id: string; ccy: Fiat[]; eta: string; i: React.ReactElement }[] = [
  { id: 'PIX', ccy: ['BRL'], eta: 'eta.instant', i: <Zap size={16} /> },
  { id: 'PIX_SAFE', ccy: ['BRL'], eta: 'eta.instant', i: <ShieldAlert size={16} /> },
  { id: 'INTERNAL', ccy: [...FIATS], eta: 'eta.instant', i: <Users size={16} /> },
  { id: 'TED', ccy: ['BRL'], eta: 'eta.sameDay', i: <Clock size={16} /> },
  { id: 'BOLETO', ccy: ['BRL'], eta: 'eta.1day', i: <QrCode size={16} /> },
  { id: 'FEDNOW', ccy: ['USD'], eta: 'eta.instant', i: <Zap size={16} /> },
  { id: 'RTP', ccy: ['USD'], eta: 'eta.instant', i: <Zap size={16} /> },
  { id: 'ACH', ccy: ['USD'], eta: 'eta.1to3', i: <Clock size={16} /> },
  { id: 'FEDWIRE', ccy: ['USD'], eta: 'eta.sameDay', i: <Clock size={16} /> },
  { id: 'SEPA_INSTANT', ccy: ['EUR'], eta: 'eta.instant', i: <Zap size={16} /> },
  { id: 'SEPA', ccy: ['EUR'], eta: 'eta.1day', i: <Globe2 size={16} /> },
  { id: 'FPS', ccy: ['GBP'], eta: 'eta.instant', i: <Zap size={16} /> },
  { id: 'CHAPS', ccy: ['GBP'], eta: 'eta.sameDay', i: <Clock size={16} /> },
  { id: 'SPEI', ccy: ['MXN'], eta: 'eta.instant', i: <Zap size={16} /> },
  { id: 'PSE', ccy: ['COP'], eta: 'eta.sameDay', i: <Clock size={16} /> },
  { id: 'SWIFT', ccy: FIATS.filter((f) => f !== 'BRL'), eta: 'eta.1to5', i: <Globe2 size={16} /> },
]

export default function Payments() {
  const { t } = useT()
  const { me, db } = useMe()
  const [tab, setTab] = useState<'send' | 'request' | 'bens'>('send')
  const [asset, setAsset] = useState<Fiat>('BRL')
  const [rail, setRail] = useState('PIX')
  const [amount, setAmount] = useState('')
  const [ben, setBen] = useState({ name: '', account: '', country: 'BR', bank: '' })
  const [ref, setRef] = useState('')
  const [save, setSave] = useState(false)
  const [result, setResult] = useState<Tx | null>(null)
  const step = useStepUp()
  const rails = RAILS.filter((r) => r.ccy.includes(asset))
  const amt = +amount || 0
  const fee = feeForRail(db, rail, amt, asset)
  const bal = custBal(db, me.id, asset)
  const usd = convert(amt, asset, 'USD')
  const needsIban = ['SEPA', 'SEPA_INSTANT', 'SWIFT'].includes(rail) && /^[A-Z]{2}\d{2}/.test(ben.account.replace(/\s/g, '').toUpperCase())
  const ibanBad = needsIban && !validIBAN(ben.account)
  const accountLabel = rail.startsWith('PIX') ? t('pay.pixKey') : rail === 'BOLETO' ? t('pay.boleto') : rail === 'INTERNAL' ? t('pay.tagOrEmail') : rail.startsWith('SEPA') || rail === 'SWIFT' ? 'IBAN / Account' : ['FPS', 'CHAPS'].includes(rail) ? 'Sort code + Account' : ['ACH', 'FEDNOW', 'RTP', 'FEDWIRE'].includes(rail) ? 'Routing (ABA) + Account' : rail === 'SPEI' ? 'CLABE' : t('acct.number')
  const internalDest = rail === 'INTERNAL' ? db.users.find((u) => u.tag === ben.account.replace(/^@/, '') || u.email === ben.account) : undefined
  const valid = amt > 0 && amt + fee <= bal && ben.account.length > 3 && (rail === 'INTERNAL' ? !!internalDest : ben.name.length > 2) && !ibanBad
  const bens = db.savedBeneficiaries.filter((b) => b.userId === me.id)
  const recent = useMemo(() => db.txs.filter((x) => x.userId === me.id && x.type === 'transfer_out').slice(0, 6), [db.txs, me.id])

  const doSend = () => {
    try {
      const tx = sendFiat({ userId: me.id, asset, amount: amt, rail, beneficiary: rail === 'INTERNAL' ? { name: internalDest!.name, account: ben.account, country: internalDest!.country } : ben, reference: ref })
      if (save && rail !== 'INTERNAL') mutate((d) => { d.savedBeneficiaries.push({ id: uid('ben'), userId: me.id, name: ben.name, rail, account: ben.account, country: ben.country, asset }) })
      setResult(tx)
      toast(tx.status === 'completed' ? 'ok' : tx.status === 'pending_review' ? 'info' : 'err', t('pay.result.' + tx.status))
    } catch (e: any) { toast('err', t('err.' + e.message), e.reasons?.join(', ')) }
  }
  const submit = () => step.ask(doSend, <><Row k={t('pay.to')} v={internalDest?.name ?? ben.name} /><Row k={t('common.amount')} v={fmtMoney(amt, asset)} strong /><Row k={t('tx.fee')} v={fmtMoney(fee, asset)} /><Row k={t('tx.rail')} v={rail} /></>)

  return (
    <div className="fade-up">
      <PageHeader title={t('nav.payments')} sub={t('pay.sub')} right={<Tabs value={tab} onChange={setTab} items={[{ v: 'send', label: t('pay.send') }, { v: 'request', label: t('pay.request') }, { v: 'bens', label: t('pay.beneficiaries') }]} />} />
      {tab === 'send' && (
        <div className="grid xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 card card-pad">
            {result ? (
              <div className="text-center py-8">
                <div className={`mx-auto grid place-items-center size-16 rounded-full ${result.status === 'completed' ? 'bg-mint-500/15 text-mint-400' : result.status === 'pending_review' ? 'bg-amber-500/15 text-amber-300' : 'bg-rose-500/15 text-rose-300'}`}>{result.status === 'completed' ? <Check size={30} /> : <ShieldAlert size={30} />}</div>
                <div className="text-2xl font-extrabold mt-4">{t('pay.result.' + result.status)}</div>
                <div className="text-3xl font-extrabold mt-2">{fmtMoney(result.amount, result.asset)}</div>
                <div className="text-sm text-ink-300 mt-1">{result.counterparty?.name}</div>
                {result.status !== 'completed' && <div className="text-xs text-ink-400 mt-3 max-w-md mx-auto">{t('pay.result.' + result.status + '.d')}</div>}
                <button onClick={() => { setResult(null); setAmount('') }} className="btn-primary mt-6">{t('pay.newTransfer')}</button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label={t('pay.from')}><select className="input" value={asset} onChange={(e) => { const a = e.target.value as Fiat; setAsset(a); setRail(RAILS.find((r) => r.ccy.includes(a))!.id) }}>{FIATS.map((f) => <option key={f} value={f}>{f} · {fmtMoney(custBal(db, me.id, f), f)}</option>)}</select></Field>
                  <Field label={t('common.amount')} hint={`${t('acct.balance')}: ${fmtMoney(bal, asset)}`}><input className="input text-lg font-bold" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} /></Field>
                </div>
                <div>
                  <div className="label">{t('tx.rail')}</div>
                  <div className="flex flex-wrap gap-2">
                    {rails.map((r) => <button key={r.id} onClick={() => setRail(r.id)} className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer ${rail === r.id ? 'border-brand-500 bg-brand-500/10' : 'border-white/10'}`}>{r.i}{r.id.replace('_', ' ')}<span className="text-ink-400 font-normal">· {t(r.eta)}</span></button>)}
                  </div>
                </div>
                {bens.filter((b) => b.asset === asset).length > 0 && (
                  <div className="flex gap-2 flex-wrap">{bens.filter((b) => b.asset === asset).map((b) => <button key={b.id} onClick={() => { setBen({ name: b.name, account: b.account, country: b.country, bank: '' }); setRail(b.rail) }} className="chip bg-ink-700 text-ink-100 !py-1.5 cursor-pointer"><Star size={11} />{b.name}</button>)}</div>
                )}
                <div className="grid sm:grid-cols-2 gap-4">
                  {rail !== 'INTERNAL' && <Field label={t('pay.benName')}><input className="input" value={ben.name} onChange={(e) => setBen({ ...ben, name: e.target.value })} /></Field>}
                  <Field label={accountLabel} hint={ibanBad ? <span className="text-rose-300">{t('pay.ibanInvalid')}</span> : internalDest ? <span className="text-mint-400">✓ {internalDest.name}</span> : undefined}><input className="input font-mono" value={ben.account} onChange={(e) => setBen({ ...ben, account: e.target.value })} /></Field>
                  {rail !== 'INTERNAL' && !rail.startsWith('PIX') && rail !== 'BOLETO' && <Field label={t('kyc.country')}><select className="input" value={ben.country} onChange={(e) => setBen({ ...ben, country: e.target.value })}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Field>}
                  {rail === 'SWIFT' && <Field label={t('pay.bank')}><input className="input" value={ben.bank} onChange={(e) => setBen({ ...ben, bank: e.target.value })} placeholder="BIC / Bank name" /></Field>}
                  <Field label={t('pay.reference')}><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={140} /></Field>
                </div>
                {rail !== 'INTERNAL' && <label className="flex items-center gap-2 text-sm text-ink-300 cursor-pointer"><input type="checkbox" className="accent-brand-500" checked={save} onChange={(e) => setSave(e.target.checked)} />{t('pay.saveBen')}</label>}
                <div className="rounded-2xl bg-ink-900 border border-white/5 p-4">
                  <Row k={t('common.amount')} v={fmtMoney(amt, asset)} />
                  <Row k={t('tx.fee')} v={fee === 0 ? <span className="text-mint-400">{t('common.free')}</span> : fmtMoney(fee, asset)} />
                  <Row k={t('pay.total')} v={fmtMoney(amt + fee, asset)} strong />
                  <Row k={t('pay.eta')} v={t(RAILS.find((r) => r.id === rail)?.eta ?? 'eta.instant')} />
                  {usd >= db.rules.largeTxUSD && <div className="text-xs text-amber-300 mt-2">{t('pay.largeWarn')}</div>}
                </div>
                <button disabled={!valid} onClick={submit} className="btn-primary w-full h-12"><Send size={16} />{t('pay.sendNow')}</button>
                <p className="text-[11px] text-ink-400 text-center">{t('pay.fraudWarn')}</p>
              </div>
            )}
          </div>
          <div className="card card-pad h-fit">
            <div className="font-bold mb-3">{t('pay.recent')}</div>
            {recent.map((x) => <div key={x.id} className="flex justify-between items-center py-2 text-sm"><div className="min-w-0"><div className="truncate font-medium">{x.counterparty?.name}</div><div className="text-[11px] text-ink-400">{x.rail}</div></div><div className="text-right"><div className="font-semibold">{fmtMoney(-x.amount, x.asset)}</div>{x.status !== 'completed' && <Status s={x.status} />}</div></div>)}
          </div>
        </div>
      )}
      {tab === 'request' && <RequestPix />}
      {tab === 'bens' && (
        <div className="card card-pad">
          <table className="tbl"><thead><tr><th>{t('pay.benName')}</th><th>{t('tx.rail')}</th><th>Account</th><th>{t('kyc.country')}</th><th>{t('common.currency')}</th><th /></tr></thead>
            <tbody>{bens.map((b) => <tr key={b.id}><td className="font-semibold">{b.name}</td><td>{b.rail}</td><td className="font-mono text-xs">{b.account}</td><td>{b.country}</td><td>{b.asset}</td><td><button className="text-rose-300 text-xs cursor-pointer" onClick={() => mutate((d) => { d.savedBeneficiaries = d.savedBeneficiaries.filter((x) => x.id !== b.id) })}>{t('common.remove')}</button></td></tr>)}</tbody>
          </table>
        </div>
      )}
      {step.el}
    </div>
  )
}

function RequestPix() {
  const { t } = useT()
  const { me } = useMe()
  const [amount, setAmount] = useState('100')
  const [desc, setDesc] = useState('')
  const payload = pixPayload(me.pixKeys[0]?.value ?? me.email, me.businessName ?? me.name, 'SAO PAULO', +amount || 0, 'REQ' + Date.now().toString(36).toUpperCase())
  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="card card-pad space-y-4">
        <div className="font-bold flex items-center gap-2"><QrCode size={18} className="text-brand-300" />{t('pay.requestPix')}</div>
        <Field label={t('common.amount') + ' (BRL)'}><input className="input text-lg font-bold" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.'))} /></Field>
        <Field label={t('tx.desc')}><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
        <div className="text-xs text-ink-400">{t('pay.requestInfo')}</div>
      </div>
      <div className="card card-pad text-center">
        <div className="inline-block rounded-3xl bg-white p-5"><QRCodeSVG value={payload} size={210} /></div>
        <div className="text-2xl font-extrabold mt-4">{fmtMoney(+amount || 0, 'BRL')}</div>
        <div className="mt-3 rounded-xl bg-ink-900 p-3 font-mono text-[10px] break-all text-left">{payload}</div>
        <div className="mt-3"><Copy text={payload}>{t('pay.copyPaste')}</Copy></div>
      </div>
    </div>
  )
}
