import type { BoardStore } from './board-store.js'

/** Public aggregates only. Stakes, picks, pots and winners are encrypted on-chain. */
export type AnalyticsSnapshot = {
  updatedAt: string
  round: {
    id: number
    status: string
    players: number
    endsAt: number
  }
  lifetime: {
    draws: number
    rollovers: number
    winningTickets: number
    uniquePlayers: number
    entries: number
    volume: number | null
    volumeRound: number | null
  }
  ballFrequency: { number: number; hits: number }[]
  roundSeries: {
    round: number
    winningNumber: number
    winningTickets: number
    players: number
    rollover: boolean
  }[]
  activeWallets: { address: string; label: string; entries: number }[]
}

export function buildAnalytics(store: BoardStore): AnalyticsSnapshot {
  const snap = store.snapshot()
  const balls = snap.recentBalls
  const entries = snap.recentEntries

  const freq = new Map<number, number>()
  let rollovers = 0
  let winningTickets = 0
  for (const b of balls) {
    freq.set(b.winningNumber, (freq.get(b.winningNumber) ?? 0) + 1)
    if (b.rollover) rollovers += 1
    winningTickets += b.winningTickets
  }

  const byPlayer = new Map<string, { address: string; label: string; entries: number }>()
  for (const e of entries) {
    const row = byPlayer.get(e.player) ?? { address: e.player, label: e.label, entries: 0 }
    row.entries += 1
    byPlayer.set(e.player, row)
  }

  return {
    updatedAt: new Date().toISOString(),
    round: {
      id: snap.roundId,
      status: snap.status,
      players: snap.playerCount,
      endsAt: snap.endsAt,
    },
    lifetime: {
      draws: balls.length,
      rollovers,
      winningTickets,
      uniquePlayers: byPlayer.size,
      entries: entries.length,
      volume: snap.volume?.amount ?? null,
      volumeRound: snap.volume?.round ?? null,
    },
    ballFrequency: [...freq.entries()]
      .map(([number, hits]) => ({ number, hits }))
      .sort((a, b) => b.hits - a.hits || a.number - b.number)
      .slice(0, 10),
    roundSeries: balls
      .slice(0, 40)
      .reverse()
      .map((b) => ({
        round: b.round,
        winningNumber: b.winningNumber,
        winningTickets: b.winningTickets,
        players: b.players,
        rollover: b.rollover,
      })),
    activeWallets: [...byPlayer.values()].sort((a, b) => b.entries - a.entries).slice(0, 8),
  }
}

export function emptyAnalytics(): AnalyticsSnapshot {
  return {
    updatedAt: new Date().toISOString(),
    round: { id: 0, status: 'open', players: 0, endsAt: 0 },
    lifetime: {
      draws: 0,
      rollovers: 0,
      winningTickets: 0,
      uniquePlayers: 0,
      entries: 0,
      volume: null,
      volumeRound: null,
    },
    ballFrequency: [],
    roundSeries: [],
    activeWallets: [],
  }
}
