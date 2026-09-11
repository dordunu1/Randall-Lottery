import { useEffect, useState } from 'react'
import { KEEPER_API_URL } from '@/lib/config'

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
    /** @deprecated prefer houseFeesAllTime — kept for older keepers */
    houseFeesAccrued?: number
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

const POLL_MS = 8000

function isKeeperConfigured() {
  return /^https?:\/\/.+/.test(KEEPER_API_URL)
}

function normalizeAnalytics(json: AnalyticsSnapshot): AnalyticsSnapshot {
  const pending = json.lifetime.housePending ?? 0
  const allTime =
    json.lifetime.houseFeesAllTime ??
    json.lifetime.houseFeesAccrued ??
    json.lifetime.houseFeesWindow ??
    0
  const withdrawn =
    json.lifetime.houseWithdrawn ??
    json.lifetime.houseClaimedEstimate ??
    Math.max(0, Math.round((allTime - pending) * 1e6) / 1e6)
  return {
    ...json,
    lifetime: {
      ...json.lifetime,
      houseFeesAllTime: allTime,
      houseFeesWindow: json.lifetime.houseFeesWindow ?? json.lifetime.houseFeesAccrued ?? 0,
      housePending: pending,
      houseWithdrawn: withdrawn,
      houseClaimedEstimate: withdrawn,
    },
  }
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
        setData(normalizeAnalytics(json))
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
