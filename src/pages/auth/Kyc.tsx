import { useEffect, useRef, useState } from 'react'
import { useNavigate, Navigate, Link } from 'react-router-dom'
import { Camera, FileText, IdCard, ScanFace, ShieldCheck, Check, X, Loader2, Upload, Building2, Users, Plus, Trash2, Home, AlertTriangle, LogOut } from 'lucide-react'
import { Logo, Field, Status } from '../../components/ui'
import LangSwitch from '../../components/LangSwitch'
import { useT } from '../../lib/i18n'
import { useSession, logout } from '../../lib/auth'
import { audit, findUser, getDB, mutate, patchUser, uid, useDB } from '../../lib/store'
import { COUNTRIES } from '../../lib/assets'
import { scoreOnboarding, screenName } from '../../lib/compliance'
import { genCNPJ, genCPF, maskCNPJ, maskCPF, validCNPJ, validCPF } from '../../lib/validators'
import type { KycApp, KycDoc } from '../../lib/types'

type Ubo = { name: string; pct: number; country: string; pep: boolean; doc: string }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default function Kyc() {
  const s = useSession()
  const db = useDB()
  const u = findUser(db, s?.userId)
  const nav = useNavigate()
  const { t } = useT()
  if (!s || !u) return <Navigate to="/login" replace />
  return (
    <div className="min-h-dvh bg-[#0b0c10]">
      <header className="flex items-center gap-4 px-5 h-16 max-w-2xl mx-auto">
        <Logo size={26} sub={u.type === 'business' ? 'KYB' : 'KYC'} />
        <div className="ml-auto flex gap-2"><LangSwitch /><button onClick={() => { logout(); nav('/login') }} aria-label="Log out" className="grid place-items-center size-10 rounded-full hover:bg-white/10 cursor-pointer"><LogOut size={18} /></button></div>
      </header>
      <div className="max-w-xl mx-auto px-6 pt-4 pb-12">
        <KycWizard mode={u.type === 'business' ? 'KYB' : 'KYC'} onDone={() => nav('/app')} bare />
        {u.kycStatus !== 'none' && <div className="text-center mt-6"><Link to="/app" className="text-[15px] text-white/60 underline underline-offset-4">{t('common.back')}</Link></div>}
      </div>
    </div>
  )
}

