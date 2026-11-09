import { HOUSE_BPS, NUMBER_COUNT, NUMBERS, TICKET_PRICE, YOU } from './config'

export type Phase = 'waiting' | 'open' | 'locking' | 'drawing' | 'revealed'

export type Ticket = {
  id: string
  number: number
  owner: string
  label: string
}

export type Activity = {
  id: string
  at: number
  text: string
  kind: 'buy' | 'draw' | 'win' | 'round' | 'system'
}

export type RoundResult = {
  round: number
  winningNumber: number
  pot: number
  prize: number
  houseCut: number
  winnerTickets: number
  youWon: number
  rollover: boolean
  /** Live rounds: false while H is still being scored. */
  settled?: boolean
}

export function occupancyMap(tickets: Ticket[]): number[] {
  const counts = Array.from({ length: NUMBER_COUNT + 1 }, () => 0)
  for (const ticket of tickets) counts[ticket.number] += 1
  return counts
}

export function yoursMap(tickets: Ticket[]): number[] {
  const counts = Array.from({ length: NUMBER_COUNT + 1 }, () => 0)
  for (const ticket of tickets) {
    if (ticket.owner === YOU) counts[ticket.number] += 1
  }
  return counts
}

export function hotNumbers(tickets: Ticket[], take = 5): number[] {
  const counts = occupancyMap(tickets)
  const ranked = [...NUMBERS].sort((a, b) => {
    const diff = counts[b]! - counts[a]!
    return diff !== 0 ? diff : a - b
  })
  if (tickets.length === 0) return ranked.slice(0, take)
  return ranked.slice(0, take)
}

export function coldNumbers(tickets: Ticket[], take = 5): number[] {
  const counts = occupancyMap(tickets)
  const ranked = [...NUMBERS].sort((a, b) => {
    const diff = counts[a]! - counts[b]!
    return diff !== 0 ? diff : a - b
  })
  return ranked.slice(0, take)
}

export function potValue(tickets: Ticket[], rollover: number) {
  return tickets.length * TICKET_PRICE + rollover
}

export function houseCutOf(pot: number) {
  return Math.floor((pot * HOUSE_BPS) / 10_000)
}

export function settleRound(tickets: Ticket[], winningNumber: number, rollover: number) {
  const pot = potValue(tickets, rollover)
  const winners = tickets.filter((t) => t.number === winningNumber)
  if (winners.length === 0) {
    return {
      pot,
      prize: 0,
      houseCut: 0,
      winnerTickets: 0,
      payoutPerTicket: 0,
      youWon: 0,
      nextRollover: pot,
      rollover: true,
    }
  }
  const houseCut = houseCutOf(pot)
  const prize = pot - houseCut
  const payoutPerTicket = prize / winners.length
  const youWon = winners.filter((t) => t.owner === YOU).length * payoutPerTicket
  return {
    pot,
    prize,
    houseCut,
    winnerTickets: winners.length,
    payoutPerTicket,
    youWon,
    nextRollover: 0,
    rollover: false,
  }
}
