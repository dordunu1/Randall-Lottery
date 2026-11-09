import { useCallback, useMemo } from 'react'
import type { Address, Hex } from 'viem'
import { useAccount } from 'wagmi'
import { useDecryptValues, useGrantPermit, useHasPermit } from '@zama-fhe/react-sdk'
import { CUSDC_ADDRESS, isHandleSet, poolAddress } from '@/lib/chain'

export type HandleRef = { handle: Hex | undefined; contract: 'pool' | 'cusdc' }

function permitContracts(): Address[] {
  const pool = poolAddress()
  return pool ? [pool, CUSDC_ADDRESS] : [CUSDC_ADDRESS]
}

function asBigInt(value: unknown): bigint {
  if (typeof value === 'bigint') return value
  if (typeof value === 'boolean') return value ? 1n : 0n
  if (typeof value === 'number' || typeof value === 'string') {
    try {
      return BigInt(value)
    } catch {
      return 0n
    }
  }
  return 0n
}

/**
 * One EIP-712 permit covers Randall + cUSDC. Once granted, every handle this wallet is
 * allowed on decrypts through the relayer; nobody else ever sees the clear values.
 */
export function usePrivateView(refs: HandleRef[]) {
  const { address } = useAccount()
  const contracts = useMemo(permitContracts, [])

  const { data: hasPermitRaw, isLoading: permitLoading } = useHasPermit(
    { contractAddresses: contracts },
    { enabled: Boolean(address) },
  )
  const revealed = Boolean(address && hasPermitRaw === true)
  const { mutateAsync: grantPermit, isPending: granting } = useGrantPermit()

  const inputs = useMemo(() => {
    if (!revealed) return []
    const pool = poolAddress()
    const seen = new Set<string>()
    const out: { encryptedValue: Hex; contractAddress: Address }[] = []
    for (const ref of refs) {
      if (!isHandleSet(ref.handle)) continue
      const contractAddress = ref.contract === 'cusdc' ? CUSDC_ADDRESS : pool
      if (!contractAddress) continue
      const key = `${ref.handle}:${contractAddress}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ encryptedValue: ref.handle, contractAddress })
    }
    return out
  }, [refs, revealed])

  const query = useDecryptValues(inputs, { enabled: inputs.length > 0 })

  const reveal = useCallback(async () => {
    if (!address || revealed) return
    await grantPermit(contracts)
  }, [address, contracts, grantPermit, revealed])

  /** Clear value: 0n when the handle was never set, null while hidden or decrypting. */
  const valueOf = useCallback(
    (handle: Hex | undefined): bigint | null => {
      if (!isHandleSet(handle)) return 0n
      if (!revealed) return null
      const data = query.data as Record<string, unknown> | undefined
      if (!data) return null
      const key = Object.keys(data).find((k) => k.toLowerCase() === handle.toLowerCase())
      return key ? asBigInt(data[key]) : null
    },
    [query.data, revealed],
  )

  return {
    revealed,
    permitLoading,
    granting,
    decrypting: query.isFetching,
    error: (query.error as Error | null) ?? null,
    reveal,
    valueOf,
    refetch: query.refetch,
  }
}
