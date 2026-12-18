import { useState, type ReactElement } from 'react'
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, CreditCard, QrCode, Repeat, Bitcoin, ShieldAlert, Wrench, Download, HandCoins, CalendarClock } from 'lucide-react'
import type { Tx } from '../lib/types'
import { fmtDate, fmtMoney, useT } from '../lib/i18n'
import { Modal, Row, Status, Copy } from './ui'
import { usePrefs } from '../lib/prefs'
import { RULES } from '../lib/compliance'

export function txIcon(t: Tx) {
  const m: Record<string, ReactElement> = {
    deposit: <ArrowDownLeft size={18} />, transfer_in: <ArrowDownLeft size={18} />, crypto_receive: <ArrowDownLeft size={18} />,
    transfer_out: <ArrowUpRight size={18} />, withdrawal: <ArrowUpRight size={18} />, crypto_send: <ArrowUpRight size={18} />,
    fx: <ArrowLeftRight size={18} />, crypto_buy: <Bitcoin size={18} />, crypto_sell: <Bitcoin size={18} />, card: <CreditCard size={18} />, card_topup: <CreditCard size={18} />,
    pos: <QrCode size={18} />, loan_disbursement: <HandCoins size={18} />, loan_payment: <HandCoins size={18} />, anticipation: <CalendarClock size={18} />, onramp: <Repeat size={18} />, offramp: <Repeat size={18} />, adjustment: <Wrench size={18} />,
  }
  return m[t.type] ?? <ArrowLeftRight size={18} />
}
export const isCredit = (t: Tx) => ['deposit', 'transfer_in', 'crypto_receive', 'pos', 'loan_disbursement', 'anticipation'].includes(t.type)

export function TxRow({ tx, onClick, showUser }: { tx: Tx; onClick?: () => void; showUser?: string }) {
  const { t } = useT()
  const { hide } = usePrefs()
  const credit = isCredit(tx)
  const swap = ['fx', 'crypto_buy', 'crypto_sell', 'onramp', 'offramp'].includes(tx.type)
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 px-3 py-3 rounded-2xl hover:bg-white/[0.03] text-left cursor-pointer transition">
      <div className={`grid place-items-center size-10 rounded-full shrink-0 ${tx.status === 'blocked' || tx.status === 'rejected' ? 'bg-rose-500/15 text-rose-300' : credit ? 'bg-mint-500/12 text-mint-400' : 'bg-ink-700 text-ink-200'}`}>{txIcon(tx)}</div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold truncate">{tx.merchant ?? tx.description}</div>
        <div className="text-[11px] text-ink-400 truncate">{showUser ? showUser + ' · ' : ''}{t('tx.' + tx.type)} · {fmtDate(tx.ts)}</div>
      </div>
      <div className="text-right shrink-0">
        <div className={`text-sm font-bold ${credit ? 'text-mint-400' : ''} ${tx.status === 'blocked' || tx.status === 'rejected' || tx.status === 'reversed' ? 'line-through opacity-60' : ''}`}>
          {swap && tx.toAsset ? fmtMoney(tx.toAmount ?? 0, tx.toAsset, { sign: true, hide }) : fmtMoney(credit ? (tx.type === 'pos' ? tx.toAmount ?? tx.amount : tx.amount) : -tx.amount, credit && tx.type === 'pos' ? tx.toAsset ?? tx.asset : tx.asset, { sign: true, hide })}
        </div>
        <div className="text-[11px] text-ink-400">{swap ? fmtMoney(-tx.amount, tx.asset, { hide }) : tx.status !== 'completed' ? <Status s={tx.status} /> : tx.type === 'card' && tx.toAsset !== tx.asset ? fmtMoney(tx.toAmount ?? 0, tx.toAsset!, { hide }) : ''}</div>
      </div>
    </button>
  )
}

