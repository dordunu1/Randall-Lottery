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
  const rows = snap.data?.board ?? pool.players.map((owner) => ({ owner, label: short(owner) }))

  const board: BoardRow[] = rows
    .map((row) => {
      const you = row.owner.toLowerCase() === youLower
      return { rank: 0, owner: row.owner.toLowerCase(), label: you ? 'YOU' : row.label, you }
    })
    .sort((a, b) => (a.you !== b.you ? (a.you ? -1 : 1) : 0))
    .map((row, i) => ({ ...row, rank: i + 1 }))

  return {
    configured: isKeeperConfigured() || pool.source === 'chain',
    loading: snap.loading && board.length === 0,
    error: snap.error ?? pool.error,
    board,
    roundId: pool.roundId ?? snap.data?.roundId ?? null,
  }
}

function short(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}
