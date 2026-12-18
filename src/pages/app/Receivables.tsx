import { useMemo, useState } from 'react'
import { CreditCard, FileText, Zap, Plus, CheckSquare, Square, Info, Copy as CopyIcon } from 'lucide-react'
import { useMe } from './AppLayout'
import { useT, fmtMoney, fmtDate, fmtNum } from '../../lib/i18n'
import { PageHeader, Field, Modal, Stat, Status, Tabs, toast, Row, Bars, useStepUp } from '../../components/ui'
import { ANTICIPATION, anticipationQuote, anticipate, issueBoleto } from '../../lib/credit'
import type { Receivable } from '../../lib/types'

const DAY = 86_400_000

export default function Receivables() {
  const { t } = useT()
  const { me, db } = useMe()
  const all = db.receivables.filter((r) => r.ownerId === me.id)
  const [tab, setTab] = useState<'card' | 'boleto' | 'history'>('card')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [boleto, setBoleto] = useState(false)
  const step = useStepUp()
  const open = all.filter((r) => r.status === 'scheduled' && r.due > Date.now())
  const list = tab === 'history' ? all.filter((r) => r.status !== 'scheduled').sort((a, b) => (b.anticipatedAt ?? b.due) - (a.anticipatedAt ?? a.due)) : open.filter((r) => r.kind === tab)
  const chosen = open.filter((r) => sel.has(r.id))
  const q = useMemo(() => anticipationQuote(chosen), [chosen])
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const allOn = list.length > 0 && list.every((r) => sel.has(r.id))
  const selectAll = () => setSel((s) => { const n = new Set(s); list.forEach((r) => (allOn ? n.delete(r.id) : n.add(r.id))); return n })
  const sum = (k: Receivable['kind']) => open.filter((r) => r.kind === k).reduce((s, r) => s + r.gross, 0)
  const anticipated30 = all.filter((r) => r.anticipatedAt && r.anticipatedAt > Date.now() - 30 * DAY).reduce((s, r) => s + (r.net ?? 0), 0)
  const go = () => step.ask(() => {
    try { const r = anticipate(me.id, chosen.map((x) => x.id)); setSel(new Set()); toast('ok', t('rcv.done'), fmtMoney(r.net, 'BRL')) } catch (e: any) { toast('err', t('err.' + e.message)) }
  }, <div><Row k={t('rcv.gross')} v={fmtMoney(q.gross, 'BRL')} /><Row k={t('rcv.youReceive')} v={<b className="text-mint-400">{fmtMoney(q.net, 'BRL')}</b>} /></div>)
  // 12-week cash-flow calendar
  const weeks = Array.from({ length: 12 }, (_, i) => { const s = Date.now() + i * 7 * DAY; return { label: `S${i + 1}`, v: open.filter((r) => r.due >= s && r.due < s + 7 * DAY).reduce((a, r) => a + r.gross, 0) } })
  return (
    <div className="fade-up">
      <PageHeader title={t('rcv.title')} sub={t('rcv.sub')} right={<div className="flex gap-2 flex-wrap"><Tabs value={tab} onChange={(v) => { setTab(v) }} items={[{ v: 'card', label: <span className="flex items-center gap-1.5"><CreditCard size={14} />{t('rcv.card')}</span> }, { v: 'boleto', label: <span className="flex items-center gap-1.5"><FileText size={14} />Boleto</span> }, { v: 'history', label: t('rcv.history') }]} /><button onClick={() => setBoleto(true)} className="btn-ghost"><Plus size={16} />{t('rcv.issueBoleto')}</button></div>} />
      <div className="grid sm:grid-cols-4 gap-4 mb-6">
        <Stat label={t('rcv.cardSched')} value={fmtMoney(sum('card'), 'BRL')} sub={`${open.filter((r) => r.kind === 'card').length} ${t('rcv.items')} · ${ANTICIPATION.cardRate}% ${t('cr.perMonth')}`} />
        <Stat label={t('rcv.boletoSched')} value={fmtMoney(sum('boleto'), 'BRL')} sub={`${open.filter((r) => r.kind === 'boleto').length} ${t('rcv.items')} · ${ANTICIPATION.boletoRate}% ${t('cr.perMonth')}`} />
        <Stat label={t('rcv.availableNow')} value={fmtMoney(anticipationQuote(open).net, 'BRL')} sub={t('rcv.ifAll')} tone="mint" />
        <Stat label={t('rcv.anticipated30')} value={fmtMoney(anticipated30, 'BRL')} tone="amber" />
      </div>
      <div className="grid xl:grid-cols-[2fr_1fr] gap-6">
        <div className="card card-pad overflow-x-auto">
          {tab !== 'history' && <div className="flex items-center justify-between mb-3"><button onClick={selectAll} className="flex items-center gap-2 text-sm text-ink-200 cursor-pointer">{allOn ? <CheckSquare size={16} className="text-brand-300" /> : <Square size={16} />}{t('rcv.selectAll')}</button><span className="text-xs text-ink-400">{t('rcv.registryInfo')}</span></div>}
          <table className="tbl"><thead><tr>{tab !== 'history' && <th />}<th>{t('cr.due')}</th><th>{tab === 'boleto' ? t('rcv.payer') : t('rcv.origin')}</th><th>{t('rcv.registry')}</th><th className="text-right">{t('rcv.gross')}</th>{tab === 'history' ? <><th className="text-right">{t('rcv.discount')}</th><th className="text-right">{t('rcv.net')}</th><th>Status</th></> : <th className="text-right">{t('rcv.days')}</th>}</tr></thead>
            <tbody>{list.map((r) => (
              <tr key={r.id} className={tab !== 'history' ? 'cursor-pointer' : ''} onClick={() => tab !== 'history' && toggle(r.id)}>
                {tab !== 'history' && <td>{sel.has(r.id) ? <CheckSquare size={16} className="text-brand-300" /> : <Square size={16} className="text-ink-500" />}</td>}
                <td className="text-xs whitespace-nowrap">{fmtDate(r.due, false)}</td>
                <td className="text-xs">{r.kind === 'card' ? <span className="flex items-center gap-2 whitespace-nowrap"><span className="chip bg-ink-700 text-ink-100">{r.brand}</span>{t('rcv.inst')} {r.installment}</span> : <div><div>{r.payer}</div><div className="font-mono text-[10px] text-ink-500 flex items-center gap-1">{r.barcode}<button onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(r.barcode ?? ''); toast('ok', t('common.copied')) }} className="cursor-pointer hover:text-white"><CopyIcon size={10} /></button></div></div>}</td>
                <td className="text-xs text-ink-300">{r.registry}</td>
                <td className="text-right font-semibold">{fmtMoney(r.gross, 'BRL')}</td>
                {tab === 'history' ? <><td className="text-right text-xs text-rose-300">{r.discount ? '−' + fmtMoney(r.discount, 'BRL') : '—'}</td><td className="text-right text-xs text-mint-400">{r.net ? fmtMoney(r.net, 'BRL') : '—'}</td><td><Status s={r.status} /></td></> : <td className="text-right text-xs text-ink-300">{Math.ceil((r.due - Date.now()) / DAY)}d</td>}
              </tr>))}</tbody>
          </table>
          {list.length === 0 && <div className="text-sm text-ink-400 text-center py-10">{t('common.empty')}</div>}
        </div>
        <div className="space-y-6">
          <div className="card card-pad xl:sticky xl:top-24">
            <div className="font-bold flex items-center gap-2"><Zap size={18} className="text-mint-400" />{t('rcv.simTitle')}</div>
            <div className="text-xs text-ink-400 mb-4">{chosen.length} {t('rcv.items')} · {t('rcv.avgDays', { n: q.avgDays })}</div>
            <Row k={t('rcv.gross')} v={fmtMoney(q.gross, 'BRL')} />
            <Row k={t('rcv.discount')} v={<span className="text-rose-300">−{fmtMoney(q.discount, 'BRL')}</span>} />
            {q.iof > 0 && <Row k="IOF (boleto)" v={<span className="text-rose-300">−{fmtMoney(q.iof, 'BRL')}</span>} />}
            <div className="border-t border-white/10 my-2" />
            <Row k={t('rcv.youReceive')} v={<span className="text-xl font-extrabold text-mint-400">{fmtMoney(q.net, 'BRL')}</span>} />
            <Row k={t('rcv.effRate')} v={`${fmtNum(q.effMonthly)}% ${t('cr.perMonth')}`} />
            <button disabled={!chosen.length} onClick={go} className="btn-mint w-full mt-4"><Zap size={16} />{t('rcv.anticipate')}</button>
            <div className="text-[10px] text-ink-500 mt-3 flex gap-1"><Info size={11} className="shrink-0 mt-0.5" />{t('rcv.legal')}</div>
          </div>
          <div className="card card-pad"><div className="font-bold mb-3">{t('rcv.calendar')}</div><Bars data={weeks} h={120} color="#3ddc97" /></div>
        </div>
      </div>
      {step.el}
      {boleto && <BoletoModal onClose={() => setBoleto(false)} />}
    </div>
  )
}

