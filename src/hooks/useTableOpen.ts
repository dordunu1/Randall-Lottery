import { usePoolState } from '@/hooks/usePoolState'

export function useTableOpen() {
  const pool = usePoolState()
  return pool.live && !pool.loading && pool.phase === 'open'
}

/** Pick numbers while the round is open or still syncing from chain/keeper. */
export function useTablePickable() {
  const pool = usePoolState()
  if (!pool.live) return false
  if (pool.loading) return true
  return pool.phase === 'open'
}

export function useTablePhase() {
  const pool = usePoolState()
  return pool.phase
}
