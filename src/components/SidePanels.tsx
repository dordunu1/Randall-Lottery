import { AnimatePresence, motion } from 'motion/react'
import { useMemo } from 'react'
import { useAccount } from 'wagmi'
import { formatUsdc } from '@/lib/utils'
import { useLottery } from '@/context/LotteryContext'
import { usePoolState, type RecentBall } from '@/hooks/usePoolState'
import { useWalletPortfolio } from '@/hooks/useWalletPortfolio'

function SeatChip({ n }: { n: number }) {
  return (
    <span className="inline-grid size-6 place-items-center rounded-full border border-brass/35 bg-[#120e0a]/80 font-reel text-[11px] leading-none text-gold">
      {n}
    </span>
  )
}

/** Slip = your entry history from the keeper (not a duplicate of the live chip tray). */
function SlipHistory({ fill }: { fill?: boolean }) {
  const { address, isConnected } = useAccount()
  const pool = usePoolState()
  const { pendingClaim, claim, claiming, isHouse } = useWalletPortfolio()
  const you = address?.toLowerCase()

  const mine = useMemo(() => {
    if (!you) return []
    return pool.recentEntries.filter((e) => e.player === you)
  }, [pool.recentEntries, you])

  return (
    <div className={`plaque rounded-[22px] px-5 py-4 ${fill ? 'floor-plaque-fill' : ''}`}>
      <p className="shrink-0 font-display text-[11px] tracking-[0.32em] text-gold uppercase">
        Your slip history
      </p>
      <div className={fill ? 'floor-plaque-body mt-2 space-y-3' : 'mt-2 space-y-3'}>
        {pendingClaim > 0 && (
          <button
            type="button"
            onClick={claim}
            disabled={claiming}
            className="w-full rounded-full border border-gold/50 bg-gold/15 px-3 py-2 text-sm text-gold hover:bg-gold/25 disabled:opacity-60"
          >
            {claiming
              ? 'Claiming…'
              : isHouse
                ? `Claim house fees · ${pendingClaim.toFixed(4)} USDC`
                : `Claim ${pendingClaim.toFixed(4)} USDC`}
          </button>
        )}
        {isHouse && (
          <p className="text-xs leading-relaxed text-mute">
            Connected as house — pending is the 15% fee cut, not a ball win.
          </p>
        )}
        {!isConnected && (
          <p className="text-sm text-mute">Connect a wallet to see your past entries.</p>
        )}
        {isConnected && mine.length === 0 && (
          <p className="text-sm text-mute">No entries yet in the keeper history window.</p>
        )}
        {mine.map((entry, i) => (
          <div
            key={`${entry.roundId}-${entry.multiplier}-${entry.numbers.join('-')}-${i}`}
            className="rounded-xl border border-brass/20 bg-black/25 px-3 py-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[11px] text-ink/90">Round {entry.roundId}</p>
              <p className="font-mono text-[10px] text-mute">
                {entry.tickets} tix · {entry.multiplier}× · {formatUsdc(entry.cost, 2)} USDC
              </p>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {entry.numbers.map((n) => (
                <SeatChip key={n} n={n} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function FloorTicker() {
  const { activity } = useLottery()
  const latest = activity.find((row) => !/seated with \d+(\.\d+)? USDC/i.test(row.text))

  return (
    <div className="border-y border-brass/20 bg-black/35 px-4 py-3">
      <div className="mx-auto flex min-h-[44px] w-full items-center justify-center px-4 text-center lg:px-8 xl:px-12">
        <AnimatePresence mode="wait">
          {latest && (
            <motion.p
              key={latest.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.45 }}
              className={
                latest.kind === 'win'
                  ? 'text-sm text-gold sm:text-base'
                  : 'text-sm text-ink/80 sm:text-base'
              }
            >
              {latest.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function History({ fill }: { fill?: boolean }) {
  const { history } = useLottery()
  const pool = usePoolState()
  const { address } = useAccount()
  const you = address?.toLowerCase()

  const balls: RecentBall[] =
    pool.recentBalls.length > 0
      ? pool.recentBalls
      : history.map((row) => ({
          round: row.round,
          winningNumber: row.winningNumber,
          prize: row.prize,
          rollover: row.rollover,
          winnerCount: row.winnerTickets,
          winners: [],
        }))

  return (
    <div className={`plaque rounded-[22px] px-5 py-4 ${fill ? 'floor-plaque-fill' : ''}`}>
      <p className="mb-3 shrink-0 font-display text-[11px] tracking-[0.32em] text-gold uppercase">
        Last balls
      </p>
      <div className={fill ? 'floor-plaque-body space-y-3' : 'space-y-3'}>
        {balls.length === 0 && (
          <p className="font-mono text-[11px] text-mute">No draws yet — waiting for settle.</p>
        )}
        {balls.map((row) => {
          const youSeats =
            row.winners?.find((w) => w.address === you)?.seats ??
            (history.find((h) => h.round === row.round)?.youWon ? 1 : 0)
          return (
            <div
              key={row.round}
              className="rounded-xl border border-brass/20 bg-black/25 px-3 py-2.5"
            >
              <div className="flex items-center gap-3">
                <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-full border border-brass/30 bg-panel">
                  <span className="font-reel text-xl leading-none text-gold">{row.winningNumber}</span>
                  <span className="text-[8px] tracking-wide text-mute">r{row.round}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[11px] text-ink/90">
                    {row.rollover || (row.winnerCount ?? 0) === 0
                      ? 'Rollover — no seats on this ball'
                      : `${row.winnerCount} seat${(row.winnerCount ?? 0) === 1 ? '' : 's'} · ${formatUsdc(row.prize, 2)} USDC`}
                  </p>
                  {youSeats > 0 && (
                    <p className="mt-0.5 font-mono text-[10px] text-gold">You hit · {youSeats} seat(s)</p>
                  )}
                  {row.winners && row.winners.length > 0 && (
                    <p className="mt-1 truncate font-mono text-[10px] text-mute">
                      {row.winners
                        .slice(0, 4)
                        .map((w) => `${w.label}${w.seats > 1 ? `×${w.seats}` : ''}`)
                        .join(' · ')}
                      {row.winners.length > 4 ? ` · +${row.winners.length - 4}` : ''}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export { FloorTicker, History, SlipHistory }
