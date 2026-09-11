import { TICKET_PRICE, YOU } from './config'
import type { Ticket } from './game'

export type BoardRow = {
  rank: number
  owner: string
  label: string
  tickets: number
  stake: number
  numbers: number[]
  you: boolean
}

export function roundLeaderboard(tickets: Ticket[]): BoardRow[] {
  const byOwner = new Map<string, Omit<BoardRow, 'rank'>>()
  for (const ticket of tickets) {
    const row = byOwner.get(ticket.owner) ?? {
      owner: ticket.owner,
      label: ticket.owner === YOU ? 'YOU' : ticket.label,
      tickets: 0,
      stake: 0,
      numbers: [],
      you: ticket.owner === YOU,
    }
    row.tickets += 1
    row.stake += TICKET_PRICE
    if (!row.numbers.includes(ticket.number)) row.numbers.push(ticket.number)
    byOwner.set(ticket.owner, row)
  }
  return [...byOwner.values()]
    .map((row) => ({ ...row, numbers: [...row.numbers].sort((a, b) => a - b) }))
    .sort((a, b) => {
      if (b.tickets !== a.tickets) return b.tickets - a.tickets
      if (b.stake !== a.stake) return b.stake - a.stake
      if (a.you !== b.you) return a.you ? -1 : 1
      return a.label.localeCompare(b.label)
    })
    .map((row, i) => ({ ...row, rank: i + 1 }))
}
