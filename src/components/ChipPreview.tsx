import { useAccount } from 'wagmi'
import { useLottery } from '@/context/LotteryContext'
import { useRoundBoard } from '@/hooks/useRoundBoard'
import { useTablePickable } from '@/hooks/useTableOpen'
import { MAX_PICKS, TICKET_PRICE } from '@/lib/config'
import { tableSound } from '@/lib/audio'
import { formatUsdc } from '@/lib/utils'

const CHIP_GOLD = `${import.meta.env.BASE_URL}assets/chip_gold.webp`

function ChipFace({ n, on }: { n?: number; on?: () => void }) {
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
  const { selected, toggle } = useLottery()
  const { address } = useAccount()
  const { board } = useRoundBoard()
  const open = useTablePickable()

  const lockedIn =
    board.find((row) => row.owner === address?.toLowerCase())?.numbers ?? []
  const display = lockedIn.length > 0 ? lockedIn : selected
  const committed = lockedIn.length > 0
  const slots = Array.from({ length: MAX_PICKS }, (_, i) => display[i])
  const stake = committed
    ? (board.find((row) => row.owner === address?.toLowerCase())?.stake ?? 0)
    : selected.length * TICKET_PRICE

  return (
    <div className="chip-rack">
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-[11px] tracking-[0.22em] text-brass uppercase">
          {committed ? 'Your seats' : 'Your chips'}
        </p>
        <p className="font-mono text-[10px] text-mute">
          {display.length}/{MAX_PICKS} · {formatUsdc(stake, 2)} USDC
          {committed ? ' in' : ''}
        </p>
      </div>
      <div className="chip-tray-row">
        {slots.map((n, i) => (
          <ChipFace
            key={i}
            n={n}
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
