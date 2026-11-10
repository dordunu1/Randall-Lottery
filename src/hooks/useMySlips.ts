import { useMemo } from 'react'
import { useAccount, useReadContracts } from 'wagmi'
import { formatUnits, type Hex } from 'viem'
import { poolAbi, poolAddress } from '@/lib/chain'
import { USDC_DECIMALS } from '@/lib/config'
import { usePoolState } from '@/hooks/usePoolState'
import { usePrivateView, type HandleRef } from '@/hooks/usePrivateView'

const MAX_SLIPS = 12

/** A past entry with its encrypted handles (5 tiles, multiplier, stake), not yet decrypted. */
export type SealedSlip = {
  round: number
  txHash: string
  handles: Hex[] | null
}

export type PastSlip = {
  round: number
  txHash: string
  /** Decrypted picks; null while sealed or decrypting. */
  tiles: number[] | null
  multiplier: number | null
  stake: number | null
  void: boolean
}

/**
 * The connected wallet's slips across past rounds (from the keeper's public entry log).
 * Handles are read once in a single multicall; each slip is decrypted on its own (see usePastSlip).
 */
export function useMySlips() {
  const { address } = useAccount()
  const pool = poolAddress()
  const { recentEntries } = usePoolState()
  const you = address?.toLowerCase()

  const entries = useMemo(() => {
    if (!you) return []
    return recentEntries
      .filter((e) => e.player.toLowerCase() === you)
      .sort((a, b) => b.roundId - a.roundId)
      .slice(0, MAX_SLIPS)
  }, [recentEntries, you])

  const contracts = useMemo(
    () =>
      pool && address
        ? entries.map((e) => ({
            address: pool,
            abi: poolAbi,
            functionName: 'slipOf' as const,
            args: [BigInt(e.roundId), address] as const,
          }))
        : [],
    [address, entries, pool],
  )

  const { data } = useReadContracts({
    contracts,
    query: { enabled: contracts.length > 0, staleTime: Infinity },
  })

  const slips = useMemo<SealedSlip[]>(
    () =>
      entries.map((entry, i) => {
        const row = data?.[i]
        const handles =
          row && row.status === 'success' && row.result
            ? ([...row.result[0], row.result[1], row.result[2]] as Hex[])
            : null
        return { round: entry.roundId, txHash: entry.txHash, handles }
      }),
    [data, entries],
  )

  const byRound = useMemo(() => new Map(slips.map((s) => [s.round, s])), [slips])
  const view = usePrivateView([])

  return { slips, byRound, revealed: view.revealed, reveal: view.reveal, granting: view.granting }
}

/**
 * Decrypts one past slip. Its own relayer request keeps a stable cache key, so new rounds
 * entering the history never restart decryptions already in flight.
 */
export function usePastSlip(sealed: SealedSlip) {
  const refs = useMemo<HandleRef[]>(
    () => (sealed.handles ?? []).map((handle) => ({ handle, contract: 'pool' as const })),
    [sealed.handles],
  )
  const view = usePrivateView(refs)

  const slip = useMemo<PastSlip>(() => {
    const base = { round: sealed.round, txHash: sealed.txHash }
    if (!sealed.handles) return { ...base, tiles: null, multiplier: null, stake: null, void: false }
    const values = sealed.handles.map((h) => view.valueOf(h))
    const tiles = values.slice(0, 5)
    const mult = values[5]
    const stake = values[6]
    const known = tiles.every((t) => t != null) && mult != null && stake != null
    return {
      ...base,
      tiles: known ? tiles.map(Number).filter((n) => n > 0) : null,
      multiplier: mult != null ? Number(mult) : null,
      stake: stake != null ? Number(formatUnits(stake, USDC_DECIMALS)) : null,
      void: stake === 0n,
    }
  }, [sealed, view])

  return {
    slip,
    revealed: view.revealed,
    decrypting: view.revealed && view.decrypting,
    failed: view.revealed && view.error != null && slip.tiles == null,
    retry: () => void view.refetch(),
  }
}

/** Tickets a decrypted slip holds on `ball` (the contract computes the same under FHE). */
export function ticketsOn(slip: PastSlip, ball: number): number {
  if (!slip.tiles || slip.void || !ball) return 0
  return slip.tiles.includes(ball) ? (slip.multiplier ?? 0) : 0
}