export function TxDetail({ tx, onClose, admin }: { tx: Tx | null; onClose: () => void; admin?: boolean }) {
  const { t } = useT()
  if (!tx) return null
  const receipt = () => {
    const lines = [
      'VELTRA — RECEIPT / COMPROVANTE', '='.repeat(40), `ID: ${tx.id}`, `Date: ${new Date(tx.ts).toISOString()}`, `Type: ${tx.type}`, `Status: ${tx.status}`,
      `Amount: ${tx.amount} ${tx.asset}`, tx.toAsset ? `Received: ${tx.toAmount} ${tx.toAsset}` : '', `Fee: ${tx.fee} ${tx.feeAsset}`, tx.rate ? `Rate: ${tx.rate}` : '',
      tx.rail ? `Rail: ${tx.rail}` : '', tx.network ? `Network: ${tx.network}` : '', tx.address ? `Address: ${tx.address}` : '', tx.txHash ? `Hash: ${tx.txHash}` : '',
      tx.counterparty ? `Counterparty: ${tx.counterparty.name} ${tx.counterparty.account ?? ''}` : '', `Ledger entries: ${tx.journalIds.join(', ')}`, '', 'Simulated environment — no real funds moved.',
    ].filter(Boolean)
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `veltra-${tx.id}.txt`
    a.click()
  }
  return (
    <Modal open={!!tx} onClose={onClose} title={t('tx.details')}>
      <div className="text-center py-3">
        <div className="mx-auto grid place-items-center size-14 rounded-full bg-ink-700 mb-3">{txIcon(tx)}</div>
        <div className="text-3xl font-extrabold tracking-tight">{fmtMoney(isCredit(tx) ? tx.amount : -tx.amount, tx.asset)}</div>
        {tx.toAsset && <div className="text-sm text-ink-300 mt-1">→ {fmtMoney(tx.toAmount ?? 0, tx.toAsset)}</div>}
        <div className="mt-2"><Status s={tx.status} /></div>
      </div>
      <div className="rounded-2xl bg-ink-900 border border-white/5 p-4 mt-3">
        <Row k={t('tx.type')} v={t('tx.' + tx.type)} />
        <Row k={t('tx.date')} v={fmtDate(tx.ts)} />
        <Row k={t('tx.desc')} v={tx.description} />
        {tx.counterparty && <Row k={t('tx.counterparty')} v={<span>{tx.counterparty.name}{tx.counterparty.account && <span className="block text-[11px] text-ink-400">{tx.counterparty.account}</span>}</span>} />}
        {tx.rail && <Row k={t('tx.rail')} v={tx.rail} />}
        {tx.network && <Row k={t('tx.network')} v={tx.network} />}
        {tx.rate && <Row k={t('tx.rate')} v={tx.rate < 0.01 ? tx.rate.toExponential(4) : tx.rate.toFixed(6)} />}
        <Row k={t('tx.fee')} v={fmtMoney(tx.fee, tx.feeAsset)} />
        {tx.address && <Row k={t('tx.address')} v={<span className="font-mono text-[11px] break-all">{tx.address}</span>} />}
        {tx.txHash && <Row k="Hash" v={<span className="font-mono text-[11px]">{tx.txHash.slice(0, 18)}… <Copy text={tx.txHash} /></span>} />}
        <Row k="ID" v={<span className="font-mono text-[11px]">{tx.id}</span>} />
      </div>
      {(admin || tx.risk.rules.length > 0) && (
        <div className="rounded-2xl bg-ink-900 border border-white/5 p-4 mt-3">
          <div className="flex items-center gap-2 text-sm font-semibold mb-2"><ShieldAlert size={16} className="text-brand-300" />{t('tx.risk')} · {tx.risk.score}/100 · {tx.risk.decision}</div>
          {tx.risk.rules.length === 0 ? <div className="text-xs text-ink-400">{t('tx.noRules')}</div> : tx.risk.rules.map((r) => <div key={r} className="text-xs text-ink-200 py-0.5">• {RULES[r]?.name ?? r}</div>)}
          {admin && <div className="text-[11px] text-ink-400 mt-2 font-mono">USD ≈ {tx.usd.toFixed(2)} · JE: {tx.journalIds.join(', ')}</div>}
        </div>
      )}
      <button onClick={receipt} className="btn-ghost w-full mt-4"><Download size={16} />{t('tx.receipt')}</button>
    </Modal>
  )
}

export function TxList({ txs, empty, limit, showUser }: { txs: Tx[]; empty?: string; limit?: number; showUser?: (t: Tx) => string }) {
  const { t } = useT()
  const [sel, setSel] = useState<Tx | null>(null)
  const list = limit ? txs.slice(0, limit) : txs
  return (
    <>
      {list.length === 0 ? <div className="text-center text-sm text-ink-400 py-8">{empty ?? t('common.empty')}</div> : list.map((tx) => <TxRow key={tx.id} tx={tx} onClick={() => setSel(tx)} showUser={showUser?.(tx)} />)}
      <TxDetail tx={sel} onClose={() => setSel(null)} />
    </>
  )
}
