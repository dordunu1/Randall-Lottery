import { useEffect, useState } from 'react'
import { useReadContract } from 'wagmi'
import { formatUnits } from 'viem'
import { CONTRACT_ADDRESS, isChainConfigured, poolAbi } from '@/lib/chain'
import { KEEPER_API_URL, ROUND_SECONDS, USDC_DECIMALS } from '@/lib/config'
import type { Phase } from '@/lib/game'

export type PoolStatus = 'open' | 'drawing' | 'settled' | 'idle'

export type RecentBall = {
  round: number
  winningNumber: number
  prize: number
  houseCut?: number
  rollover: boolean
  winnerCount?: number
  winners?: { address: string; label: string; seats: number }[]
}

export type EntryRecord = {
  roundId: number
  player: string
  label: string
  numbers: number[]
  multiplier: number
  tickets: number
  cost: number
}

export type PoolState = {
  live: boolean
  source: 'keeper' | 'chain' | 'none'
  loading: boolean
  error: string | null
  roundId: number | null
  endsAtMs: number | null
  status: PoolStatus
  pot: number
  ticketCount: number
  playerCount: number
  soloPlayer: `0x${string}` | null
  phase: Phase | 'waiting'
  recentBalls: RecentBall[]
  recentEntries: EntryRecord[]
}

type KeeperBoardResponse = {
  roundId: number
  endsAt: number
  status: 'open' | 'drawing' | 'settled'
  pot: number
  ticketCount: number
  playerCount: number
  board: unknown[]
  recentBalls?: RecentBall[]
  recentEntries?: EntryRecord[]
  updatedAt: string
}

const POLL_MS = 4000

function isKeeperConfigured() {
  return /^https?:\/\/.+/.test(KEEPER_API_URL)
}

function keeperStatusToPhase(status: KeeperBoardResponse['status']): Phase | 'waiting' {
  switch (status) {
    case 'open':
      return 'open'
    case 'drawing':
      return 'drawing'
    case 'settled':
      return 'revealed'
    default:
      return 'waiting'
  }
}

function chainStatusToPhase(status: number): Phase | 'waiting' {
  switch (status) {
    case 0:
      return 'open'
    case 1:
      return 'drawing'
    default:
      return 'revealed'
  }
}

export function isPoolLive() {
  return isChainConfigured() || isKeeperConfigured()
}

export function usePoolState(): PoolState {
  const keeperConfigured = isKeeperConfigured()
  const chainConfigured = isChainConfigured()
  const pool = chainConfigured ? (CONTRACT_ADDRESS as `0x${string}`) : undefined

  const [keeperData, setKeeperData] = useState<KeeperBoardResponse | null>(null)
  const [keeperLoading, setKeeperLoading] = useState(keeperConfigured)
  const [keeperError, setKeeperError] = useState<string | null>(null)

  const { data: roundIdRaw, isLoading: roundIdLoading } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'currentRoundId',
    query: {
      enabled: Boolean(pool),
      refetchInterval: POLL_MS,
    },
  })

  const { data: roundRaw, isLoading: roundLoading } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'getRound',
    args: roundIdRaw != null ? [roundIdRaw] : undefined,
    query: {
      enabled: Boolean(pool && roundIdRaw != null),
      refetchInterval: POLL_MS,
    },
  })

  useEffect(() => {
    if (!keeperConfigured) {
      setKeeperData(null)
      setKeeperError(null)
      setKeeperLoading(false)
      return
    }

    let cancelled = false

    async function load() {
      try {
        const base = KEEPER_API_URL.replace(/\/$/, '')
        const res = await fetch(`${base}/api/board`)
        if (!res.ok) throw new Error(`Keeper API ${res.status}`)
        const json = (await res.json()) as KeeperBoardResponse
        if (cancelled) return
        setKeeperData(json)
        setKeeperError(null)
      } catch (err) {
        if (cancelled) return
        setKeeperError(err instanceof Error ? err.message : 'Keeper API unavailable')
      } finally {
        if (!cancelled) setKeeperLoading(false)
      }
    }

    void load()
    const timer = window.setInterval(() => void load(), POLL_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [keeperConfigured])

  if (!isPoolLive()) {
    return {
      live: false,
      source: 'none',
      loading: false,
      error: null,
      roundId: null,
      endsAtMs: null,
      status: 'idle',
      pot: 0,
      ticketCount: 0,
      playerCount: 0,
      soloPlayer: null,
      phase: 'waiting',
      recentBalls: [],
      recentEntries: [],
    }
  }

  // Always read round meta from chain; keeper API supplies board list only when configured.
  const chainRound = roundRaw ?? null
  const chainEndsAt = chainRound?.[0]
  const chainStatus = chainRound?.[1]
  const chainPotRaw = chainRound?.[3]
  const chainTicketCount = chainRound?.[6]
  const chainPlayerCount = chainRound?.[8]
  const chainSoloPlayer = chainRound?.[9] as `0x${string}` | undefined

  if (keeperConfigured) {
    const status = keeperData?.status ?? (chainStatus === 0 ? 'open' : chainStatus === 1 ? 'drawing' : 'settled')
    const phase = keeperData ? keeperStatusToPhase(keeperData.status) : chainStatus != null ? chainStatusToPhase(Number(chainStatus)) : 'waiting'
    const potFromChain = chainPotRaw != null ? Number(formatUnits(chainPotRaw, USDC_DECIMALS)) : 0
    return {
      live: true,
      source: 'keeper',
      loading: (keeperLoading && keeperData == null) || roundIdLoading,
      error: keeperError,
      roundId: keeperData?.roundId ?? (roundIdRaw != null ? Number(roundIdRaw) : null),
      endsAtMs: keeperData ? keeperData.endsAt * 1000 : chainEndsAt != null ? Number(chainEndsAt) * 1000 : null,
      status,
      pot: keeperData?.pot ?? potFromChain,
      ticketCount: keeperData?.ticketCount ?? (chainTicketCount != null ? Number(chainTicketCount) : 0),
      playerCount: keeperData?.playerCount ?? (chainPlayerCount != null ? Number(chainPlayerCount) : 0),
      soloPlayer: chainSoloPlayer && chainSoloPlayer !== '0x0000000000000000000000000000000000000000' ? chainSoloPlayer : null,
      phase,
      recentBalls: keeperData?.recentBalls ?? [],
      recentEntries: keeperData?.recentEntries ?? [],
    }
  }

  const loading = roundIdLoading || roundLoading
  const pot = chainPotRaw != null ? Number(formatUnits(chainPotRaw, USDC_DECIMALS)) : 0

  return {
    live: true,
    source: 'chain',
    loading,
    error: null,
    roundId: roundIdRaw != null ? Number(roundIdRaw) : null,
    endsAtMs: chainEndsAt != null ? Number(chainEndsAt) * 1000 : null,
    status: chainStatus === 0 ? 'open' : chainStatus === 1 ? 'drawing' : 'settled',
    pot,
    ticketCount: chainTicketCount != null ? Number(chainTicketCount) : 0,
    playerCount: chainPlayerCount != null ? Number(chainPlayerCount) : 0,
    soloPlayer: chainSoloPlayer && chainSoloPlayer !== '0x0000000000000000000000000000000000000000' ? chainSoloPlayer : null,
    phase: chainStatus != null ? chainStatusToPhase(Number(chainStatus)) : 'waiting',
    recentBalls: [],
    recentEntries: [],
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
