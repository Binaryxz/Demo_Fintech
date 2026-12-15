import { useState } from 'react'
import { Globe } from 'lucide-react'
import { LANGS, setLang, useT } from '../lib/i18n'

export default function LangSwitch({ up }: { up?: boolean }) {
  const { lang } = useT()
  const [open, setOpen] = useState(false)
  const cur = LANGS.find((l) => l.code === lang)!
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="btn-ghost btn-sm !px-3"><Globe size={15} />{cur.flag} {cur.code.toUpperCase()}</button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className={`absolute right-0 ${up ? 'bottom-11' : 'top-11'} z-50 w-44 rounded-2xl border border-white/10 bg-ink-800 p-1.5 shadow-2xl`}>
            {LANGS.map((l) => (
              <button key={l.code} onClick={() => { setLang(l.code); setOpen(false) }} className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm cursor-pointer hover:bg-white/5 ${l.code === lang ? 'text-white font-semibold' : 'text-ink-300'}`}>
                <span>{l.flag}</span>{l.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
