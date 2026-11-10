import { useMemo } from 'react'
import { useAccount, useReadContract } from 'wagmi'
import { formatUnits, type Hex } from 'viem'
import { isHandleSet, poolAbi, poolAddress } from '@/lib/chain'
import { USDC_DECIMALS } from '@/lib/config'
import { usePrivateView, type HandleRef } from '@/hooks/usePrivateView'

export type MySlip = {
  entered: boolean
  /** Decrypted tiles (empty slots dropped); null while sealed to this viewer. */
  tiles: number[] | null
  multiplier: number | null
  stake: number | null
  /** Encrypted hits once scored (tickets on the winning tile); null before scoring or while sealed. */
  hits: number | null
  /** Slip moved no cUSDC (balance too low) — it can never win. */
  void: boolean
}

/** The connected wallet's sealed slip for `roundId`, decrypted only for that wallet. */
export function useMySlip(roundId: number | null) {
  const { address } = useAccount()
  const pool = poolAddress()
  const enabled = Boolean(pool && address && roundId != null)
  const args = enabled ? ([BigInt(roundId!), address!] as const) : undefined

  const { data: entered, refetch: refetchEntered } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'hasEntered',
    args,
    query: { enabled, refetchInterval: 4000 },
  })

  const { data: slip, refetch: refetchSlip } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'slipOf',
    args,
    query: { enabled: enabled && entered === true, refetchInterval: 6000 },
  })

  const refs = useMemo<HandleRef[]>(() => {
    if (!slip) return []
    const [tiles, multiplier, stake, hits] = slip
    return [...tiles, multiplier, stake, hits].map((handle) => ({ handle: handle as Hex, contract: 'pool' }))
  }, [slip])
  const view = usePrivateView(refs)

  const value: MySlip = useMemo(() => {
    if (!entered || !slip) {
      return { entered: Boolean(entered), tiles: null, multiplier: null, stake: null, hits: null, void: false }
    }
    const [tileHandles, multHandle, stakeHandle, hitsHandle] = slip
    const tiles = tileHandles.map((h) => view.valueOf(h as Hex))
    const mult = view.valueOf(multHandle as Hex)
    const stake = view.valueOf(stakeHandle as Hex)
    // Unset until scoreBatch reaches this slip — unknown, not a miss.
    const hits = isHandleSet(hitsHandle as string) ? view.valueOf(hitsHandle as Hex) : null
    const known = tiles.every((t) => t != null) && mult != null && stake != null
    return {
      entered: true,
      tiles: known ? tiles.map(Number).filter((n) => n > 0) : null,
      multiplier: mult != null ? Number(mult) : null,
      stake: stake != null ? Number(formatUnits(stake, USDC_DECIMALS)) : null,
      hits: hits != null ? Number(hits) : null,
      void: stake === 0n,
    }
  }, [entered, slip, view])

  return {
    ...value,
    revealed: view.revealed,
    reveal: view.reveal,
    granting: view.granting,
    decrypting: view.decrypting,
    refetch: () => {
      void refetchEntered()
      void refetchSlip()
    },
  }
}
