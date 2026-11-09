import { useEffect, useState } from 'react'
import { KEEPER_API_URL } from '@/lib/config'

/** Keeper `/api/analytics` — public aggregates only; stakes, pots and winners stay encrypted. */
export type AnalyticsSnapshot = {
  updatedAt: string
  round: { id: number; status: string; players: number; endsAt: number }
  lifetime: {
    draws: number
    rollovers: number
    winningTickets: number
    uniquePlayers: number
    entries: number
    /** Last volume the house made publicly decryptable (cUSDC); null until revealed. */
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

const POLL_MS = 8000

function isKeeperConfigured() {
  return /^https?:\/\/.+/.test(KEEPER_API_URL)
}

export function useAnalytics(enabled: boolean) {
  const [data, setData] = useState<AnalyticsSnapshot | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled || !isKeeperConfigured()) {
      setData(null)
      setError(null)
      setLoading(false)
      return
    }

    let cancelled = false

    async function load() {
      try {
        setLoading(true)
        const base = KEEPER_API_URL.replace(/\/$/, '')
        const res = await fetch(`${base}/api/analytics`)
        if (!res.ok) throw new Error(`Analytics ${res.status}`)
        const json = (await res.json()) as AnalyticsSnapshot
        if (cancelled) return
        setData(json)
        setError(null)
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Analytics unavailable')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    const timer = window.setInterval(() => void load(), POLL_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [enabled])

  return { data, loading, error, configured: isKeeperConfigured() }
}