function BoletoModal({ onClose }: { onClose: () => void }) {
  const { t } = useT()
  const { me } = useMe()
  const [f, setF] = useState({ payer: '', payerDoc: '', amount: '1500', days: '30' })
  const [done, setDone] = useState<Receivable | null>(null)
  const submit = () => { try { setDone(issueBoleto(me.id, { payer: f.payer, payerDoc: f.payerDoc, amount: +f.amount, due: Date.now() + (+f.days || 30) * DAY })); toast('ok', t('rcv.boletoIssued')) } catch (e: any) { toast('err', t('err.' + e.message)) } }
  return (
    <Modal open onClose={onClose} title={t('rcv.issueBoleto')}>
      {done ? (
        <div>
          <div className="rounded-2xl bg-white text-ink-950 p-4">
            <div className="flex justify-between text-xs font-bold border-b border-ink-950/20 pb-2"><span>341-7 · Veltra</span><span>{fmtDate(done.due, false)}</span></div>
            <div className="font-mono text-[12px] mt-3 break-all">{done.barcode}</div>
            <div className="mt-3 h-12 bg-[repeating-linear-gradient(90deg,#000_0_2px,#fff_2px_3px,#000_3px_4px,#fff_4px_7px)]" />
            <div className="flex justify-between text-sm mt-3"><span>{done.payer}</span><b>{fmtMoney(done.gross, 'BRL')}</b></div>
          </div>
          <div className="text-xs text-ink-300 mt-3">{t('rcv.boletoInfo')}</div>
          <button onClick={onClose} className="btn-primary w-full mt-4">{t('common.close')}</button>
        </div>
      ) : (
        <div className="space-y-4">
          <Field label={t('rcv.payer')}><input className="input" value={f.payer} onChange={(e) => setF({ ...f, payer: e.target.value })} placeholder="Empresa Cliente Ltda" /></Field>
          <Field label="CPF / CNPJ"><input className="input" value={f.payerDoc} onChange={(e) => setF({ ...f, payerDoc: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`${t('common.amount')} (BRL)`}><input className="input" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(',', '.') })} /></Field>
            <Field label={t('rcv.dueIn')}><select className="input" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })}>{[7, 15, 30, 45, 60, 90].map((n) => <option key={n} value={n}>{n} {t('rcv.daysWord')}</option>)}</select></Field>
          </div>
          <button disabled={f.payer.length < 2 || !(+f.amount >= 5)} onClick={submit} className="btn-primary w-full">{t('rcv.issue')}</button>
        </div>
      )}
    </Modal>
  )
}
