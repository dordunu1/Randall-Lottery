import { KEEPER_API_URL } from '@/lib/config'

export type ChainStatus = 'open' | 'drawing' | 'scoring' | 'splitting' | 'crediting' | 'settled'

/** Keeper `/api/board` — only public facts. Slips, stakes, pots and winners stay encrypted. */
export type KeeperBoardResponse = {
  roundId: number
  endsAt: number
  status: ChainStatus
  playerCount: number
  cursor: number
  /** Current round's ball once publicly decrypted (0 before). */
  winningNumber?: number
  /** Current round's published H (0 before scoring finishes). */
  winningTickets?: number
  paused: boolean
  board: { owner: string; label: string }[]
  recentBalls?: {
    round: number
    winningNumber: number
    winningTickets: number
    players: number
    rollover: boolean
  }[]
  recentEntries?: {
    roundId: number
    player: string
    label: string
    txHash: string
  }[]
  volume: { amount: number; round: number; handle: string } | null
  updatedAt: string
}

export type KeeperBoardSnapshot = {
  data: KeeperBoardResponse | null
  error: string | null
  loading: boolean
}

const POLL_MS = 2000

type Listener = () => void

let cache: KeeperBoardResponse | null = null
let error: string | null = null
let loading = true
let listeners = new Set<Listener>()
let timer: ReturnType<typeof setInterval> | null = null
let inFlight: Promise<void> | null = null

export function isKeeperConfigured() {
  return /^https?:\/\/.+/.test(KEEPER_API_URL)
}

function notify() {
  for (const listener of listeners) listener()
}

async function fetchBoard() {
  if (!isKeeperConfigured()) {
    cache = null
    error = null
    loading = false
    notify()
    return
  }

  if (inFlight) return inFlight

  inFlight = (async () => {
    try {
      const base = KEEPER_API_URL.replace(/\/$/, '')
      const res = await fetch(`${base}/api/board`, { cache: 'no-store' })
      if (!res.ok) throw new Error(`Keeper API ${res.status}`)
      cache = (await res.json()) as KeeperBoardResponse
      error = null
    } catch (err) {
      error = err instanceof Error ? err.message : 'Keeper API unavailable'
    } finally {
      loading = false
      inFlight = null
      notify()
    }
  })()

  return inFlight
}

function ensurePolling() {
  if (!isKeeperConfigured()) {
    loading = false
    notify()
    return
  }
  if (timer != null) return
  void fetchBoard()
  timer = setInterval(() => {
    void fetchBoard()
  }, POLL_MS)
}

function stopPollingIfIdle() {
  if (listeners.size > 0 || timer == null) return
  clearInterval(timer)
  timer = null
}

export function getKeeperBoardSnapshot(): KeeperBoardSnapshot {
  return { data: cache, error, loading }
}

/** Shared single-flight poller — all board/slip/balls consumers stay warm. */
export function subscribeKeeperBoard(listener: Listener) {
  listeners.add(listener)
  ensurePolling()
  return () => {
    listeners.delete(listener)
    stopPollingIfIdle()
  }
}

export function refreshKeeperBoard() {
  return fetchBoard()
}
