import { useMemo } from 'react'
import { useAccount } from 'wagmi'
import { NUMBERS, MAX_PICKS } from '@/lib/config'
import { cn } from '@/lib/utils'
import { tableSound } from '@/lib/audio'
import { useLottery } from '@/context/LotteryContext'
import { useRoundBoard } from '@/hooks/useRoundBoard'
import { useTablePhase, useTablePickable } from '@/hooks/useTableOpen'

const CHIP = `${import.meta.env.BASE_URL}assets/chip_green.webp`
const CHIP_GOLD = `${import.meta.env.BASE_URL}assets/chip_gold.webp`
const CHIP_WIN = `${import.meta.env.BASE_URL}assets/chip_ivory.webp`

function NumberGrid() {
  const { selected, occupancy, winningNumber, toggle } = useLottery()
  const { address } = useAccount()
  const { board } = useRoundBoard()
  const tablePickable = useTablePickable()
  const phase = useTablePhase()
  const locked = !tablePickable

  const lockedIn = useMemo(() => {
    const row = board.find((r) => r.owner === address?.toLowerCase())
    return new Set(row?.numbers ?? [])
  }, [address, board])

  const heatFromBoard = useMemo(() => {
    const counts = Array.from({ length: 31 }, () => 0)
    for (const row of board) {
      for (const n of row.numbers) counts[n] += 1
    }
    return counts
  }, [board])

  const picking = selected
  const displayCount = lockedIn.size > 0 ? lockedIn.size : picking.length

  return (
    <div>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="font-display text-[12px] tracking-[0.38em] text-gold uppercase">Layout</p>
          <p className="mt-1 text-sm text-ink/85">
            {lockedIn.size > 0
              ? 'Your seats are locked for this round.'
              : 'Tap a seat. Same number can hold a crowd.'}
          </p>
        </div>
        <p className="font-reel text-xl text-gold/80">
          {displayCount}/{MAX_PICKS}
        </p>
      </div>
      <div className="grid grid-cols-5 gap-x-2 gap-y-2.5 sm:gap-3">
        {NUMBERS.map((n) => {
          const isSelected = picking.includes(n) || lockedIn.has(n)
          const heat = Math.max(occupancy[n] ?? 0, heatFromBoard[n] ?? 0)
          const mine = lockedIn.has(n) || picking.includes(n)
          const isWin = winningNumber === n && phase === 'revealed'
          const face = isWin ? CHIP_WIN : isSelected ? CHIP_GOLD : CHIP
          return (
            <button
              key={n}
              type="button"
              disabled={locked || lockedIn.size > 0}
              onClick={() => {
                if (lockedIn.size > 0) return
                if (!picking.includes(n) && picking.length >= MAX_PICKS) {
                  toggle(n)
                  return
                }
                tableSound.chip()
                toggle(n)
              }}
              className={cn(
                'group relative mx-auto aspect-square w-full max-w-[76px] transition-transform duration-200 lg:max-w-[84px]',
                'active:scale-95 disabled:cursor-not-allowed',
                (isSelected || isWin) && '-translate-y-0.5',
                isWin && 'z-10',
              )}
            >
              <span className={cn('spot-ring', isWin && 'spot-ring-win')} />
              {isWin && <span className="win-halo" />}
              <span
                className={cn(
                  'chip-face',
                  !isSelected && !isWin && 'opacity-[0.92] group-hover:opacity-100',
                  (isSelected || isWin) && 'opacity-100 drop-shadow-[0_10px_14px_rgba(0,0,0,0.55)]',
                )}
                style={{ backgroundImage: `url(${face})` }}
              />
              <span
                className={cn(
                  'absolute inset-0 z-10 grid place-items-center font-reel leading-none',
                  'text-[22px] sm:text-[26px]',
                  isWin || isSelected ? 'text-void' : 'text-[#f4ebd8]',
                )}
              >
                {n}
              </span>
              {isWin && (
                <span className="absolute -bottom-1 left-1/2 z-30 -translate-x-1/2 rounded-full bg-gold px-1.5 font-display text-[8px] tracking-[0.18em] text-void uppercase">
                  Hit
                </span>
              )}
              {heat > 0 && (
                <span className="absolute -top-0.5 -right-0.5 z-20 grid min-w-[18px] place-items-center rounded-full bg-[#120e0a]/90 px-1 font-sans text-[9px] font-semibold text-gold ring-1 ring-gold/40">
                  {heat}
                </span>
              )}
              {mine && (
                <span className="absolute bottom-1 left-1/2 z-20 size-1.5 -translate-x-1/2 rounded-full bg-gold shadow-[0_0_8px_rgba(224,179,90,1)]" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export { NumberGrid }
