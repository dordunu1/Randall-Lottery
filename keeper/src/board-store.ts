import type { StatusName } from './abi.js'

/** A sealed entrant: the address is public, the slip is not. */
export type BoardPlayer = {
  owner: string
  label: string
}

export type RecentBall = {
  round: number
  winningNumber: number
  /** Public H: total winning tickets (the split divisor). Who holds them stays encrypted. */
  winningTickets: number
  players: number
  rollover: boolean
}

export type EntryRecord = {
  roundId: number
  player: string
  label: string
  txHash: string
}

export type VolumeReveal = {
  amount: number
  round: number
  handle: string
}

export type BoardSnapshot = {
  roundId: number
  endsAt: number
  status: StatusName
  playerCount: number
  /** Scoring / crediting progress (slips processed this phase). */
  cursor: number
  /** Current round's ball once revealWinning() lands (0 before). */
  winningNumber: number
  /** Current round's H once scoring finishes (0 before). */
  winningTickets: number
  paused: boolean
  board: BoardPlayer[]
  recentBalls: RecentBall[]
  recentEntries: EntryRecord[]
  volume: VolumeReveal | null
  updatedAt: string
}

export function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`
}

export class BoardStore {
  roundId: bigint | null = null
  endsAt = 0
  status: StatusName = 'open'
  playerCount = 0
  cursor = 0
  winningNumber = 0
  winningTickets = 0
  paused = false
  private players: BoardPlayer[] = []
  private balls = new Map<number, RecentBall>()
  private entries: EntryRecord[] = []
  volume: VolumeReveal | null = null

  setRound(input: {
    roundId: bigint
    endsAt: number
    status: StatusName
    playerCount: number
    cursor: number
    winningNumber: number
    winningTickets: number
    paused: boolean
    players: readonly string[]
  }) {
    this.roundId = input.roundId
    this.endsAt = input.endsAt
    this.status = input.status
    this.playerCount = input.playerCount
    this.cursor = input.cursor
    this.winningNumber = input.winningNumber
    this.winningTickets = input.winningTickets
    this.paused = input.paused
    this.players = input.players.map((p) => ({ owner: p.toLowerCase(), label: shortAddr(p) }))
  }

  hasBall(round: number) {
    return this.balls.has(round)
  }

  putBall(ball: RecentBall) {
    this.balls.set(ball.round, ball)
  }

  listBalls(): RecentBall[] {
    return [...this.balls.values()].sort((a, b) => b.round - a.round)
  }

  addEntries(rows: EntryRecord[]) {
    const seen = new Set(this.entries.map((e) => `${e.roundId}:${e.player}`))
    for (const row of rows) {
      const key = `${row.roundId}:${row.player}`
      if (seen.has(key)) continue
      seen.add(key)
      this.entries.push(row)
    }
    this.entries.sort((a, b) => b.roundId - a.roundId)
    if (this.entries.length > 400) this.entries.length = 400
  }

  listEntries(): EntryRecord[] {
    return this.entries
  }

  snapshot(): BoardSnapshot {
    return {
      roundId: this.roundId != null ? Number(this.roundId) : 0,
      endsAt: this.endsAt,
      status: this.status,
      playerCount: this.playerCount,
      cursor: this.cursor,
      winningNumber: this.winningNumber,
      winningTickets: this.winningTickets,
      paused: this.paused,
      board: this.players,
      recentBalls: this.listBalls(),
      recentEntries: this.entries,
      volume: this.volume,
      updatedAt: new Date().toISOString(),
    }
  }
}
