import { useCallback, useState } from 'react'
import { useAccount, usePublicClient, useReadContract, useWriteContract } from 'wagmi'
import { maxUint256 } from 'viem'
import {
  AMOY_USDC,
  isChainConfigured,
  poolAbi,
  ticketCostUnits,
  usdcAbi,
} from '@/lib/chain'
import { CONTRACT_ADDRESS, type Multiplier } from '@/lib/config'

function describeTxError(error: unknown) {
  if (error instanceof Error) {
    const msg = error.message
    if (/user rejected|denied|cancelled/i.test(msg)) return 'Transaction cancelled in wallet.'
    if (/insufficient funds/i.test(msg)) return 'Not enough POL for gas on Polygon Amoy.'
    if (/Paused|0x9e87\w*/i.test(msg)) return 'Entries are paused by the house.'
    return msg.split('\n')[0] ?? msg
  }
  return 'Transaction failed.'
}

export function useEnterRound(onSuccess?: () => void) {
  const { address, isConnected } = useAccount()
  const publicClient = usePublicClient()
  const pool = isChainConfigured() ? (CONTRACT_ADDRESS as `0x${string}`) : undefined
  const [entering, setEntering] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { writeContractAsync } = useWriteContract()

  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: AMOY_USDC,
    abi: usdcAbi,
    functionName: 'allowance',
    args: address && pool ? [address, pool] : undefined,
    query: { enabled: Boolean(address && pool && isConnected) },
  })

  const enterRound = useCallback(
    async (numbers: number[], multiplier: Multiplier) => {
      if (!pool || !address || !publicClient) {
        setError('Pool or wallet not ready.')
        return
      }
      if (numbers.length === 0) return

      setEntering(true)
      setError(null)

      try {
        const cost = ticketCostUnits(numbers.length, multiplier)
        let allowed = allowance ?? 0n

        // One-time max approve so later bets are a single `enter` confirmation.
        // Approving only `cost` forced approve+enter on every slip.
        if (allowed < cost) {
          const approveHash = await writeContractAsync({
            address: AMOY_USDC,
            abi: usdcAbi,
            functionName: 'approve',
            args: [pool, maxUint256],
          })
          await publicClient.waitForTransactionReceipt({ hash: approveHash })
          const refreshed = await refetchAllowance()
          allowed = refreshed.data ?? 0n
          if (allowed < cost) {
            throw new Error('USDC approve did not settle in time. Try again.')
          }
        }

        const enterHash = await writeContractAsync({
          address: pool,
          abi: poolAbi,
          functionName: 'enter',
          args: [numbers.map((n) => n), multiplier],
        })
        await publicClient.waitForTransactionReceipt({ hash: enterHash })
        onSuccess?.()
      } catch (err) {
        setError(describeTxError(err))
        throw err
      } finally {
        setEntering(false)
      }
    },
    [address, allowance, onSuccess, pool, publicClient, refetchAllowance, writeContractAsync],
  )

  return {
    enterRound,
    entering,
    error,
    canEnterOnChain: Boolean(pool && isConnected),
  }
}
