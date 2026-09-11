import { useEffect, useState } from 'react'
import { useAccount } from 'wagmi'
import type { BoardRow } from '@/lib/board'
import { usePoolState } from '@/hooks/usePoolState'
import { KEEPER_API_URL } from '@/lib/config'

type KeeperBoardPlayer = {
  owner: string
  label: string
  tickets: number
  stake: number
  numbers: number[]
}

type KeeperBoardResponse = {
  roundId: number
  endsAt: number
  status: 'open' | 'drawing' | 'settled'
  pot: number
  ticketCount: number
  board: KeeperBoardPlayer[]
  updatedAt: string
}

const POLL_MS = 4000

function isKeeperConfigured() {
  return /^https?:\/\/.+/.test(KEEPER_API_URL)
}

export function useRoundBoard() {
  const pool = usePoolState()
  const { address } = useAccount()
  const [boardData, setBoardData] = useState<KeeperBoardPlayer[]>([])
  const [loading, setLoading] = useState(isKeeperConfigured())
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isKeeperConfigured()) {
      setBoardData([])
      setError(null)
      setLoading(false)
      return
    }

    let cancelled = false

    async function loadBoard() {
      try {
        const base = KEEPER_API_URL.replace(/\/$/, '')
        const res = await fetch(`${base}/api/board`)
        if (!res.ok) throw new Error(`Keeper API ${res.status}`)
        const json = (await res.json()) as KeeperBoardResponse
        if (cancelled) return
        setBoardData(json.board)
        setError(null)
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Keeper API unavailable')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadBoard()
    const timer = window.setInterval(() => void loadBoard(), POLL_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  const youLower = address?.toLowerCase()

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
    loading: (loading && board.length === 0) || pool.loading,
    error: error ?? pool.error,
    board,
    roundId: pool.roundId,
  }
}
