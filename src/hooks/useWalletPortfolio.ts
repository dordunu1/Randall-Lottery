import { useCallback, useMemo } from 'react'
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { formatUnits } from 'viem'
import { AMOY_USDC, CONTRACT_ADDRESS, isChainConfigured, poolAbi, usdcAbi } from '@/lib/chain'
import { HOUSE_ADDRESS, USDC_DECIMALS } from '@/lib/config'

export function useWalletPortfolio() {
  const { address, isConnected } = useAccount()
  const pool = isChainConfigured() ? (CONTRACT_ADDRESS as `0x${string}`) : undefined

  const isHouse = useMemo(() => {
    if (!address || !HOUSE_ADDRESS) return false
    return /^0x[a-fA-F0-9]{40}$/i.test(HOUSE_ADDRESS) && address.toLowerCase() === HOUSE_ADDRESS.toLowerCase()
  }, [address])

  const { data: usdcBalanceRaw, refetch: refetchUsdc } = useReadContract({
    address: AMOY_USDC,
    abi: usdcAbi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address && isConnected) },
  })

  const { data: pendingRaw, refetch: refetchPending } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'pending',
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address && isConnected && pool) },
  })

  const { data: houseStatsRaw, refetch: refetchHouseStats } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'getHouseStats',
    query: { enabled: Boolean(pool && isHouse) },
  })

  const { data: depositedRaw, refetch: refetchDeposited } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'depositedOf',
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address && isConnected && pool) },
  })

  const { writeContract, data: claimHash, isPending: claiming, reset } = useWriteContract()
  const { isLoading: confirming } = useWaitForTransactionReceipt({ hash: claimHash })

  const walletUsdc = useMemo(
    () => (usdcBalanceRaw != null ? Number(formatUnits(usdcBalanceRaw, USDC_DECIMALS)) : 0),
    [usdcBalanceRaw],
  )
  const playerPending = useMemo(
    () => (pendingRaw != null ? Number(formatUnits(pendingRaw, USDC_DECIMALS)) : 0),
    [pendingRaw],
  )
  const houseFeePending = useMemo(() => {
    if (!isHouse || !houseStatsRaw) return 0
    return Number(formatUnits(houseStatsRaw[1], USDC_DECIMALS))
  }, [houseStatsRaw, isHouse])
  const houseFeesAllTime = useMemo(() => {
    if (!isHouse || !houseStatsRaw) return 0
    return Number(formatUnits(houseStatsRaw[0], USDC_DECIMALS))
  }, [houseStatsRaw, isHouse])
  const houseWithdrawn = useMemo(() => {
    if (!isHouse || !houseStatsRaw) return 0
    return Number(formatUnits(houseStatsRaw[2], USDC_DECIMALS))
  }, [houseStatsRaw, isHouse])

  /** What the connected wallet should claim next (house fees take priority for house wallet). */
  const pendingClaim = isHouse ? houseFeePending || playerPending : playerPending
  const claimIsHouseFees = isHouse && houseFeePending > 0

  const lifetimeDeposited = useMemo(
    () => (depositedRaw != null ? Number(formatUnits(depositedRaw, USDC_DECIMALS)) : 0),
    [depositedRaw],
  )

  const refetchAll = useCallback(() => {
    void refetchUsdc()
    void refetchPending()
    void refetchDeposited()
    void refetchHouseStats()
  }, [refetchDeposited, refetchHouseStats, refetchPending, refetchUsdc])

  const claim = useCallback(() => {
    if (!pool) return
    writeContract(
      {
        address: pool,
        abi: poolAbi,
        functionName: claimIsHouseFees ? 'claimHouseFees' : 'claim',
      },
      {
        onSuccess: () => {
          setTimeout(refetchAll, 1500)
        },
      },
    )
  }, [claimIsHouseFees, pool, refetchAll, writeContract])

  return {
    address,
    isConnected,
    isHouse,
    poolConfigured: Boolean(pool),
    walletUsdc,
    pendingClaim,
    playerPending,
    houseFeePending,
    houseFeesAllTime,
    houseWithdrawn,
    claimIsHouseFees,
    lifetimeDeposited,
    claim,
    claiming: claiming || confirming,
    refetchAll,
    resetClaim: reset,
  }
}
