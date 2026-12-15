import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, X, HelpCircle, FileText, ScanFace, AlertTriangle, Users, Building2, User } from 'lucide-react'
import { useStaff } from './AdminLayout'
import { useT, fmtDate, fmtRel } from '../../lib/i18n'
import { PageHeader, Status, Row, Tabs, toast } from '../../components/ui'
import { decideKyc } from '../../lib/engine'
import { countryName } from '../../lib/assets'
import type { KycApp } from '../../lib/types'

export default function KycQueue() {
  const { t } = useT()
  const { db, me } = useStaff()
  const [filter, setFilter] = useState<'queue' | 'approved' | 'rejected' | 'all'>('queue')
  const [kind, setKind] = useState<'' | 'KYC' | 'KYB'>('')
  const list = useMemo(() => db.kyc.filter((k) => (filter === 'all' || (filter === 'queue' ? ['pending', 'review', 'info_requested'].includes(k.status) : k.status === filter)) && (!kind || k.kind === kind)).sort((a, b) => b.riskScore - a.riskScore || b.submittedAt - a.submittedAt), [db.kyc, filter, kind])
  const [selId, setSelId] = useState<string | null>(null)
  const sel = list.find((k) => k.id === selId) ?? list[0]
  return (
    <div className="fade-up">
      <PageHeader title={t('adm.kyc')} sub={t('adm.kycSub')} right={<div className="flex gap-2 flex-wrap"><Tabs value={kind} onChange={setKind} items={[{ v: '', label: t('common.all') }, { v: 'KYC', label: 'KYC' }, { v: 'KYB', label: 'KYB' }]} /><Tabs value={filter} onChange={setFilter} items={[{ v: 'queue', label: t('adm.queue') }, { v: 'approved', label: t('st.approved') }, { v: 'rejected', label: t('st.rejected') }, { v: 'all', label: t('common.all') }]} /></div>} />
      <div className="grid xl:grid-cols-5 gap-6">
        <div className="xl:col-span-2 card p-2 max-h-[78vh] overflow-y-auto">
          {list.length === 0 && <div className="text-sm text-ink-400 p-8 text-center">{t('common.empty')}</div>}
          {list.map((k) => {
            const u = db.users.find((x) => x.id === k.userId)
            return (
              <button key={k.id} onClick={() => setSelId(k.id)} className={`w-full text-left rounded-2xl p-3 flex items-center gap-3 cursor-pointer ${sel?.id === k.id ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}`}>
                <div className="grid place-items-center size-10 rounded-xl bg-ink-700">{k.kind === 'KYB' ? <Building2 size={18} /> : <User size={18} />}</div>
                <div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">{k.kind === 'KYB' ? k.data.legalName : u?.name}</div><div className="text-[11px] text-ink-400">{k.kind} · L{k.level} · {fmtRel(k.submittedAt)}</div></div>
                <div className="flex flex-col items-end gap-1"><Status s={k.status} /><span className={`text-[11px] font-bold ${k.riskScore >= 80 ? 'text-rose-300' : k.riskScore >= 55 ? 'text-orange-300' : k.riskScore >= 25 ? 'text-amber-300' : 'text-mint-400'}`}>{k.riskScore}</span></div>
              </button>
            )
          })}
        </div>
        <div className="xl:col-span-3">{sel ? <KycDetail k={sel} actor={me.email} /> : null}</div>
      </div>
    </div>
  )
}

