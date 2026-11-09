import { Lock } from 'lucide-react'
import { useLottery } from '@/context/LotteryContext'
import { useMySlip } from '@/hooks/useMySlip'
import { usePoolState } from '@/hooks/usePoolState'
import { useTablePickable } from '@/hooks/useTableOpen'
import { MAX_PICKS, TICKET_PRICE } from '@/lib/config'
import { tableSound } from '@/lib/audio'
import { formatUsdc } from '@/lib/utils'

const CHIP_GOLD = `${import.meta.env.BASE_URL}assets/chip_gold.webp`

function ChipFace({ n, on, sealed }: { n?: number; on?: () => void; sealed?: boolean }) {
  if (sealed) {
    return (
      <div className="chip-slot filled" title="Encrypted on-chain — decrypt to view">
        <span className="chip-slot-face" style={{ backgroundImage: `url(${CHIP_GOLD})` }} />
        <span className="chip-slot-num">
          <Lock className="size-3.5" />
        </span>
      </div>
    )
  }
  if (n == null) {
    return (
      <div className="chip-slot empty" aria-hidden>
        <span />
      </div>
    )
  }
  return (
    <button
      type="button"
      className="chip-slot filled"
      onClick={on}
      title={on ? `Remove ${n}` : `Locked #${n}`}
      disabled={!on}
    >
      <span className="chip-slot-face" style={{ backgroundImage: `url(${CHIP_GOLD})` }} />
      <span className="chip-slot-num">{n}</span>
    </button>
  )
}

export function ChipPreview() {
  const { selected, multiplier, toggle } = useLottery()
  const pool = usePoolState()
  const slip = useMySlip(pool.roundId)
  const open = useTablePickable()

  const committed = slip.entered
  const sealed = committed && slip.tiles == null
  const display = committed ? (slip.tiles ?? []) : selected
  const slots = Array.from({ length: MAX_PICKS }, (_, i) => display[i])
  const stake = committed ? slip.stake : selected.length * TICKET_PRICE * multiplier

  return (
    <div className="chip-rack">
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-[11px] tracking-[0.22em] text-brass uppercase">
          {committed ? 'Your sealed slip' : 'Your chips'}
        </p>
        <p className="font-mono text-[10px] text-mute">
          {sealed ? (
            <button type="button" className="text-gold underline" onClick={() => void slip.reveal()}>
              {slip.granting ? 'Signing…' : 'Decrypt slip'}
            </button>
          ) : (
            <>
              {display.length}/{MAX_PICKS}
              {slip.multiplier ? ` · ×${slip.multiplier}` : ''} ·{' '}
              {stake == null ? '••••' : formatUsdc(stake, 2)} cUSDC
              {committed ? (slip.void ? ' · void (no funds moved)' : ' in') : ''}
            </>
          )}
        </p>
      </div>
      <div className="chip-tray-row">
        {slots.map((n, i) => (
          <ChipFace
            key={i}
            n={n}
            sealed={sealed}
            on={
              open && !committed && n != null
                ? () => {
                    tableSound.chip()
                    toggle(n)
                  }
                : undefined
            }
          />
        ))}
      </div>
    </div>
  )
}
