import { useCallback } from 'react'
import { useWriteContract } from 'wagmi'
import { poolAbi, poolAddress } from '@/lib/chain'
import { useTx } from '@/hooks/useTx'

export function useSoloExit(onSuccess?: () => void) {
  const pool = poolAddress()
  const { writeContractAsync } = useWriteContract()
  const tx = useTx()

  const soloExit = useCallback(async () => {
    if (!pool) return
    await tx.run('solo', [() => writeContractAsync({ address: pool, abi: poolAbi, functionName: 'soloExit' })])
    onSuccess?.()
  }, [onSuccess, pool, tx, writeContractAsync])

  return { soloExit, exiting: tx.busy === 'solo', error: tx.error }
}
