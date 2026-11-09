import { useCallback } from 'react'
import { useAccount, useWriteContract } from 'wagmi'
import { useEncrypt } from '@zama-fhe/react-sdk'
import type { Hex } from 'viem'
import { CUSDC_ADDRESS, cusdcAbi, poolAbi, poolAddress } from '@/lib/chain'
import { MAX_PICKS, type Multiplier } from '@/lib/config'
import { useTx } from '@/hooks/useTx'

/** Operator approval lasts a year; Randall can only pull the exact encrypted cost of a slip. */
const OPERATOR_SECONDS = 365 * 24 * 60 * 60

export function useEnterRound(onSuccess?: () => void) {
  const { address, isConnected } = useAccount()
  const pool = poolAddress()
  const { writeContractAsync } = useWriteContract()
  const { mutateAsync: encrypt } = useEncrypt()
  const tx = useTx()

  const enterRound = useCallback(
    async (numbers: number[], multiplier: Multiplier, needsOperator: boolean) => {
      if (!pool || !address) throw new Error('Pool or wallet not ready.')
      if (numbers.length === 0 || numbers.length > MAX_PICKS) return

      const tiles = [...numbers, ...Array(MAX_PICKS - numbers.length).fill(0)] as number[]
      const steps: Array<() => Promise<Hex | void>> = []

      if (needsOperator) {
        steps.push(() =>
          writeContractAsync({
            address: CUSDC_ADDRESS,
            abi: cusdcAbi,
            functionName: 'setOperator',
            args: [pool, Math.floor(Date.now() / 1000) + OPERATOR_SECONDS],
          }),
        )
      }

      steps.push(async () => {
        const { encryptedValues, inputProof } = await encrypt({
          contractAddress: pool,
          userAddress: address,
          values: [...tiles, multiplier].map((v) => ({ type: 'euint8' as const, value: BigInt(v) })),
        })
        const handles = encryptedValues.map((h) => h as Hex)
        return writeContractAsync({
          address: pool,
          abi: poolAbi,
          functionName: 'enter',
          args: [
            [handles[0]!, handles[1]!, handles[2]!, handles[3]!, handles[4]!],
            handles[5]!,
            inputProof as Hex,
          ],
        })
      })

      await tx.run('enter', steps)
      onSuccess?.()
    },
    [address, encrypt, onSuccess, pool, tx, writeContractAsync],
  )

  return {
    enterRound,
    entering: tx.busy === 'enter',
    error: tx.error,
    canEnterOnChain: Boolean(pool && isConnected),
  }
}
