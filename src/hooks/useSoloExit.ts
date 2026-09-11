import { useCallback, useState } from 'react'
import { useAccount, usePublicClient, useReadContract, useWriteContract } from 'wagmi'
import { formatUnits } from 'viem'
import { CONTRACT_ADDRESS, isChainConfigured, poolAbi } from '@/lib/chain'
import { USDC_DECIMALS } from '@/lib/config'

function describeTxError(error: unknown) {
  if (error instanceof Error) {
    const msg = error.message
    if (/user rejected|denied|cancelled/i.test(msg)) return 'Transaction cancelled in wallet.'
    return msg.split('\n')[0] ?? msg
  }
  return 'Transaction failed.'
}

export function useSoloExit(onSuccess?: () => void) {
  const { address, isConnected } = useAccount()
  const publicClient = usePublicClient()
  const pool = isChainConfigured() ? (CONTRACT_ADDRESS as `0x${string}`) : undefined
  const [exiting, setExiting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { writeContractAsync } = useWriteContract()

  const { data: roundDepositRaw, refetch: refetchDeposit } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'roundDepositOf',
    args: address ? [address] : undefined,
    query: { enabled: Boolean(pool && address && isConnected), refetchInterval: 4000 },
  })

  const roundDeposit =
    roundDepositRaw != null ? Number(formatUnits(roundDepositRaw, USDC_DECIMALS)) : 0

  const soloExit = useCallback(async () => {
    if (!pool || !address || !publicClient) return
    setExiting(true)
    setError(null)
    try {
      const hash = await writeContractAsync({
        address: pool,
        abi: poolAbi,
        functionName: 'soloExit',
      })
      await publicClient.waitForTransactionReceipt({ hash })
      await refetchDeposit()
      onSuccess?.()
    } catch (err) {
      setError(describeTxError(err))
      throw err
    } finally {
      setExiting(false)
    }
  }, [address, onSuccess, pool, publicClient, refetchDeposit, writeContractAsync])

  return {
    soloExit,
    exiting,
    error,
    roundDeposit,
    hasRoundDeposit: roundDeposit > 0,
  }
}
