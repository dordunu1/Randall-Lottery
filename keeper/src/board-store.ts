import { formatUnits } from 'viem'

const USDC_DECIMALS = 6

export type BoardPlayer = {
  owner: string
  label: string
  tickets: number
  stake: number
  numbers: number[]
}

export type BallWinner = {
  address: string
  label: string
  seats: number
}

export type RecentBall = {
  round: number
  winningNumber: number
  prize: number
  houseCut: number
  rollover: boolean
  winnerCount: number
  winners: BallWinner[]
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

export type BoardSnapshot = {
  roundId: number
  endsAt: number
  status: 'open' | 'drawing' | 'settled'
  pot: number
  ticketCount: number
  playerCount: number
  board: BoardPlayer[]
  recentBalls: RecentBall[]
  recentEntries: EntryRecord[]
  /** Sum of houseCut from every settled winning draw (all rounds scanned). */
  houseFeesAllTime: number
  updatedAt: string
}

function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`
}

export function aggregateWinners(seats: readonly string[]): BallWinner[] {
  const counts = new Map<string, number>()
  for (const raw of seats) {
    const key = raw.toLowerCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([address, seats]) => ({
      address,
      label: shortAddr(address as `0x${string}`),
      seats,
    }))
    .sort((a, b) => b.seats - a.seats || a.label.localeCompare(b.label))
}

export class BoardStore {
  roundId: bigint | null = null
  endsAt = 0
  status: BoardSnapshot['status'] = 'open'
  pot = 0
  ticketCount = 0
  playerCount = 0
  private players = new Map<string, BoardPlayer>()
  private recentBalls: RecentBall[] = []
  private recentEntries: EntryRecord[] = []
  houseFeesAllTime = 0

  resetRound(roundId: bigint) {
    this.roundId = roundId
    this.players.clear()
  }

  setRoundMeta(input: {
    endsAt: number
    status: BoardSnapshot['status']
    pot: bigint
    ticketCount: number
    playerCount: number
  }) {
    this.endsAt = input.endsAt
    this.status = input.status
    this.pot = Number(formatUnits(input.pot, USDC_DECIMALS))
    this.ticketCount = input.ticketCount
    this.playerCount = input.playerCount
  }

  mergeEntered(player: `0x${string}`, numbers: readonly number[], multiplier: number, cost: bigint) {
    const key = player.toLowerCase()
    const row = this.players.get(key) ?? {
      owner: key,
      label: shortAddr(player),
      tickets: 0,
      stake: 0,
      numbers: [],
    }
    row.tickets += numbers.length * multiplier
    row.stake += Number(formatUnits(cost, USDC_DECIMALS))
    const merged = new Set(row.numbers)
    for (const n of numbers) merged.add(Number(n))
    row.numbers = [...merged].sort((a, b) => a - b)
    this.players.set(key, row)
  }

  setRecentBalls(balls: RecentBall[]) {
    this.recentBalls = balls
  }

  prependBall(ball: RecentBall) {
    this.recentBalls = [ball, ...this.recentBalls.filter((b) => b.round !== ball.round)]
  }

  setHouseFeesAllTime(amount: number) {
    this.houseFeesAllTime = Math.max(0, amount)
  }

  setRecentEntries(entries: EntryRecord[]) {
    this.recentEntries = entries
  }

  prependEntry(entry: EntryRecord) {
    const key = `${entry.roundId}:${entry.player}:${entry.multiplier}:${entry.numbers.join(',')}`
    if (
      this.recentEntries.some(
        (e) => `${e.roundId}:${e.player}:${e.multiplier}:${e.numbers.join(',')}` === key,
      )
    ) {
      return
    }
    this.recentEntries = [entry, ...this.recentEntries].slice(0, 80)
  }

  snapshot(): BoardSnapshot {
    const board = [...this.players.values()]
      .sort((a, b) => {
        if (b.tickets !== a.tickets) return b.tickets - a.tickets
        if (b.stake !== a.stake) return b.stake - a.stake
        return a.label.localeCompare(b.label)
      })

    return {
      roundId: this.roundId != null ? Number(this.roundId) : 0,
      endsAt: this.endsAt,
      status: this.status,
      pot: this.pot,
      ticketCount: this.ticketCount,
      playerCount: this.playerCount,
      board,
      recentBalls: this.recentBalls,
      recentEntries: this.recentEntries,
      houseFeesAllTime: this.houseFeesAllTime,
      updatedAt: new Date().toISOString(),
    }
  }
}
