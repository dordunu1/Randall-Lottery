import { useMemo } from 'react'
import { useAccount, useReadContracts } from 'wagmi'
import { formatUnits, type Hex } from 'viem'
import { poolAbi, poolAddress } from '@/lib/chain'
import { USDC_DECIMALS } from '@/lib/config'
import { usePoolState } from '@/hooks/usePoolState'
import { usePrivateView, type HandleRef } from '@/hooks/usePrivateView'

/** Most recent slips decrypted at once (8 small handles each, chunked by the SDK). */
const MAX_SLIPS = 12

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
 * The connected wallet's slips across past rounds (from the keeper's public entry log),
 * decrypted with the same single permit as the live slip.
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
    query: { enabled: contracts.length > 0, staleTime: 60_000 },
  })

  const refs = useMemo<HandleRef[]>(() => {
    if (!data) return []
    return data.flatMap((row) => {
      if (row.status !== 'success' || !row.result) return []
      const [tiles, multiplier, stake] = row.result
      return [...tiles, multiplier, stake].map((handle) => ({ handle: handle as Hex, contract: 'pool' as const }))
    })
  }, [data])
  const view = usePrivateView(refs)

  const slips = useMemo<PastSlip[]>(
    () =>
      entries.map((entry, i) => {
        const row = data?.[i]
        const base = { round: entry.roundId, txHash: entry.txHash }
        if (!row || row.status !== 'success' || !row.result) {
          return { ...base, tiles: null, multiplier: null, stake: null, void: false }
        }
        const [tileHandles, multHandle, stakeHandle] = row.result
        const tiles = tileHandles.map((h) => view.valueOf(h as Hex))
        const mult = view.valueOf(multHandle as Hex)
        const stake = view.valueOf(stakeHandle as Hex)
        const known = tiles.every((t) => t != null) && mult != null && stake != null
        return {
          ...base,
          tiles: known ? tiles.map(Number).filter((n) => n > 0) : null,
          multiplier: mult != null ? Number(mult) : null,
          stake: stake != null ? Number(formatUnits(stake, USDC_DECIMALS)) : null,
          void: stake === 0n,
        }
      }),
    [data, entries, view],
  )

  const byRound = useMemo(() => new Map(slips.map((s) => [s.round, s])), [slips])

  return {
    slips,
    byRound,
    revealed: view.revealed,
    reveal: view.reveal,
    granting: view.granting,
    /** Permit granted and values still on their way back from the relayer. */
    decrypting: view.revealed && refs.length > 0 && slips.some((s) => s.tiles == null),
  }
}

/** Tickets a decrypted slip holds on `ball` (the contract computes the same under FHE). */
export function ticketsOn(slip: PastSlip, ball: number): number {
  if (!slip.tiles || slip.void || !ball) return 0
  return slip.tiles.includes(ball) ? (slip.multiplier ?? 0) : 0
}
