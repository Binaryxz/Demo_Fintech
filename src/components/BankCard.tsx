import type { Card } from '../lib/types'
import { LogoMark } from './ui'

// Card skins built on the Veltra palette (305BF3 · 6FBAFC · D06978 · 4E5C75)
export const CARD_SKINS: Record<Card['design'], { bg: string; label: string; dot: string }> = {
  aurora: { label: 'Blue', dot: '#305bf3', bg: 'linear-gradient(118deg,#b9dcff 0%,#6fbafc 16%,#4479f6 42%,#305bf3 66%,#2246cf 100%)' },
  midnight: { label: 'Glass', dot: '#4e5c75', bg: 'linear-gradient(150deg,rgba(255,255,255,.16) 0%,rgba(255,255,255,.05) 55%,rgba(255,255,255,.09) 100%)' },
  mint: { label: 'Rose', dot: '#d06978', bg: 'linear-gradient(140deg,#e7a0aa 0%,#d06978 42%,#b4515f 100%)' },
  metal: { label: 'Slate', dot: '#9c9c9c', bg: 'linear-gradient(135deg,#9aa6ba 0%,#4e5c75 48%,#2b3240 100%)' },
  gold: { label: 'Gold', dot: '#d4a24c', bg: 'linear-gradient(135deg,#f3dca4 0%,#c99a45 48%,#8a6224 100%)' },
}

type CardLike = Pick<Card, 'design' | 'brand' | 'pan' | 'exp' | 'cvv' | 'holder' | 'kind' | 'status' | 'form' | 'label'>

const Sheen = () => <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(112deg,transparent 22%,rgba(255,255,255,.28) 38%,rgba(255,255,255,.06) 50%,transparent 62%)' }} />

function Network({ brand, small, dim }: { brand: Card['brand']; small?: boolean; dim?: boolean }) {
  if (brand === 'VISA') return <div className={`font-black italic tracking-tight ${small ? 'text-base' : 'text-xl'} ${dim ? 'text-white/70' : 'text-white'}`}>VISA</div>
  const s = small ? 'size-5' : 'size-7'
  return <div className="flex"><span className={`${s} rounded-full border-[1.5px] border-white/45`} /><span className={`${s} -ml-2.5 rounded-full border-[1.5px] border-white/45`} /></div>
}

export function BankCard({ card, reveal, small }: { card: CardLike; reveal?: boolean; small?: boolean }) {
  const skin = CARD_SKINS[card.design]
  const glass = card.design === 'midnight'
  const pan = reveal ? card.pan.replace(/(.{4})/g, '$1 ').trim() : `•••• •••• •••• ${card.pan.slice(-4)}`
  return (
    <div className={`relative overflow-hidden rounded-[22px] aspect-[1.586] ${small ? 'w-full max-w-[280px]' : 'w-full max-w-[400px]'} select-none border border-white/10 bg-[#121318]`} style={{ boxShadow: `0 30px 60px -24px rgba(0,0,0,.95), 0 0 50px -22px ${skin.dot}` }}>
      <div className={`absolute inset-x-0 top-0 h-[74%] overflow-hidden ${glass ? 'backdrop-blur-xl' : ''}`} style={{ background: skin.bg }}>
        {!glass && <Sheen />}
        <div className="absolute -right-10 -top-16 size-48 rounded-full bg-white/15 blur-3xl" />
        <div className={`relative h-full flex flex-col justify-between text-white ${small ? 'p-4' : 'p-5'}`}>
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2"><LogoMark size={small ? 20 : 26} /><span className={`font-bold tracking-tight ${small ? 'text-sm' : 'text-base'}`}>veltra</span></div>
            <span className="text-[9px] font-medium uppercase tracking-[0.18em] text-white/80">{card.kind === 'crypto' ? 'Crypto' : 'Debit'} · {card.form}</span>
          </div>
          <div>
            <div className={`tracking-[0.14em] ${small ? 'text-[13px]' : 'text-[19px]'} font-medium drop-shadow-sm`}>{pan}</div>
            <div className={`flex justify-between uppercase tracking-wider text-white/85 ${small ? 'text-[8px] mt-1.5' : 'text-[10px] mt-2'}`}>
              <span className="truncate pr-2">{card.holder}</span>
              <span className="font-medium">{reveal ? `${card.exp} · CVV ${card.cvv}` : card.exp}</span>
            </div>
          </div>
        </div>
      </div>
      <div className={`absolute inset-x-0 bottom-0 h-[26%] flex items-center justify-between ${small ? 'px-4' : 'px-5'}`}>
        <span className={`text-white/45 ${small ? 'text-[9px]' : 'text-[11px]'}`}>{card.label}</span>
        <Network brand={card.brand} small={small} dim />
      </div>
      {card.status === 'frozen' && <div className="absolute inset-0 z-10 grid place-items-center bg-[#0b0c10]/55 backdrop-blur-[3px] text-white font-bold tracking-[0.3em] text-xs">❄ FROZEN</div>}
      {card.status === 'cancelled' && <div className="absolute inset-0 z-10 grid place-items-center bg-[#0b0c10]/70 text-white/80 font-bold tracking-[0.3em] text-xs">CANCELLED</div>}
    </div>
  )
}

/** Vertical card used in the "My cards" carousel */
export function MiniCard({ card, balance, active, onClick }: { card: CardLike; balance: string; active?: boolean; onClick?: () => void }) {
  const skin = CARD_SKINS[card.design]
  const glass = card.design === 'midnight'
  return (
    <button onClick={onClick} className={`relative shrink-0 w-[132px] h-[168px] rounded-[18px] overflow-hidden text-left cursor-pointer transition border ${active ? 'border-white/40 -translate-y-1' : 'border-white/10 opacity-80 hover:opacity-100'} ${glass ? 'backdrop-blur-xl' : ''}`}
      style={{ background: skin.bg, boxShadow: active ? `0 18px 40px -16px ${skin.dot}` : undefined }}>
      {!glass && <Sheen />}
      <div className="relative h-full flex flex-col justify-between p-3 text-white">
        <div className="flex justify-end"><Network brand={card.brand} small /></div>
        <div>
          <div className="text-[9px] text-white/75">Balance</div>
          <div className="text-sm font-bold leading-tight">{balance}</div>
          <div className="text-[9px] text-white/75 mt-2 tracking-widest">***** {card.pan.slice(-4)}</div>
        </div>
      </div>
      {card.status === 'frozen' && <div className="absolute inset-0 grid place-items-center bg-[#0b0c10]/50 text-[10px] font-bold tracking-widest">❄</div>}
    </button>
  )
}