export function KycWizard({ mode, onDone, bare }: { mode: 'KYC' | 'KYB'; onDone: () => void; bare?: boolean }) {
  const { t } = useT()
  const s = useSession()!
  const u = findUser(getDB(), s.userId)!
  const steps = mode === 'KYC' ? ['intro', 'personal', 'document', 'liveness', 'address', 'screening'] : ['intro', 'company', 'ubos', 'companyDocs', 'document', 'liveness', 'screening']
  const [step, setStep] = useState(0)
  const [p, setP] = useState({ fullName: u.name, dob: '', nationality: u.country, taxId: '', address: '', city: '', zip: '', occupation: '', sourceOfFunds: 'salary', expectedMonthlyUSD: 3000, purpose: 'everyday', pep: false, usPerson: false })
  const [c, setC] = useState({ legalName: u.businessName ?? '', tradeName: '', taxId: '', incorporationDate: '', legalForm: 'LTDA', country: u.country, address: '', industry: 'Retail', website: '', expectedMonthlyUSD: 50000, sourceOfFunds: 'business_revenue', employees: '1-10' })
  const [ubos, setUbos] = useState<Ubo[]>([{ name: u.name, pct: 100, country: u.country, pep: false, doc: '' }])
  const [docType, setDocType] = useState('passport')
  const [docs, setDocs] = useState<KycDoc[]>([])
  const [liveness, setLiveness] = useState<KycApp['liveness']>()
  const cur = steps[step]
  const next = () => setStep((x) => Math.min(steps.length - 1, x + 1))
  const back = () => setStep((x) => Math.max(0, x - 1))

  const personalOk = p.fullName.length > 3 && p.dob && (p.nationality !== 'BR' || validCPF(p.taxId)) && p.taxId && p.address && p.occupation
  const companyOk = c.legalName.length > 2 && (c.country !== 'BR' || validCNPJ(c.taxId)) && c.taxId && c.incorporationDate && c.address
  const uboSum = ubos.reduce((a, b) => a + (+b.pct || 0), 0)
  const ubosOk = ubos.every((x) => x.name && x.doc) && uboSum <= 100 && uboSum >= 75

  return (
    <div className={bare ? 'fade-up kyc-bare' : 'card card-pad fade-up'}>
      <div className="flex gap-1.5 mb-8">{steps.map((_, i) => <div key={i} className={`h-1 flex-1 rounded-full transition-colors ${i <= step ? 'bg-white' : 'bg-white/10'}`} />)}</div>
      <div className="text-[11px] uppercase tracking-widest text-ink-400 font-semibold mb-1">{t('kyc.step', { a: step + 1, b: steps.length })}</div>

      {cur === 'intro' && (
        <div>
          <h2 className="text-2xl font-extrabold">{t(mode === 'KYC' ? 'kyc.introTitle' : 'kyb.introTitle')}</h2>
          <p className="text-sm text-ink-300 mt-2">{t(mode === 'KYC' ? 'kyc.introSub' : 'kyb.introSub')}</p>
          <div className="grid sm:grid-cols-2 gap-3 mt-6">
            {(mode === 'KYC' ? [[<IdCard />, 'kyc.need.doc'], [<ScanFace />, 'kyc.need.selfie'], [<Home />, 'kyc.need.address'], [<ShieldCheck />, 'kyc.need.screen']] : [[<Building2 />, 'kyb.need.company'], [<Users />, 'kyb.need.ubo'], [<FileText />, 'kyb.need.docs'], [<ScanFace />, 'kyb.need.rep']]).map(([i, k]: any) => (
              <div key={k} className="flex gap-3 items-center rounded-2xl bg-ink-900 border border-white/5 p-4"><span className="text-brand-300">{i}</span><span className="text-sm">{t(k)}</span></div>
            ))}
          </div>
          <div className="text-xs text-ink-400 mt-6 leading-relaxed">{t('kyc.privacy')}</div>
          <button onClick={next} className="btn-primary w-full mt-6 h-12">{t('kyc.start')}</button>
        </div>
      )}

      {cur === 'personal' && (
        <div>
          <h2 className="text-xl font-extrabold mb-5">{t('kyc.personal')}</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2"><Field label={t('kyc.fullName')}><input className="input" value={p.fullName} onChange={(e) => setP({ ...p, fullName: e.target.value })} /></Field></div>
            <Field label={t('kyc.dob')}><input className="input" type="date" value={p.dob} onChange={(e) => setP({ ...p, dob: e.target.value })} /></Field>
            <Field label={t('kyc.nationality')}><select className="input" value={p.nationality} onChange={(e) => setP({ ...p, nationality: e.target.value })}>{COUNTRIES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
            <Field label={p.nationality === 'BR' ? 'CPF' : t('kyc.taxId')} hint={p.nationality === 'BR' && p.taxId && !validCPF(p.taxId) ? <span className="text-rose-300">{t('kyc.invalidCpf')}</span> : p.nationality === 'BR' ? <button type="button" className="text-brand-300" onClick={() => setP({ ...p, taxId: genCPF() })}>{t('kyc.genDemo')}</button> : undefined}>
              <input className="input" value={p.taxId} onChange={(e) => setP({ ...p, taxId: p.nationality === 'BR' ? maskCPF(e.target.value) : e.target.value })} />
            </Field>
            <Field label={t('kyc.occupation')}><input className="input" value={p.occupation} onChange={(e) => setP({ ...p, occupation: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Field label={t('kyc.address')}><input className="input" value={p.address} onChange={(e) => setP({ ...p, address: e.target.value })} /></Field></div>
            <Field label={t('kyc.city')}><input className="input" value={p.city} onChange={(e) => setP({ ...p, city: e.target.value })} /></Field>
            <Field label={t('kyc.zip')}><input className="input" value={p.zip} onChange={(e) => setP({ ...p, zip: e.target.value })} /></Field>
            <Field label={t('kyc.sof')}><select className="input" value={p.sourceOfFunds} onChange={(e) => setP({ ...p, sourceOfFunds: e.target.value })}>{['salary', 'business', 'investments', 'inheritance', 'crypto', 'other'].map((x) => <option key={x} value={x}>{t('sof.' + x)}</option>)}</select></Field>
            <Field label={t('kyc.expected')}><select className="input" value={p.expectedMonthlyUSD} onChange={(e) => setP({ ...p, expectedMonthlyUSD: +e.target.value })}>{[1000, 3000, 10000, 50000, 150000].map((x) => <option key={x} value={x}>≤ USD {x.toLocaleString()}</option>)}</select></Field>
            <div className="sm:col-span-2"><Field label={t('kyc.purpose')}><select className="input" value={p.purpose} onChange={(e) => setP({ ...p, purpose: e.target.value })}>{['everyday', 'travel', 'savings', 'crypto', 'remittance', 'business'].map((x) => <option key={x} value={x}>{t('purpose.' + x)}</option>)}</select></Field></div>
          </div>
          <label className="flex gap-3 mt-5 text-sm text-ink-300 cursor-pointer"><input type="checkbox" checked={p.pep} onChange={(e) => setP({ ...p, pep: e.target.checked })} className="mt-1 accent-brand-500" />{t('kyc.pepDecl')}</label>
          <label className="flex gap-3 mt-3 text-sm text-ink-300 cursor-pointer"><input type="checkbox" checked={p.usPerson} onChange={(e) => setP({ ...p, usPerson: e.target.checked })} className="mt-1 accent-brand-500" />{t('kyc.fatca')}</label>
          <Nav back={back} next={next} ok={!!personalOk} />
        </div>
      )}

      {cur === 'company' && (
        <div>
          <h2 className="text-xl font-extrabold mb-5">{t('kyb.company')}</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2"><Field label={t('kyb.legalName')}><input className="input" value={c.legalName} onChange={(e) => setC({ ...c, legalName: e.target.value })} /></Field></div>
            <Field label={t('kyb.tradeName')}><input className="input" value={c.tradeName} onChange={(e) => setC({ ...c, tradeName: e.target.value })} /></Field>
            <Field label={t('kyc.country')}><select className="input" value={c.country} onChange={(e) => setC({ ...c, country: e.target.value })}>{COUNTRIES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
            <Field label={c.country === 'BR' ? 'CNPJ' : t('kyb.regNumber')} hint={c.country === 'BR' && c.taxId && !validCNPJ(c.taxId) ? <span className="text-rose-300">{t('kyb.invalidCnpj')}</span> : c.country === 'BR' ? <button type="button" className="text-brand-300" onClick={() => setC({ ...c, taxId: genCNPJ() })}>{t('kyc.genDemo')}</button> : undefined}>
              <input className="input" value={c.taxId} onChange={(e) => setC({ ...c, taxId: c.country === 'BR' ? maskCNPJ(e.target.value) : e.target.value })} />
            </Field>
            <Field label={t('kyb.incorporation')}><input className="input" type="date" value={c.incorporationDate} onChange={(e) => setC({ ...c, incorporationDate: e.target.value })} /></Field>
            <Field label={t('kyb.legalForm')}><select className="input" value={c.legalForm} onChange={(e) => setC({ ...c, legalForm: e.target.value })}>{['LTDA', 'S.A.', 'MEI', 'EIRELI', 'LLC', 'Ltd', 'GmbH', 'S.L.', '有限公司'].map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label={t('kyb.industry')}><select className="input" value={c.industry} onChange={(e) => setC({ ...c, industry: e.target.value })}>{['Retail', 'Food & Beverage', 'E-commerce', 'Software / SaaS', 'Import / Export', 'Professional services', 'Crypto / VASP', 'Money services (MSB)', 'Gambling', 'Real estate'].map((x) => <option key={x}>{x}</option>)}</select></Field>
            <div className="sm:col-span-2"><Field label={t('kyc.address')}><input className="input" value={c.address} onChange={(e) => setC({ ...c, address: e.target.value })} /></Field></div>
            <Field label="Website"><input className="input" value={c.website} onChange={(e) => setC({ ...c, website: e.target.value })} /></Field>
            <Field label={t('kyb.employees')}><select className="input" value={c.employees} onChange={(e) => setC({ ...c, employees: e.target.value })}>{['1-10', '11-50', '51-250', '250+'].map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label={t('kyc.expected')}><select className="input" value={c.expectedMonthlyUSD} onChange={(e) => setC({ ...c, expectedMonthlyUSD: +e.target.value })}>{[10000, 50000, 250000, 1000000].map((x) => <option key={x} value={x}>≤ USD {x.toLocaleString()}</option>)}</select></Field>
            <Field label={t('kyc.sof')}><select className="input" value={c.sourceOfFunds} onChange={(e) => setC({ ...c, sourceOfFunds: e.target.value })}>{['business_revenue', 'investments', 'loans', 'crypto', 'other'].map((x) => <option key={x} value={x}>{t('sof.' + x)}</option>)}</select></Field>
          </div>
          <Nav back={back} next={next} ok={!!companyOk} />
        </div>
      )}

      {cur === 'ubos' && (
        <div>
          <h2 className="text-xl font-extrabold">{t('kyb.ubos')}</h2>
          <p className="text-sm text-ink-300 mt-1 mb-5">{t('kyb.ubosSub')}</p>
          <div className="space-y-3">
            {ubos.map((b, i) => (
              <div key={i} className="rounded-2xl bg-ink-900 border border-white/5 p-4 grid sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4"><Field label={t('kyc.fullName')}><input className="input" value={b.name} onChange={(e) => setUbos(ubos.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} /></Field></div>
                <div className="sm:col-span-2"><Field label="%"><input className="input" type="number" value={b.pct} onChange={(e) => setUbos(ubos.map((x, j) => j === i ? { ...x, pct: +e.target.value } : x))} /></Field></div>
                <div className="sm:col-span-2"><Field label={t('kyc.country')}><select className="input" value={b.country} onChange={(e) => setUbos(ubos.map((x, j) => j === i ? { ...x, country: e.target.value } : x))}>{COUNTRIES.map(([k]) => <option key={k}>{k}</option>)}</select></Field></div>
                <div className="sm:col-span-3"><Field label={t('kyb.uboDoc')}><input className="input" value={b.doc} onChange={(e) => setUbos(ubos.map((x, j) => j === i ? { ...x, doc: e.target.value } : x))} /></Field></div>
                <div className="sm:col-span-1 flex sm:flex-col items-center gap-2 pb-2">
                  <label className="text-[10px] flex items-center gap-1 cursor-pointer"><input type="checkbox" className="accent-brand-500" checked={b.pep} onChange={(e) => setUbos(ubos.map((x, j) => j === i ? { ...x, pep: e.target.checked } : x))} />PEP</label>
                  {ubos.length > 1 && <button onClick={() => setUbos(ubos.filter((_, j) => j !== i))} className="text-rose-300 cursor-pointer"><Trash2 size={15} /></button>}
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between mt-4">
            <button onClick={() => setUbos([...ubos, { name: '', pct: 0, country: c.country, pep: false, doc: '' }])} className="btn-ghost btn-sm"><Plus size={14} />{t('kyb.addUbo')}</button>
            <div className={`text-sm font-semibold ${uboSum >= 75 && uboSum <= 100 ? 'text-mint-400' : 'text-amber-300'}`}>{t('kyb.declared')}: {uboSum}%</div>
          </div>
          <Nav back={back} next={next} ok={ubosOk} />
        </div>
      )}

      {cur === 'companyDocs' && (
        <DocsStep title={t('kyb.docs')} items={['articles_of_association', 'registry_certificate', 'ubo_register', 'proof_of_address', 'license']} optional={['license']} onDone={(d) => { setDocs((x) => [...x, ...d]); next() }} back={back} />
      )}

      {cur === 'document' && (
        <div>
          <h2 className="text-xl font-extrabold">{t('kyc.document')}</h2>
          <p className="text-sm text-ink-300 mt-1 mb-5">{t('kyc.documentSub')}</p>
          <div className="grid grid-cols-3 gap-2 mb-5">
            {['passport', 'national_id', 'driver_license'].map((d) => <button key={d} onClick={() => setDocType(d)} className={`rounded-2xl border px-3 py-3 text-xs font-semibold cursor-pointer ${docType === d ? 'border-brand-500 bg-brand-500/10' : 'border-white/10'}`}>{t('doc.' + d)}</button>)}
          </div>
          <DocsStep title="" items={docType === 'passport' ? ['passport'] : [docType + '_front', docType + '_back']} onDone={(d) => { setDocs((x) => [...x, ...d]); next() }} back={back} idDoc />
        </div>
      )}

      {cur === 'liveness' && <LivenessStep onDone={(l) => { setLiveness(l); next() }} back={back} />}

      {cur === 'address' && <DocsStep title={t('kyc.addressProof')} sub={t('kyc.addressProofSub')} items={['proof_of_address']} onDone={(d) => { setDocs((x) => [...x, ...d]); next() }} back={back} skippable />}

      {cur === 'screening' && <ScreeningStep mode={mode} p={p} c={c} ubos={ubos} docs={docs} liveness={liveness} onDone={onDone} />}
    </div>
  )
}

function Nav({ back, next, ok }: { back: () => void; next: () => void; ok: boolean }) {
  const { t } = useT()
  return <div className="flex gap-3 mt-8"><button onClick={back} className="btn-ghost flex-1">{t('common.back')}</button><button disabled={!ok} onClick={next} className="btn-primary flex-[2]">{t('common.continue')}</button></div>
}

const CHECKS: Record<string, string[]> = {
  id: ['ocr', 'mrz', 'expiry', 'tamper', 'font', 'hologram', 'blacklist'],
  company: ['registryMatch', 'signatures', 'recent', 'ocr'],
  address: ['nameMatch', 'recent', 'ocr'],
}

function DocsStep({ title, sub, items, optional = [], onDone, back, idDoc, skippable }: { title: string; sub?: string; items: string[]; optional?: string[]; onDone: (d: KycDoc[]) => void; back: () => void; idDoc?: boolean; skippable?: boolean }) {
  const { t } = useT()
  const [files, setFiles] = useState<Record<string, { name: string; preview?: string }>>({})
  const [analyzing, setAnalyzing] = useState(false)
  const [results, setResults] = useState<KycDoc[] | null>(null)
  const [progress, setProgress] = useState<string[]>([])
  const pick = (k: string, f?: File) => {
    if (!f) return
    if (f.size > 10 * 1024 * 1024) return
    const rd = new FileReader()
    rd.onload = () => setFiles((x) => ({ ...x, [k]: { name: f.name, preview: f.type.startsWith('image/') ? String(rd.result) : undefined } }))
    rd.readAsDataURL(f)
  }
  const sample = (k: string) => setFiles((x) => ({ ...x, [k]: { name: `sample_${k}.jpg` } }))
  const required = items.filter((i) => !optional.includes(i))
  const ready = required.every((k) => files[k])
  const analyze = async () => {
    setAnalyzing(true)
    const kind = idDoc ? 'id' : items.includes('proof_of_address') && items.length === 1 ? 'address' : 'company'
    const out: KycDoc[] = []
    for (const k of items.filter((i) => files[i])) {
      const checks: Record<string, boolean> = {}
      for (const c of CHECKS[kind]) {
        setProgress((p) => [...p, `${t('doc.' + k)} · ${t('chk.' + c)}`])
        await sleep(220)
        checks[c] = true
      }
      out.push({ type: k, name: files[k].name, status: 'ok', checks, preview: files[k].preview?.slice(0, 200) })
    }
    setResults(out)
    setAnalyzing(false)
  }
  return (
    <div>
      {title && <h2 className="text-xl font-extrabold">{title}</h2>}
      {sub && <p className="text-sm text-ink-300 mt-1">{sub}</p>}
      <div className="grid sm:grid-cols-2 gap-3 mt-5">
        {items.map((k) => (
          <div key={k} className={`rounded-2xl border border-dashed p-4 ${files[k] ? 'border-mint-500/50 bg-mint-500/5' : 'border-white/15'}`}>
            <div className="flex items-center justify-between"><div className="text-sm font-semibold">{t('doc.' + k)}{optional.includes(k) && <span className="text-ink-400 font-normal"> ({t('common.optional')})</span>}</div>{files[k] && <Check size={16} className="text-mint-400" />}</div>
            {files[k]?.preview && <img src={files[k].preview} className="mt-3 h-28 w-full object-cover rounded-xl" />}
            {files[k] && !files[k].preview && <div className="mt-3 h-28 rounded-xl bg-ink-900 grid place-items-center text-xs text-ink-400"><FileText /> {files[k].name}</div>}
            <div className="flex gap-2 mt-3">
              <label className="btn-ghost btn-sm flex-1 cursor-pointer"><Upload size={14} />{t('common.upload')}<input type="file" accept="image/*,application/pdf" capture={idDoc ? 'environment' : undefined} className="hidden" onChange={(e) => pick(k, e.target.files?.[0])} /></label>
              <button onClick={() => sample(k)} className="btn-ghost btn-sm">{t('kyc.sample')}</button>
            </div>
          </div>
        ))}
      </div>
      {(analyzing || results) && (
        <div className="mt-5 rounded-2xl bg-ink-900 border border-white/5 p-4 max-h-56 overflow-y-auto text-xs space-y-1.5 font-mono">
          {progress.map((x, i) => <div key={i} className="flex items-center gap-2 text-ink-200"><Check size={12} className="text-mint-400" />{x}</div>)}
          {analyzing && <div className="flex items-center gap-2 text-brand-300"><Loader2 size={12} className="animate-spin" />{t('kyc.analyzing')}</div>}
        </div>
      )}
      <div className="flex gap-3 mt-8">
        <button onClick={back} className="btn-ghost flex-1">{t('common.back')}</button>
        {skippable && !ready && <button onClick={() => onDone([])} className="btn-ghost flex-1">{t('common.skip')}</button>}
        {!results ? <button disabled={!ready || analyzing} onClick={analyze} className="btn-primary flex-[2]">{analyzing ? <Loader2 size={16} className="animate-spin" /> : <ScanFace size={16} />}{t('kyc.verifyDocs')}</button>
          : <button onClick={() => onDone(results)} className="btn-primary flex-[2]">{t('common.continue')}</button>}
      </div>
    </div>
  )
}

function LivenessStep({ onDone, back }: { onDone: (l: NonNullable<KycApp['liveness']>) => void; back: () => void }) {
  const { t } = useT()
  const video = useRef<HTMLVideoElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [camErr, setCamErr] = useState(false)
  const [phase, setPhase] = useState(-1)
  const prompts = ['live.center', 'live.left', 'live.right', 'live.blink', 'live.smile']
  useEffect(() => () => stream?.getTracks().forEach((tr) => tr.stop()), [stream])
  const startCam = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      setStream(s)
      if (video.current) { video.current.srcObject = s; await video.current.play() }
    } catch { setCamErr(true) }
  }
  const run = async () => {
    for (let i = 0; i < prompts.length; i++) { setPhase(i); await sleep(1100) }
    setPhase(prompts.length)
    stream?.getTracks().forEach((tr) => tr.stop())
    const score = 0.94 + Math.random() * 0.05
    await sleep(600)
    onDone({ score: +score.toFixed(3), passed: true, faceMatch: +(0.9 + Math.random() * 0.08).toFixed(3), spoofCheck: true })
  }
  return (
    <div>
      <h2 className="text-xl font-extrabold">{t('kyc.liveness')}</h2>
      <p className="text-sm text-ink-300 mt-1">{t('kyc.livenessSub')}</p>
      <div className="relative mx-auto mt-6 w-64 h-80 rounded-[50%] overflow-hidden border-4 border-brand-500/60 bg-ink-900 grid place-items-center">
        <video ref={video} muted playsInline className={`absolute inset-0 w-full h-full object-cover -scale-x-100 ${stream ? '' : 'hidden'}`} />
        {!stream && <ScanFace size={80} className="text-ink-500" />}
        {phase >= 0 && phase < prompts.length && <div className="absolute left-0 right-0 h-0.5 bg-mint-400 shadow-[0_0_20px_#6fbafc] scan-line" />}
        {phase === prompts.length && <div className="absolute inset-0 bg-mint-500/20 grid place-items-center"><Check size={60} className="text-mint-400" /></div>}
      </div>
      <div className="text-center mt-4 h-6 font-semibold text-mint-300">{phase >= 0 && phase < prompts.length ? t(prompts[phase]) : ''}</div>
      {camErr && <div className="text-xs text-amber-300 text-center mt-2">{t('kyc.noCam')}</div>}
      <div className="text-[11px] text-ink-400 text-center mt-2">{t('kyc.livenessTech')}</div>
      <div className="flex gap-3 mt-6">
        <button onClick={back} className="btn-ghost flex-1">{t('common.back')}</button>
        {!stream && !camErr && <button onClick={startCam} className="btn-ghost flex-1"><Camera size={16} />{t('kyc.openCam')}</button>}
        <button disabled={phase >= 0} onClick={run} className="btn-primary flex-[2]"><ScanFace size={16} />{t('kyc.startLiveness')}</button>
      </div>
    </div>
  )
}

function ScreeningStep({ mode, p, c, ubos, docs, liveness, onDone }: { mode: 'KYC' | 'KYB'; p: any; c: any; ubos: Ubo[]; docs: KycDoc[]; liveness?: KycApp['liveness']; onDone: () => void }) {
  const { t } = useT()
  const s = useSession()!
  const [lines, setLines] = useState<{ k: string; ok: boolean; info?: string }[]>([])
  const [result, setResult] = useState<KycApp | null>(null)
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    ;(async () => {
      const d = getDB()
      const names = mode === 'KYC' ? [p.fullName] : [c.legalName, ...ubos.map((x) => x.name)]
      const hits = names.flatMap((n) => screenName(n, d.rules.sanctionsList).map((h) => `${n} ↔ ${h.entry} (${h.score}%)`))
      const country = mode === 'KYC' ? p.nationality : c.country
      const pep = mode === 'KYC' ? p.pep : ubos.some((x) => x.pep)
      const adverse = /fraud|launder|lavado|scam/i.test(names.join(' ')) ? ['Adverse media match'] : []
      const checks: { k: string; ok: boolean; info?: string }[] = [
        { k: 'scr.sanctions', ok: hits.length === 0, info: hits[0] },
        { k: 'scr.pep', ok: !pep, info: pep ? 'PEP' : undefined },
        { k: 'scr.adverse', ok: adverse.length === 0 },
        { k: 'scr.country', ok: !d.rules.highRiskCountries.includes(country), info: country },
        { k: 'scr.duplicate', ok: true },
        { k: 'scr.device', ok: true },
        { k: 'scr.email', ok: true },
        ...(mode === 'KYB' ? [{ k: 'scr.registry', ok: true }, { k: 'scr.ubo', ok: !ubos.some((x) => d.rules.highRiskCountries.includes(x.country)) }] : []),
      ]
      for (const ch of checks) { await sleep(450); setLines((x) => [...x, ch]) }
      const sc = scoreOnboarding({ country, pep, sanctionsHits: hits.length, adverse: adverse.length, docOk: docs.every((x) => x.status === 'ok'), liveness: liveness?.score, occupation: p.occupation, industry: mode === 'KYB' ? c.industry : undefined, sourceOfFunds: mode === 'KYC' ? p.sourceOfFunds : c.sourceOfFunds, expectedUSD: mode === 'KYC' ? p.expectedMonthlyUSD : c.expectedMonthlyUSD, uboHighRisk: ubos.some((x) => d.rules.highRiskCountries.includes(x.country)) }, d.rules)
      await sleep(500)
      const embargo = d.rules.sanctionedCountries.includes(country)
      const status: KycApp['status'] = embargo ? 'rejected' : sc.score < 55 ? 'approved' : 'review'
      const hasAddress = docs.some((x) => x.type === 'proof_of_address')
      const level = (mode === 'KYB' ? 3 : hasAddress ? 3 : 2) as 1 | 2 | 3
      const app: KycApp = {
        id: uid('kyc'), userId: s.userId, kind: mode, status, level, submittedAt: Date.now(), decidedAt: status !== 'review' ? Date.now() : undefined, reviewer: status !== 'review' ? 'auto-decision-engine' : undefined,
        data: mode === 'KYC' ? p : c, docs, liveness, ubos: mode === 'KYB' ? ubos : undefined,
        screening: { sanctions: hits, pep, adverseMedia: adverse, watchlists: 1200 + Math.floor(Math.random() * 300) },
        riskScore: sc.score, riskLevel: sc.level, riskFactors: sc.factors, notes: [],
      }
      mutate((dd) => {
        dd.kyc.push(app)
        patchUser(dd, s.userId, (uu) => ({
          kycStatus: status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : 'review',
          kycLevel: status === 'approved' ? level : status === 'review' ? 1 : 0,
          status: status === 'approved' || status === 'review' ? 'active' : 'pending', riskScore: sc.score, riskLevel: sc.level, pep,
          name: mode === 'KYC' ? p.fullName : uu.name, dob: p.dob || uu.dob, docNumber: p.taxId || uu.docNumber, businessName: mode === 'KYB' ? c.legalName : uu.businessName,
          pixKeys: uu.pixKeys.length ? uu.pixKeys : [{ type: 'email', value: uu.email }, { type: 'random', value: crypto.randomUUID() }],
        }))
        audit(dd, 'kyc-engine', `${mode}_SUBMITTED`, s.userId, `score ${sc.score} → ${status}`)
      })
      setResult(app)
    })()
  }, [])
  return (
    <div>
      <h2 className="text-xl font-extrabold">{t('kyc.screening')}</h2>
      <p className="text-sm text-ink-300 mt-1 mb-5">{t('kyc.screeningSub')}</p>
      <div className="space-y-2">
        {lines.map((l) => (
          <div key={l.k} className="fade-up flex items-center justify-between rounded-xl bg-ink-900 border border-white/5 px-4 py-3 text-sm">
            <span className="flex items-center gap-2">{l.ok ? <Check size={16} className="text-mint-400" /> : <AlertTriangle size={16} className="text-amber-300" />}{t(l.k)}</span>
            <span className="text-xs text-ink-400 truncate max-w-[45%]">{l.info ?? (l.ok ? t('scr.clear') : '')}</span>
          </div>
        ))}
        {!result && <div className="flex items-center gap-2 text-sm text-brand-300 px-1 py-2"><Loader2 size={16} className="animate-spin" />{t('kyc.analyzing')}</div>}
      </div>
      {result && (
        <div className="mt-6 rounded-3xl p-6 text-center border border-white/10 bg-ink-900 fade-up">
          <div className={`mx-auto grid place-items-center size-16 rounded-full ${result.status === 'approved' ? 'bg-mint-500/15 text-mint-400' : result.status === 'review' ? 'bg-amber-500/15 text-amber-300' : 'bg-rose-500/15 text-rose-300'}`}>
            {result.status === 'approved' ? <Check size={32} /> : result.status === 'review' ? <Loader2 size={32} /> : <X size={32} />}
          </div>
          <div className="text-xl font-extrabold mt-4">{t('kycres.' + result.status)}</div>
          <p className="text-sm text-ink-300 mt-2">{t('kycres.' + result.status + '.d')}</p>
          <div className="flex justify-center gap-2 mt-4 flex-wrap"><Status s={result.status} /><Status s={result.riskLevel} /><span className="chip bg-ink-700 text-ink-200">Score {result.riskScore}/100</span><span className="chip bg-ink-700 text-ink-200">Level {result.level}</span></div>
          {result.status !== 'rejected' && <button onClick={onDone} className="btn-primary w-full mt-6 h-12">{t('kyc.goApp')}</button>}
        </div>
      )}
    </div>
  )
}
