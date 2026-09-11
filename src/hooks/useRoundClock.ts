import { useEffect, useState } from 'react'
import type { Phase } from '@/lib/game'

export function useRoundClock(roundEndsAt: number, phase: Phase) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (phase !== 'open') {
      setNow(Date.now())
      return
    }
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [phase, roundEndsAt])

  return Math.max(0, roundEndsAt - now)
}
