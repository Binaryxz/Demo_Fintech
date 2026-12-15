import type { Card } from '../lib/types'
import { LogoMark } from './ui'

const DESIGNS: Record<Card['design'], string> = {
  aurora: 'linear-gradient(135deg,#7b61ff 0%,#4c35c9 50%,#00b8a3 120%)',
  midnight: 'linear-gradient(135deg,#1b1e2e 0%,#0b0c14 60%,#2b2350 120%)',
  mint: 'linear-gradient(135deg,#00e0c6 0%,#0f766e 70%,#064e3b 120%)',
  metal: 'linear-gradient(135deg,#d4d4d8 0%,#71717a 45%,#e4e4e7 80%,#52525b 120%)',
  gold: 'linear-gradient(135deg,#fde68a 0%,#b45309 60%,#fcd34d 120%)',
}

export function BankCard({ card, reveal, small }: { card: Pick<Card, 'design' | 'brand' | 'pan' | 'exp' | 'cvv' | 'holder' | 'kind' | 'status' | 'form' | 'label'>; reveal?: boolean; small?: boolean }) {
  const dark = card.design === 'metal' || card.design === 'gold'
  const pan = reveal ? card.pan.replace(/(.{4})/g, '$1 ').trim() : `•••• •••• •••• ${card.pan.slice(-4)}`
  return (
    <div className={`relative overflow-hidden rounded-[22px] aspect-[1.586] ${small ? 'w-full max-w-[260px]' : 'w-full max-w-[380px]'} shadow-[0_30px_60px_-20px_rgba(0,0,0,.8)] select-none`} style={{ background: DESIGNS[card.design] }}>
      <div className="absolute -right-16 -top-16 size-56 rounded-full bg-white/10 blur-2xl" />
      <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(115deg,#fff 0 1px,transparent 1px 9px)' }} />
      {card.status === 'frozen' && <div className="absolute inset-0 backdrop-blur-[2px] bg-sky-200/20 z-10 grid place-items-center text-white font-bold tracking-widest text-sm">❄ FROZEN</div>}
      <div className={`relative h-full flex flex-col justify-between ${small ? 'p-4' : 'p-5'} ${dark ? 'text-ink-900' : 'text-white'}`}>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <LogoMark size={small ? 22 : 28} />
            <div className={`font-extrabold tracking-tight ${small ? 'text-sm' : 'text-base'}`}>veltra</div>
          </div>
          <div className="text-right">
            <div className={`text-[10px] font-bold uppercase tracking-widest ${dark ? 'opacity-70' : 'opacity-80'}`}>{card.kind === 'crypto' ? 'Crypto' : 'Debit'} · {card.form}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className={`rounded-md ${small ? 'w-8 h-6' : 'w-10 h-7'}`} style={{ background: 'linear-gradient(135deg,#fde68a,#ca8a04)' }} />
          <svg width="20" height="20" viewBox="0 0 24 24" className="opacity-80" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8.5 16.5a6 6 0 0 0 0-9M12 19a10 10 0 0 0 0-14M15.5 21.5a13.5 13.5 0 0 0 0-19" /></svg>
        </div>
        <div>
          <div className={`font-mono tracking-[0.12em] ${small ? 'text-sm' : 'text-lg'} font-semibold`}>{pan}</div>
          <div className="flex items-end justify-between mt-2">
            <div className="text-[10px] leading-tight">
              <div className="uppercase opacity-70">{card.holder}</div>
              <div className="font-mono mt-0.5">{reveal ? `${card.exp}  CVV ${card.cvv}` : `${card.exp}  CVV •••`}</div>
            </div>
            {card.brand === 'VISA' ? <div className={`font-black italic ${small ? 'text-lg' : 'text-2xl'} tracking-tight`}>VISA</div> : (
              <div className="flex"><div className={`${small ? 'size-6' : 'size-8'} rounded-full bg-[#eb001b]`} /><div className={`${small ? 'size-6 -ml-2.5' : 'size-8 -ml-3'} rounded-full bg-[#f79e1b] mix-blend-screen`} /></div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
