import { Lock } from 'lucide-react'
import { pad2 } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { poolProgress, usePoolClock, usePoolState } from '@/hooks/usePoolState'

function Jackpot() {
  const pool = usePoolState()
  const remainingMs = usePoolClock(pool.endsAtMs, pool.phase)
  const total = Math.max(0, remainingMs)
  const seconds = Math.ceil(total / 1000)
  const urgent = pool.phase === 'open' && total <= 10_000 && pool.playerCount >= 2
  const locked = pool.phase !== 'open'
  const progress = poolProgress(remainingMs, pool.phase)
  const soloOpen = pool.phase === 'open' && pool.playerCount === 1

  return (
    <section className="text-center">
      <p className="text-[11px] tracking-[0.42em] text-mute uppercase">
        {pool.roundId != null ? `Round ${pool.roundId}` : 'Round —'}
        <span className="mx-3 text-brass/50">◆</span>
        {pool.playerCount} sealed slip{pool.playerCount === 1 ? '' : 's'}
        {pool.playerCount < 2 && pool.phase === 'open' ? (
          <span className="text-mute"> · need 2+ players</span>
        ) : null}
      </p>
      <p className="gold-text mt-2 inline-flex items-center gap-4 font-reel text-[72px] leading-none tracking-wide sm:text-[104px]">
        <Lock className="size-12 text-gold/80 sm:size-16" strokeWidth={1.5} />
        ••••
      </p>
      <p className="mt-1 text-sm tracking-[0.32em] text-mute uppercase">
        Encrypted cUSDC pot · 15% house
      </p>
      {pool.phase === 'drawing' && pool.status !== 'drawing' && (
        <p className="mt-2 font-mono text-[11px] text-mute">
          {pool.status === 'scoring'
            ? `Scoring sealed slips under FHE · ${pool.cursor}/${pool.playerCount}`
            : pool.status === 'splitting'
              ? 'Splitting the encrypted pot'
              : `Crediting encrypted winnings · ${pool.cursor}/${pool.playerCount}`}
        </p>
      )}
      {!pool.live && (
        <p className="mt-3 text-sm text-mute">Deploy pool + set env vars to go live.</p>
      )}
      {pool.live && pool.error && (
        <p className="mt-3 text-sm text-mute">Pool sync issue — {pool.error}</p>
      )}

      <div className="mx-auto mt-6 max-w-md">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="text-[10px] tracking-[0.28em] text-mute uppercase">
            {!pool.live
              ? 'Offline'
              : soloOpen
                ? 'Solo · no draw'
                : pool.phase === 'open'
                ? total === 0 && pool.playerCount >= 2
                  ? 'Drawing'
                  : 'Locks in'
                : pool.phase === 'revealed'
                  ? 'Drawn'
                  : pool.phase === 'waiting'
                    ? 'Syncing'
                    : 'Drawing'}
          </span>
          <span
            className={cn(
              'font-reel text-3xl leading-none',
              urgent && 'text-ruby',
              locked && !urgent && pool.live && 'text-gold',
            )}
          >
            {!pool.live
              ? '—'
              : pool.loading
                ? '…'
                : locked
                  ? pool.phase === 'revealed'
                    ? 'HIT'
                    : pool.phase === 'waiting'
                      ? '…'
                      : 'LOCK'
                  : total === 0 && pool.playerCount >= 2
                    ? 'LOCK'
                    : `${pad2(Math.floor(seconds / 60))}:${pad2(seconds % 60)}`}
          </span>
        </div>
        <div className="h-[6px] overflow-hidden rounded-full bg-white/10">
          <div
            className={cn(
              'h-full rounded-full',
              urgent ? 'bg-ruby' : 'bg-gradient-to-r from-gold-2 to-gold',
            )}
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </div>
    </section>
  )
}

export { Jackpot }
