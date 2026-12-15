import { Fragment, useMemo, useState } from 'react'
import { Search, ShieldCheck, XCircle, Download, ChevronDown, ChevronRight, Link2 } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtDate, fmtNum } from '../../lib/i18n'
import { PageHeader, Tabs, toast, Stat } from '../../components/ui'
import { verifyLedger } from '../../lib/store'
import type { Asset } from '../../lib/assets'
import { convert } from '../../lib/rates'

const TYPE: Record<string, string> = { A: 'Asset', L: 'Liability', E: 'Equity', R: 'Revenue', X: 'Expense' }

export default function Ledger() {
  const { t } = useT()
  const { db, me } = useStaff()
  const [tab, setTab] = useState<'journal' | 'coa' | 'trial'>('journal')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [check, setCheck] = useState<ReturnType<typeof verifyLedger> | null>(null)
  const journal = useMemo(() => db.journal.slice().reverse().filter((e) => !q || (e.id + e.ref + e.memo + e.lines.map((l) => l.acct).join(' ')).toLowerCase().includes(q.toLowerCase())).slice(0, 300), [db.journal, q])
  const coa = useMemo(() => Object.entries(db.balances).filter(([acct]) => !q || acct.toLowerCase().includes(q.toLowerCase())).flatMap(([acct, bal]) => Object.entries(bal).map(([asset, v]) => ({ acct, asset: asset as Asset, v: v ?? 0 }))).filter((x) => Math.abs(x.v) > 1e-9 || x.acct.startsWith('L:cust')).sort((a, b) => a.acct.localeCompare(b.acct)), [db.balances, q])
  const trial = useMemo(() => {
    const m: Record<string, { dr: number; cr: number }> = {}
    for (const e of db.journal) for (const l of e.lines) { m[l.asset] = m[l.asset] ?? { dr: 0, cr: 0 }; m[l.asset].dr += l.dr; m[l.asset].cr += l.cr }
    return Object.entries(m)
  }, [db.journal])
  const userName = (acct: string) => { const id = acct.split(':')[2]; return db.users.find((u) => u.id === id)?.name }
  const exportJson = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(db.journal, null, 1)], { type: 'application/json' })); a.download = 'general-ledger.json'; a.click() }
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.ledger')} sub={t('adm.ledgerSub')} right={<div className="flex gap-2"><button onClick={() => { const r = verifyLedger(db); setCheck(r); toast(r.chainOk && r.balanced ? 'ok' : 'err', r.chainOk && r.balanced ? t('adm.ledgerOk') : t('adm.ledgerBroken')) }} className="btn-mint"><ShieldCheck size={16} />{t('adm.verify')}</button><button onClick={exportJson} className="btn-ghost"><Download size={16} />JSON</button></div>} />
      {check && (
        <div className="grid sm:grid-cols-4 gap-4 mb-6">
          <Stat label={t('adm.chain')} value={check.chainOk ? 'OK' : 'BROKEN'} icon={check.chainOk ? <Link2 size={18} /> : <XCircle size={18} />} tone={check.chainOk ? 'mint' : 'rose'} sub={check.brokenAt ?? 'SHA-256 hash chain'} />
          <Stat label={t('adm.trialBalance')} value={check.balanced ? 'Σ = 0' : 'UNBALANCED'} tone={check.balanced ? 'mint' : 'rose'} />
          <Stat label={t('adm.entries')} value={check.entries} />
          <Stat label={t('adm.accounts')} value={Object.keys(db.balances).length} />
        </div>
      )}
      <div className="flex flex-wrap gap-3 mb-4 items-center">
        <Tabs value={tab} onChange={setTab} items={[{ v: 'journal', label: t('adm.journal') }, { v: 'coa', label: t('adm.coa') }, { v: 'trial', label: t('adm.trialBalance') }]} />
        {tab !== 'trial' && <div className="relative flex-1 min-w-[220px]"><Search size={16} className="absolute left-4 top-4 text-ink-400" /><input className="input pl-10" placeholder={t('adm.searchLedger')} value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      </div>
      <div className="card card-pad overflow-x-auto">
        {tab === 'journal' && (
          <table className="tbl"><thead><tr><th /><th>{t('tx.date')}</th><th>Entry</th><th>Ref</th><th>Memo</th><th>Lines</th><th>Hash</th></tr></thead>
            <tbody>{journal.map((e) => (<Fragment key={e.id}>
              <tr key={e.id} className="cursor-pointer" onClick={() => setOpen(open === e.id ? null : e.id)}>
                <td>{open === e.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td><td className="text-xs text-ink-300">{fmtDate(e.ts)}</td><td className="font-mono text-[11px]">{e.id}</td><td className="font-mono text-[11px]">{e.ref}</td><td className="text-xs max-w-[300px] truncate">{e.memo}</td><td>{e.lines.length}</td><td className="font-mono text-[10px] text-ink-500">{e.hash.slice(0, 16)}…</td>
              </tr>
              {open === e.id && <tr key={e.id + 'x'}><td colSpan={7} className="!p-0 bg-ink-900/60"><table className="w-full text-xs"><thead><tr className="text-ink-400"><th className="text-left px-6 py-2">Account</th><th className="text-left">Asset</th><th className="text-right">Debit</th><th className="text-right pr-6">Credit</th></tr></thead><tbody>{e.lines.map((l, i) => <tr key={i} className="border-t border-white/5"><td className="px-6 py-1.5 font-mono">{l.acct} {l.acct.includes(':cust:') && <span className="text-ink-400">({userName(l.acct)})</span>}</td><td>{l.asset}</td><td className="text-right">{l.dr ? fmtNum(l.dr, 8) : ''}</td><td className="text-right pr-6">{l.cr ? fmtNum(l.cr, 8) : ''}</td></tr>)}</tbody></table><div className="px-6 py-2 text-[10px] text-ink-500 font-mono">prev {e.prevHash.slice(0, 24)}… → {e.hash.slice(0, 24)}…</div></td></tr>}
            </Fragment>))}</tbody>
          </table>
        )}
        {tab === 'coa' && (
          <table className="tbl"><thead><tr><th>Account</th><th>Type</th><th>Owner</th><th>Asset</th><th className="text-right">{t('adm.balanceNatural')}</th><th className="text-right">USD</th></tr></thead>
            <tbody>{coa.slice(0, 600).map((r) => { const ty = r.acct[0]; const natural = ty === 'A' || ty === 'X' ? r.v : -r.v; return (
              <tr key={r.acct + r.asset}><td className="font-mono text-[11px]">{r.acct}</td><td className="text-xs">{TYPE[ty]}</td><td className="text-xs">{r.acct.includes(':cust:') || r.acct.includes(':hold:') ? userName(r.acct) : '—'}</td><td>{r.asset}</td><td className="text-right font-semibold">{fmtNum(natural, 2)}</td><td className="text-right text-xs text-ink-300">{fmtNum(convert(natural, r.asset, 'USD'), 2)}</td></tr>) })}</tbody>
          </table>
        )}
        {tab === 'trial' && (
          <table className="tbl"><thead><tr><th>Asset</th><th className="text-right">Σ Debits</th><th className="text-right">Σ Credits</th><th className="text-right">Δ</th><th>Status</th></tr></thead>
            <tbody>{trial.map(([a, v]) => { const d = v.dr - v.cr; return <tr key={a}><td className="font-semibold">{a}</td><td className="text-right">{fmtNum(v.dr, 4)}</td><td className="text-right">{fmtNum(v.cr, 4)}</td><td className="text-right font-mono">{d.toFixed(8)}</td><td>{Math.abs(d) < 1e-4 ? <span className="text-mint-400 text-xs font-bold">BALANCED</span> : <span className="text-rose-300 text-xs font-bold">ERROR</span>}</td></tr> })}</tbody>
          </table>
        )}
      </div>
      <div className="text-[11px] text-ink-400 mt-3">{t('adm.ledgerInfo')} · {me.email}</div>
    </div>
  )
}