function KycDetail({ k, actor }: { k: KycApp; actor: string }) {
  const { t } = useT()
  const { db } = useStaff()
  const u = db.users.find((x) => x.id === k.userId)!
  const [note, setNote] = useState('')
  const decide = (d: 'approved' | 'rejected' | 'info_requested') => {
    if ((d !== 'approved' || k.riskLevel === 'critical' || k.riskLevel === 'high') && note.length < 5) { toast('err', t('adm.noteRequired')); return }
    decideKyc(k.id, d, actor, note || undefined)
    setNote('')
    toast('ok', t('adm.decision', { d: t('st.' + d) }))
  }
  const open = ['pending', 'review', 'info_requested'].includes(k.status)
  return (
    <div className="space-y-4">
      <div className="card card-pad">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div><div className="text-xl font-extrabold">{k.kind === 'KYB' ? k.data.legalName : k.data.fullName ?? u.name}</div><div className="text-xs text-ink-400"><Link to={`/admin/users/${u.id}`} className="text-brand-300">{u.email}</Link> · {k.id} · {fmtDate(k.submittedAt)}</div></div>
          <div className="flex gap-2"><Status s={k.status} /><Status s={k.riskLevel} /></div>
        </div>
        <div className="mt-4 grid sm:grid-cols-[120px_1fr] gap-4 items-center">
          <div className="relative size-28 mx-auto">
            <svg viewBox="0 0 36 36" className="size-28 -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#222637" strokeWidth="3" /><circle cx="18" cy="18" r="15.5" fill="none" stroke={k.riskScore >= 80 ? '#fb7185' : k.riskScore >= 55 ? '#fb923c' : k.riskScore >= 25 ? '#fbbf24' : '#00e0c6'} strokeWidth="3" strokeDasharray={`${(k.riskScore / 100) * 97} 97`} strokeLinecap="round" /></svg>
            <div className="absolute inset-0 grid place-items-center text-center"><div><div className="text-2xl font-extrabold">{k.riskScore}</div><div className="text-[10px] text-ink-400">RISK</div></div></div>
          </div>
          <div>
            <div className="text-xs font-semibold text-ink-300 mb-2">{t('adm.riskFactors')}</div>
            {k.riskFactors.length === 0 ? <div className="text-sm text-mint-400">{t('adm.noFactors')}</div> : <div className="flex flex-wrap gap-1.5">{k.riskFactors.map((f) => <span key={f} className="chip bg-rose-500/12 text-rose-200 !py-1"><AlertTriangle size={11} />{f}</span>)}</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="card card-pad">
          <div className="font-bold mb-3">{k.kind === 'KYB' ? t('kyb.company') : t('kyc.personal')}</div>
          {Object.entries(k.data).filter(([, v]) => v !== '' && v !== undefined && typeof v !== 'object').map(([key, v]) => <Row key={key} k={<span className="text-xs">{key}</span>} v={<span className="text-xs">{key === 'nationality' || key === 'country' ? countryName(String(v)) : String(v)}</span>} />)}
        </div>
        <div className="card card-pad">
          <div className="font-bold mb-3">{t('adm.screening')}</div>
          <Row k={t('scr.sanctions')} v={k.screening.sanctions.length ? <span className="text-rose-300 text-xs">{k.screening.sanctions.length} hit(s)</span> : <span className="text-mint-400 text-xs">{t('scr.clear')}</span>} />
          {k.screening.sanctions.map((s) => <div key={s} className="text-[11px] text-rose-200 pl-2">• {s}</div>)}
          <Row k="PEP" v={k.screening.pep ? <span className="text-amber-300 text-xs">YES</span> : <span className="text-mint-400 text-xs">NO</span>} />
          <Row k={t('scr.adverse')} v={k.screening.adverseMedia.length ? <span className="text-rose-300 text-xs">{k.screening.adverseMedia.length}</span> : <span className="text-mint-400 text-xs">0</span>} />
          {k.screening.adverseMedia.map((s) => <div key={s} className="text-[11px] text-rose-200 pl-2">• {s}</div>)}
          <Row k={t('adm.lists')} v={<span className="text-xs">{k.screening.watchlists} (OFAC · UN · EU · UK HMT · COAF · Interpol)</span>} />
          {k.liveness && <>
            <div className="font-bold mt-4 mb-2 flex items-center gap-2"><ScanFace size={16} />Liveness</div>
            <Row k="Score" v={<span className={k.liveness.score < 0.85 ? 'text-rose-300' : 'text-mint-400'}>{(k.liveness.score * 100).toFixed(1)}%</span>} />
            <Row k="Face match" v={<span className={k.liveness.faceMatch < 0.85 ? 'text-rose-300' : 'text-mint-400'}>{(k.liveness.faceMatch * 100).toFixed(1)}%</span>} />
            <Row k="Anti-spoof / deepfake" v={k.liveness.spoofCheck ? '✓' : <span className="text-rose-300">✕</span>} />
          </>}
        </div>
      </div>
      {k.ubos && (
        <div className="card card-pad"><div className="font-bold mb-3 flex items-center gap-2"><Users size={16} />{t('kyb.ubos')}</div>
          <table className="tbl"><thead><tr><th>{t('kyc.fullName')}</th><th>%</th><th>{t('kyc.country')}</th><th>PEP</th><th>Doc</th><th>{t('scr.sanctions')}</th></tr></thead>
            <tbody>{k.ubos.map((b) => { const hit = db.rules.sanctionsList.some((s) => s.toLowerCase().split(' ').filter((x) => x.length > 3).some((tok) => b.name.toLowerCase().includes(tok))); return <tr key={b.name}><td className="font-semibold">{b.name}</td><td>{b.pct}%</td><td className={db.rules.highRiskCountries.includes(b.country) ? 'text-rose-300' : ''}>{b.country}</td><td>{b.pep ? <span className="text-amber-300">YES</span> : 'no'}</td><td className="text-xs">{b.doc}</td><td>{hit ? <span className="text-rose-300 text-xs">POSSIBLE HIT</span> : <span className="text-mint-400 text-xs">clear</span>}</td></tr> })}</tbody></table>
        </div>
      )}
      <div className="card card-pad">
        <div className="font-bold mb-3 flex items-center gap-2"><FileText size={16} />{t('adm.documents')}</div>
        <div className="grid sm:grid-cols-2 gap-3">
          {k.docs.map((d) => (
            <div key={d.type + d.name} className="rounded-2xl bg-ink-900 border border-white/5 p-3">
              <div className="flex justify-between items-center"><div className="text-sm font-semibold">{t('doc.' + d.type)}</div><Status s={d.status} /></div>
              <div className="text-[11px] text-ink-400 mb-2">{d.name}</div>
              <div className="flex flex-wrap gap-1">{Object.entries(d.checks).map(([c, ok]) => <span key={c} className={`chip ${ok ? 'bg-mint-500/10 text-mint-400' : 'bg-rose-500/12 text-rose-300'}`}>{ok ? '✓' : '✕'} {c}</span>)}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="card card-pad">
        <div className="font-bold mb-3">{t('adm.notes')}</div>
        {k.notes.map((n, i) => <div key={i} className="text-xs py-1.5 border-b border-white/5"><b>{n.by}</b> · {fmtDate(n.ts)}: {n.text}</div>)}
        {k.reviewer && <div className="text-xs text-ink-400 mt-2">{t('adm.decidedBy')}: {k.reviewer} {k.decidedAt && '· ' + fmtDate(k.decidedAt)}</div>}
        {open && <>
          <textarea className="input !h-20 py-3 mt-3" placeholder={t('adm.decisionNote')} value={note} onChange={(e) => setNote(e.target.value)} />
          {(k.riskLevel === 'critical' || k.riskLevel === 'high') && <div className="text-[11px] text-amber-300 mt-2">{t('adm.eddRequired')}</div>}
          <div className="grid grid-cols-3 gap-2 mt-3">
            <button onClick={() => decide('approved')} className="btn-mint"><Check size={16} />{t('adm.approve')}</button>
            <button onClick={() => decide('info_requested')} className="btn-ghost"><HelpCircle size={16} />{t('adm.requestInfo')}</button>
            <button onClick={() => decide('rejected')} className="btn-danger"><X size={16} />{t('adm.reject')}</button>
          </div>
        </>}
      </div>
    </div>
  )
}
