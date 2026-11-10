import { useEffect, useState } from 'react'
import { useReadContract } from 'wagmi'
import { isChainConfigured, poolAbi, poolAddress } from '@/lib/chain'
import { ROUND_SECONDS } from '@/lib/config'
import type { Phase } from '@/lib/game'
import {
  getKeeperBoardSnapshot,
  isKeeperConfigured,
  subscribeKeeperBoard,
  type ChainStatus,
  type KeeperBoardResponse,
} from '@/hooks/keeperBoardPoll'

export type PoolStatus = ChainStatus | 'idle'

export type RecentBall = NonNullable<KeeperBoardResponse['recentBalls']>[number]
export type EntryRecord = NonNullable<KeeperBoardResponse['recentEntries']>[number]

export type PoolState = {
  live: boolean
  source: 'keeper' | 'chain' | 'none'
  loading: boolean
  error: string | null
  roundId: number | null
  endsAtMs: number | null
  status: PoolStatus
  playerCount: number
  /** Public entrant addresses for the current round (lowercase). */
  players: string[]
  soloPlayer: string | null
  /** Slips processed in the current scoring / crediting pass. */
  cursor: number
  /** Current round's ball once publicly decrypted (0 = not yet). */
  winningNumber: number
  /** Current round's published H (0 = not yet / none). */
  winningTickets: number
  phase: Phase | 'waiting'
  recentBalls: RecentBall[]
  recentEntries: EntryRecord[]
  volume: KeeperBoardResponse['volume']
}

const POLL_MS = 2000
const STATUSES: ChainStatus[] = ['open', 'drawing', 'scoring', 'splitting', 'crediting', 'settled']

function statusToPhase(status: ChainStatus | undefined): Phase | 'waiting' {
  switch (status) {
    case 'open':
      return 'open'
    case 'drawing':
    case 'scoring':
    case 'splitting':
    case 'crediting':
      return 'drawing'
    case 'settled':
      return 'revealed'
    default:
      return 'waiting'
  }
}

export function isPoolLive() {
  return isChainConfigured() || isKeeperConfigured()
}

export function usePoolState(): PoolState {
  const keeperConfigured = isKeeperConfigured()
  const pool = poolAddress()
  const [keeperSnap, setKeeperSnap] = useState(getKeeperBoardSnapshot)

  useEffect(() => {
    if (!keeperConfigured) {
      setKeeperSnap({ data: null, error: null, loading: false })
      return
    }
    return subscribeKeeperBoard(() => setKeeperSnap(getKeeperBoardSnapshot()))
  }, [keeperConfigured])

  const chainFallback = Boolean(pool) && !keeperConfigured
  // With a keeper, the chain is only read if the keeper API is down.
  const keeperDown = keeperConfigured && keeperSnap.data == null && keeperSnap.error != null

  const { data: roundIdRaw, isLoading: roundIdLoading } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'currentRoundId',
    query: { enabled: Boolean(pool) && (chainFallback || keeperDown), refetchInterval: POLL_MS },
  })

  const { data: roundRaw, isLoading: roundLoading } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'getRound',
    args: roundIdRaw != null ? [roundIdRaw] : undefined,
    query: { enabled: chainFallback && roundIdRaw != null, refetchInterval: POLL_MS },
  })

  const { data: playersRaw } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'playersOf',
    args: roundIdRaw != null ? [roundIdRaw] : undefined,
    query: { enabled: chainFallback && roundIdRaw != null, refetchInterval: POLL_MS },
  })

  if (!isPoolLive()) {
    return {
      live: false,
      source: 'none',
      loading: false,
      error: null,
      roundId: null,
      endsAtMs: null,
      status: 'idle',
      playerCount: 0,
      players: [],
      soloPlayer: null,
      cursor: 0,
      winningNumber: 0,
      winningTickets: 0,
      phase: 'waiting',
      recentBalls: [],
      recentEntries: [],
      volume: null,
    }
  }

  const keeper = keeperSnap.data
  if (keeperConfigured) {
    const players = keeper?.board.map((p) => p.owner.toLowerCase()) ?? []
    return {
      live: true,
      source: 'keeper',
      loading: keeperSnap.loading && keeper == null,
      error: keeperSnap.error,
      roundId: keeper?.roundId ?? (roundIdRaw != null ? Number(roundIdRaw) : null),
      endsAtMs: keeper ? keeper.endsAt * 1000 : null,
      status: keeper?.status ?? 'idle',
      playerCount: keeper?.playerCount ?? 0,
      players,
      soloPlayer: keeper?.playerCount === 1 ? (players[0] ?? null) : null,
      cursor: keeper?.cursor ?? 0,
      winningNumber: keeper?.winningNumber ?? 0,
      winningTickets: keeper?.winningTickets ?? 0,
      phase: statusToPhase(keeper?.status),
      recentBalls: keeper?.recentBalls ?? [],
      recentEntries: keeper?.recentEntries ?? [],
      volume: keeper?.volume ?? null,
    }
  }

  const status = roundRaw ? STATUSES[Number(roundRaw[1])] : undefined
  const players = (playersRaw ?? []).map((p) => p.toLowerCase())
  const playerCount = roundRaw ? Number(roundRaw[4]) : 0
  return {
    live: true,
    source: 'chain',
    loading: roundIdLoading || roundLoading,
    error: null,
    roundId: roundIdRaw != null ? Number(roundIdRaw) : null,
    endsAtMs: roundRaw ? Number(roundRaw[0]) * 1000 : null,
    status: status ?? 'idle',
    playerCount,
    players,
    soloPlayer: playerCount === 1 ? (players[0] ?? null) : null,
    cursor: roundRaw ? Number(roundRaw[5]) : 0,
    winningNumber: roundRaw ? Number(roundRaw[2]) : 0,
    winningTickets: roundRaw ? Number(roundRaw[3]) : 0,
    phase: statusToPhase(status),
    recentBalls: [],
    recentEntries: [],
    volume: null,
  }
}

export function usePoolClock(endsAtMs: number | null, phase: Phase | 'waiting') {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (phase !== 'open' || endsAtMs == null) {
      setNow(Date.now())
      return
    }
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [endsAtMs, phase])

  if (endsAtMs == null) return 0
  return Math.max(0, endsAtMs - now)
}

export function poolProgress(remainingMs: number, phase: Phase | 'waiting') {
  if (phase === 'waiting') return 0
  if (phase !== 'open') return phase === 'revealed' ? 1 : 0.06
  return Math.min(1, remainingMs / (ROUND_SECONDS * 1000))
}
