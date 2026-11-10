import { useMemo } from 'react'
import { useAccount, useReadContract } from 'wagmi'
import { formatUnits, type Hex } from 'viem'
import { isHandleSet, poolAbi, poolAddress } from '@/lib/chain'
import { USDC_DECIMALS } from '@/lib/config'
import { usePrivateView, type HandleRef } from '@/hooks/usePrivateView'
import { usePoolState } from '@/hooks/usePoolState'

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

  const poolState = usePoolState()
  const you = address?.toLowerCase()
  const keeperEntered = Boolean(
    you &&
      roundId != null &&
      ((roundId === poolState.roundId && poolState.players.includes(you)) ||
        poolState.recentEntries.some((e) => e.roundId === roundId && e.player.toLowerCase() === you)),
  )

  // One chain read per round (refetched after our own enter tx); the keeper board covers the rest.
  const { data: chainEntered, refetch: refetchEntered } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'hasEntered',
    args,
    query: { enabled: enabled && !keeperEntered, staleTime: Infinity },
  })
  const entered = keeperEntered || chainEntered === true

  // Handles only change at entry and when scoring sets `hits` — refetch once per change, not on a timer.
  const scored =
    roundId != null &&
    poolState.roundId != null &&
    (roundId < poolState.roundId ||
      (roundId === poolState.roundId &&
        (poolState.status === 'splitting' || poolState.status === 'crediting' || poolState.status === 'settled')))

  const { data: slip, refetch: refetchSlip } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'slipOf',
    args,
    scopeKey: scored ? 'scored' : 'open',
    query: {
      enabled: enabled && entered,
      staleTime: Infinity,
      // Keep the open-round handles on screen while the post-scoring read lands — same round only.
      placeholderData: (prev, prevQuery) => {
        const prevArgs = (prevQuery?.queryKey[1] as { args?: readonly unknown[] } | undefined)?.args
        return prevArgs && String(prevArgs[0]) === String(roundId) ? prev : undefined
      },
    },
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
