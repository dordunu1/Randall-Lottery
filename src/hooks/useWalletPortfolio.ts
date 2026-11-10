import { createContext, createElement, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { useAccount, useReadContract, useWriteContract } from 'wagmi'
import { formatUnits, type Hex } from 'viem'
import { CUSDC_ADDRESS, USDC_MOCK_ADDRESS, cusdcAbi, isHandleSet, poolAbi, poolAddress, usdcMockAbi } from '@/lib/chain'
import { HOUSE_ADDRESS, USDC_DECIMALS } from '@/lib/config'
import { usePrivateView, type HandleRef } from '@/hooks/usePrivateView'
import { useTx } from '@/hooks/useTx'
import { usePoolState } from '@/hooks/usePoolState'

/** Own-tx flows call refetchAll; this only catches changes made elsewhere (e.g. another tab). */
const READ_MS = 20_000

/** Keep the last value while a round-scoped re-read lands, but never across wallets. */
function sameAccount(address: string | undefined) {
  return <T,>(prev: T | undefined, prevQuery?: { queryKey: readonly unknown[] }) => {
    const prevArgs = (prevQuery?.queryKey[1] as { args?: readonly unknown[] } | undefined)?.args
    return address && String(prevArgs?.[0]).toLowerCase() === address.toLowerCase() ? prev : undefined
  }
}

function toAmount(value: bigint | null): number | null {
  return value == null ? null : Number(formatUnits(value, USDC_DECIMALS))
}

function useWalletPortfolioSource() {
  const { address, isConnected } = useAccount()
  const pool = poolAddress()
  const enabled = Boolean(address && isConnected)
  // Credits land when a round settles, i.e. when the next round opens — re-read then.
  const roundScope = `round-${usePoolState().roundId ?? 'none'}`

  const isHouse = useMemo(() => {
    if (!address || !/^0x[a-fA-F0-9]{40}$/i.test(HOUSE_ADDRESS)) return false
    return address.toLowerCase() === HOUSE_ADDRESS.toLowerCase()
  }, [address])

  const { data: cusdcHandle, refetch: refetchCusdc } = useReadContract({
    address: CUSDC_ADDRESS,
    abi: cusdcAbi,
    functionName: 'confidentialBalanceOf',
    args: address ? [address] : undefined,
    query: { enabled, refetchInterval: READ_MS },
  })

  const { data: usdcRaw, refetch: refetchUsdc } = useReadContract({
    address: USDC_MOCK_ADDRESS,
    abi: usdcMockAbi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    query: { enabled },
  })

  const { data: isOperator, refetch: refetchOperator } = useReadContract({
    address: CUSDC_ADDRESS,
    abi: cusdcAbi,
    functionName: 'isOperator',
    args: address && pool ? [address, pool] : undefined,
    query: { enabled: enabled && Boolean(pool) },
  })

  const { data: pendingHandle, refetch: refetchPending } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'pendingOf',
    args: address ? [address] : undefined,
    scopeKey: roundScope,
    query: { enabled: enabled && Boolean(pool), refetchInterval: READ_MS, placeholderData: sameAccount(address) },
  })

  const { data: winningsHandle, refetch: refetchWinnings } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'winningsOf',
    args: address ? [address] : undefined,
    scopeKey: roundScope,
    query: { enabled: enabled && Boolean(pool), refetchInterval: READ_MS, placeholderData: sameAccount(address) },
  })

  const { data: volumeHandle, refetch: refetchVolume } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'volumeHandle',
    query: { enabled: Boolean(pool && isHouse), refetchInterval: READ_MS },
  })

  const { data: houseFeesHandle, refetch: refetchFees } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'houseFeesHandle',
    query: { enabled: Boolean(pool && isHouse), refetchInterval: READ_MS },
  })

  const { data: lastVolumeRevealHandle, refetch: refetchReveal } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'lastVolumeRevealHandle',
    query: { enabled: Boolean(pool && isHouse) },
  })

  const { data: pausedRaw, refetch: refetchPaused } = useReadContract({
    address: pool,
    abi: poolAbi,
    functionName: 'paused',
    query: { enabled: Boolean(pool), refetchInterval: 30_000 },
  })

  const refs = useMemo<HandleRef[]>(
    () => [
      { handle: cusdcHandle as Hex | undefined, contract: 'cusdc' },
      { handle: pendingHandle as Hex | undefined, contract: 'pool' },
      { handle: winningsHandle as Hex | undefined, contract: 'pool' },
      ...(isHouse
        ? ([
            { handle: volumeHandle as Hex | undefined, contract: 'pool' },
            { handle: houseFeesHandle as Hex | undefined, contract: 'pool' },
          ] as HandleRef[])
        : []),
    ],
    [cusdcHandle, houseFeesHandle, isHouse, pendingHandle, volumeHandle, winningsHandle],
  )
  const view = usePrivateView(refs)

  const cusdc = toAmount(view.valueOf(cusdcHandle as Hex | undefined))
  const pending = toAmount(view.valueOf(pendingHandle as Hex | undefined))
  const winnings = toAmount(view.valueOf(winningsHandle as Hex | undefined))
  const houseVolume = isHouse ? toAmount(view.valueOf(volumeHandle as Hex | undefined)) : null
  const houseFees = isHouse ? toAmount(view.valueOf(houseFeesHandle as Hex | undefined)) : null
  const walletUsdc = usdcRaw != null ? Number(formatUnits(usdcRaw, USDC_DECIMALS)) : 0
  const paused = Boolean(pausedRaw)
  const volumeAlreadyPublic =
    Boolean(volumeHandle && lastVolumeRevealHandle) &&
    String(volumeHandle).toLowerCase() === String(lastVolumeRevealHandle).toLowerCase()

  const refetchAll = useCallback(() => {
    void refetchCusdc()
    void refetchUsdc()
    void refetchOperator()
    void refetchPending()
    void refetchWinnings()
    void refetchVolume()
    void refetchFees()
    void refetchReveal()
    void refetchPaused()
  }, [
    refetchCusdc,
    refetchFees,
    refetchOperator,
    refetchPaused,
    refetchPending,
    refetchReveal,
    refetchUsdc,
    refetchVolume,
    refetchWinnings,
  ])

  const { writeContractAsync } = useWriteContract()
  const tx = useTx()

  const call = useCallback(
    (key: string, functionName: 'claim' | 'claimHouseFees' | 'revealVolume') =>
      tx
        .run(key, [() => writeContractAsync({ address: pool!, abi: poolAbi, functionName })])
        .finally(() => setTimeout(refetchAll, 1200)),
    [pool, refetchAll, tx, writeContractAsync],
  )

  const hasCredits = Boolean(pendingHandle && /[1-9a-f]/i.test(String(pendingHandle).slice(2)))
  /** Only a decrypted, non-zero vault is claimable — never offer a claim on a ciphertext. */
  const claimable = view.revealed && pending != null && pending > 0

  const claim = useCallback(
    () => (claimable ? call('claim', 'claim') : Promise.resolve()),
    [call, claimable],
  )
  const claimHouseFees = useCallback(() => call('claimHouseFees', 'claimHouseFees'), [call])
  const revealVolume = useCallback(() => call('revealVolume', 'revealVolume'), [call])
  const setPaused = useCallback(
    (next: boolean) =>
      tx
        .run('pause', [
          () => writeContractAsync({ address: pool!, abi: poolAbi, functionName: 'setPaused', args: [next] }),
        ])
        .finally(() => setTimeout(() => void refetchPaused(), 1200)),
    [pool, refetchPaused, tx, writeContractAsync],
  )

  /** What the header / dock nudges toward: player winnings, or house fees for the house wallet. */
  const pendingClaim = (isHouse ? (houseFees ?? 0) || (pending ?? 0) : (pending ?? 0)) || 0
  const claimIsHouseFees = isHouse && (houseFees ?? 0) > 0

  return {
    address,
    isConnected,
    isHouse,
    poolConfigured: Boolean(pool),
    paused,
    isOperator: Boolean(isOperator),
    walletUsdc,
    cusdc,
    pending,
    winnings,
    houseVolume,
    houseFees,
    volumeAlreadyPublic,
    hasCredits,
    claimable,
    /** Permit granted, relayer still returning the clear value. */
    pendingLoading: view.revealed && hasCredits && pending == null,
    winningsLoading: view.revealed && isHandleSet(winningsHandle as string | undefined) && winnings == null,
    pendingClaim,
    claimIsHouseFees,
    revealed: view.revealed,
    reveal: view.reveal,
    granting: view.granting,
    decrypting: view.decrypting,
    decryptError: view.error,
    claim: claimIsHouseFees ? claimHouseFees : claim,
    claimPlayer: claim,
    claimHouseFees,
    revealVolume,
    setPaused,
    busy: tx.busy,
    claiming: tx.busy === 'claim' || tx.busy === 'claimHouseFees',
    pausing: tx.busy === 'pause',
    txError: tx.error,
    refetchAll,
  }
}

type WalletPortfolio = ReturnType<typeof useWalletPortfolioSource>

const WalletPortfolioContext = createContext<WalletPortfolio | null>(null)

/** Runs the wallet reads once for the whole table; every consumer shares the same polling. */
export function WalletPortfolioProvider({ children }: { children: ReactNode }) {
  const value = useWalletPortfolioSource()
  return createElement(WalletPortfolioContext.Provider, { value }, children)
}

export function useWalletPortfolio(): WalletPortfolio {
  const ctx = useContext(WalletPortfolioContext)
  if (!ctx) throw new Error('useWalletPortfolio must be used inside WalletPortfolioProvider')
  return ctx
}
