import { isPoolLive, usePoolState } from '@/hooks/usePoolState'
import { useMySlip } from '@/hooks/useMySlip'
import { useLottery } from '@/context/LotteryContext'

export type PersonalKind = 'idle' | 'scoring' | 'spectator' | 'waiting-decrypt' | 'hit' | 'miss' | 'void'

/**
 * The connected wallet's decrypted result for the round on the payline.
 * Confetti / win / miss must wait on this — the public ball is not a personal hit.
 */
export function usePersonalOutcome() {
  const { phase, lastPayout, drawRound, round, yours } = useLottery()
  const pool = usePoolState()
  const live = isPoolLive()
  const targetRound = drawRound ?? round
  const slip = useMySlip(live ? targetRound : null)

  if (phase !== 'revealed') return { kind: 'idle' as const, slip }

  if (!live) {
    const played = yours.some((n) => n > 0)
    if (!played) return { kind: 'spectator' as const, slip }
    if (lastPayout > 0) return { kind: 'hit' as const, slip }
    return { kind: 'miss' as const, slip }
  }

  const scoringDone =
    pool.status === 'splitting' ||
    pool.status === 'crediting' ||
    pool.status === 'settled' ||
    (pool.roundId != null && targetRound != null && pool.roundId > targetRound) ||
    pool.recentBalls.some((b) => b.round === targetRound)

  if (!slip.entered) return { kind: 'spectator' as const, slip }
  if (!scoringDone) return { kind: 'scoring' as const, slip }
  if (slip.void) return { kind: 'void' as const, slip }
  if (!slip.revealed) return { kind: 'waiting-decrypt' as const, slip }
  if (slip.hits == null) return { kind: 'scoring' as const, slip }
  if (slip.hits > 0) return { kind: 'hit' as const, slip }
  return { kind: 'miss' as const, slip }
}
