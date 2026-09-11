import type { BoardStore, EntryRecord, RecentBall } from './board-store.js'

export type AnalyticsSnapshot = {
  updatedAt: string
  round: {
    id: number
    status: string
    pot: number
    deposited: number
    tickets: number
    players: number
    endsAt: number
  }
  lifetime: {
    volume: number
    houseFeesAllTime: number
    houseFeesWindow: number
    housePending: number
    houseWithdrawn: number
    houseClaimedEstimate: number
    prizesPaid: number
    draws: number
    rollovers: number
    uniquePlayers: number
    entries: number
  }
  numberHeat: { number: number; seats: number }[]
  roundSeries: {
    round: number
    winningNumber: number
    prize: number
    houseCut: number
    rollover: boolean
    winnerCount: number
  }[]
  topPlayers: { address: string; label: string; tickets: number; stake: number; entries: number }[]
}

export type HouseSnapshot = {
  updatedAt: string
  feesAllTime: number
  feesWindow: number
  pending: number
  withdrawn: number
  claimedEstimate: number
  note: string
}

export function buildHouseSnapshot(input: {
  store: BoardStore
  housePending: number
  houseFeesAllTime?: number
  houseWithdrawn?: number
}): HouseSnapshot {
  const snap = input.store.snapshot()
  let feesWindow = 0
  for (const b of snap.recentBalls) feesWindow += b.houseCut || 0
  const feesAllTime = input.houseFeesAllTime ?? snap.houseFeesAllTime
  const pending = input.housePending
  const withdrawn = input.houseWithdrawn ?? Math.max(0, feesAllTime - pending)
  return {
    updatedAt: new Date().toISOString(),
    feesAllTime,
    feesWindow,
    pending,
    withdrawn,
    claimedEstimate: withdrawn,
    note:
      'On-chain getHouseStats(): feesAllTime / houseFeePending / totalHouseWithdrawn. Fees are separate from player pending.',
  }
}

export function buildAnalytics(input: {
  store: BoardStore
  lifetimeVolume: number
  housePending: number
  currentDeposited: number
  houseFeesAllTime?: number
  houseWithdrawn?: number
}): AnalyticsSnapshot {
  const snap = input.store.snapshot()
  const balls = snap.recentBalls
  const entries = snap.recentEntries

  let houseFeesWindow = 0
  let prizesPaid = 0
  let rollovers = 0
  for (const b of balls) {
    houseFeesWindow += b.houseCut || 0
    if (b.rollover || b.winnerCount === 0) rollovers += 1
    else prizesPaid += b.prize
  }

  const houseFeesAllTime = input.houseFeesAllTime ?? snap.houseFeesAllTime
  const houseWithdrawn =
    input.houseWithdrawn ?? Math.max(0, Math.round((houseFeesAllTime - input.housePending) * 1e6) / 1e6)

  const unique = new Set(entries.map((e) => e.player))
  const heat = Array.from({ length: 30 }, (_, i) => ({ number: i + 1, seats: 0 }))
  for (const row of snap.board) {
    for (const n of row.numbers) {
      if (n >= 1 && n <= 30) heat[n - 1]!.seats += 1
    }
  }
  for (const row of snap.board) {
    if (row.numbers.length === 0) continue
    const per = row.tickets / row.numbers.length
    for (const n of row.numbers) {
      if (n >= 1 && n <= 30) heat[n - 1]!.seats += Math.max(0, per - 1)
    }
  }
  heat.sort((a, b) => b.seats - a.seats)

  const byPlayer = new Map<
    string,
    { address: string; label: string; tickets: number; stake: number; entries: number }
  >()
  for (const e of entries) {
    const row = byPlayer.get(e.player) ?? {
      address: e.player,
      label: e.label,
      tickets: 0,
      stake: 0,
      entries: 0,
    }
    row.tickets += e.tickets
    row.stake += e.cost
    row.entries += 1
    byPlayer.set(e.player, row)
  }

  const topPlayers = [...byPlayer.values()]
    .sort((a, b) => b.stake - a.stake || b.tickets - a.tickets)
    .slice(0, 8)

  return {
    updatedAt: new Date().toISOString(),
    round: {
      id: snap.roundId,
      status: snap.status,
      pot: snap.pot,
      deposited: input.currentDeposited,
      tickets: snap.ticketCount,
      players: snap.playerCount,
      endsAt: snap.endsAt,
    },
    lifetime: {
      volume: input.lifetimeVolume,
      houseFeesAllTime,
      houseFeesWindow,
      housePending: input.housePending,
      houseWithdrawn,
      houseClaimedEstimate: houseWithdrawn,
      prizesPaid,
      draws: balls.length,
      rollovers,
      uniquePlayers: unique.size,
      entries: entries.length,
    },
    numberHeat: heat.slice(0, 10).map((h) => ({
      number: h.number,
      seats: Math.round(h.seats * 10) / 10,
    })),
    roundSeries: balls
      .slice()
      .reverse()
      .map((b: RecentBall) => ({
        round: b.round,
        winningNumber: b.winningNumber,
        prize: b.prize,
        houseCut: b.houseCut || 0,
        rollover: b.rollover,
        winnerCount: b.winnerCount,
      })),
    topPlayers,
  }
}

export function emptyAnalytics(): AnalyticsSnapshot {
  return {
    updatedAt: new Date().toISOString(),
    round: { id: 0, status: 'open', pot: 0, deposited: 0, tickets: 0, players: 0, endsAt: 0 },
    lifetime: {
      volume: 0,
      houseFeesAllTime: 0,
      houseFeesWindow: 0,
      housePending: 0,
      houseWithdrawn: 0,
      houseClaimedEstimate: 0,
      prizesPaid: 0,
      draws: 0,
      rollovers: 0,
      uniquePlayers: 0,
      entries: 0,
    },
    numberHeat: [],
    roundSeries: [],
    topPlayers: [],
  }
}

export type { EntryRecord }
