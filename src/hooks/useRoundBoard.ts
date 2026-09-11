import { useEffect, useState } from 'react'
import { useAccount } from 'wagmi'
import type { BoardRow } from '@/lib/board'
import { usePoolState } from '@/hooks/usePoolState'
import {
  getKeeperBoardSnapshot,
  isKeeperConfigured,
  subscribeKeeperBoard,
} from '@/hooks/keeperBoardPoll'

export function useRoundBoard() {
  const pool = usePoolState()
  const { address } = useAccount()
  const [snap, setSnap] = useState(getKeeperBoardSnapshot)

  useEffect(() => subscribeKeeperBoard(() => setSnap(getKeeperBoardSnapshot())), [])

  const youLower = address?.toLowerCase()
  const boardData = snap.data?.board ?? []

  const board: BoardRow[] = boardData
    .map((row) => ({
      rank: 0,
      owner: row.owner,
      label: row.owner.toLowerCase() === youLower ? 'YOU' : row.label,
      tickets: row.tickets,
      stake: row.stake,
      numbers: row.numbers,
      you: row.owner.toLowerCase() === youLower,
    }))
    .sort((a, b) => {
      if (b.tickets !== a.tickets) return b.tickets - a.tickets
      if (b.stake !== a.stake) return b.stake - a.stake
      if (a.you !== b.you) return a.you ? -1 : 1
      return a.label.localeCompare(b.label)
    })
    .map((row, i) => ({ ...row, rank: i + 1 }))

  return {
    configured: isKeeperConfigured(),
    // Don't block board UI on chain round reads — show keeper data immediately.
    loading: snap.loading && board.length === 0,
    error: snap.error ?? pool.error,
    board,
    roundId: pool.roundId ?? snap.data?.roundId ?? null,
  }
}
