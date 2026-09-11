import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  useAccount,
  usePublicClient,
  useReadContract,
  useSwitchChain,
  useWriteContract,
} from 'wagmi'
import { formatUnits, maxUint256, pad, parseUnits } from 'viem'
import { usdcAbi } from '@/lib/chain'
import { USDC_DECIMALS } from '@/lib/config'
import {
  buildCctpQuote,
  CCTP_CHAINS,
  CCTP_FORWARD_HOOK_DATA,
  fetchCctpForwardFees,
  fetchCctpMessageByTx,
  getCctpChain,
  TOKEN_MESSENGER_V2,
  tokenMessengerV2Abi,
  type CctpChainId,
  type CctpQuote,
} from '@/lib/cctp'

export type BridgePhase =
  | 'idle'
  | 'quoting'
  | 'switching'
  | 'approving'
  | 'burning'
  | 'forwarding'
  | 'done'
  | 'error'

function describeError(error: unknown) {
  if (error instanceof Error) {
    const msg = error.message
    if (/user rejected|denied|cancelled/i.test(msg)) return 'Transaction cancelled in wallet.'
    if (/insufficient funds/i.test(msg)) return 'Not enough native gas on the source chain.'
    return msg.split('\n')[0] ?? msg
  }
  return 'Bridge failed.'
}

export function useCctpBridge(enabled: boolean) {
  const { address, isConnected, chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()

  const [fromId, setFromId] = useState<CctpChainId>('base-sepolia')
  const [toId, setToId] = useState<CctpChainId>('polygon-amoy')
  const [amountInput, setAmountInput] = useState('5')
  const [quote, setQuote] = useState<CctpQuote | null>(null)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [phase, setPhase] = useState<BridgePhase>('idle')
  const [error, setError] = useState<string | null>(null)
  const [burnTx, setBurnTx] = useState<string | null>(null)
  const [mintTx, setMintTx] = useState<string | null>(null)

  const from = useMemo(() => getCctpChain(fromId), [fromId])
  const to = useMemo(() => getCctpChain(toId), [toId])
  const publicClient = usePublicClient({ chainId: from.chain.id })

  const transferAmount = useMemo(() => {
    try {
      const n = Number(amountInput)
      if (!Number.isFinite(n) || n <= 0) return 0n
      return parseUnits(amountInput as `${number}`, USDC_DECIMALS)
    } catch {
      return 0n
    }
  }, [amountInput])

  const sameChain = fromId === toId

  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: from.usdc,
    abi: usdcAbi,
    functionName: 'allowance',
    args: address ? [address, TOKEN_MESSENGER_V2] : undefined,
    chainId: from.chain.id,
    query: { enabled: Boolean(enabled && address && isConnected && !sameChain) },
  })

  const { data: balanceRaw, refetch: refetchBalance } = useReadContract({
    address: from.usdc,
    abi: usdcAbi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: from.chain.id,
    query: { enabled: Boolean(enabled && address && isConnected) },
  })

  const fromBalance = useMemo(
    () => (balanceRaw != null ? Number(formatUnits(balanceRaw, USDC_DECIMALS)) : 0),
    [balanceRaw],
  )

  useEffect(() => {
    if (!enabled || transferAmount <= 0n || sameChain) {
      setQuote(null)
      setQuoteError(sameChain ? 'Pick two different chains.' : null)
      return
    }

    let cancelled = false
    setPhase((p) => (p === 'idle' || p === 'quoting' || p === 'error' ? 'quoting' : p))
    setQuoteError(null)

    void (async () => {
      try {
        const tiers = await fetchCctpForwardFees(from.domain, to.domain)
        if (cancelled) return
        setQuote(buildCctpQuote(transferAmount, tiers))
        setPhase((p) => (p === 'quoting' ? 'idle' : p))
      } catch (err) {
        if (cancelled) return
        setQuote(null)
        setQuoteError(err instanceof Error ? err.message : 'Fee quote failed')
        setPhase((p) => (p === 'quoting' ? 'idle' : p))
      }
    })()

    return () => {
      cancelled = true
    }
  }, [enabled, from.domain, sameChain, to.domain, transferAmount])

  const setFromChain = useCallback((id: CctpChainId) => {
    setFromId(id)
    setToId((prev) => (prev === id ? (id === 'polygon-amoy' ? 'base-sepolia' : 'polygon-amoy') : prev))
    setPhase('idle')
    setError(null)
    setBurnTx(null)
    setMintTx(null)
  }, [])

  const setToChain = useCallback((id: CctpChainId) => {
    setToId(id)
    setFromId((prev) => (prev === id ? (id === 'polygon-amoy' ? 'base-sepolia' : 'polygon-amoy') : prev))
    setPhase('idle')
    setError(null)
    setBurnTx(null)
    setMintTx(null)
  }, [])

  const flip = useCallback(() => {
    setFromId(toId)
    setToId(fromId)
    setPhase('idle')
    setError(null)
    setBurnTx(null)
    setMintTx(null)
  }, [fromId, toId])

  const bridge = useCallback(async () => {
    if (!address || !quote || !publicClient) {
      setError('Connect a wallet and enter an amount.')
      setPhase('error')
      return
    }
    if (sameChain || quote.totalBurn <= 0n) return

    setError(null)
    setBurnTx(null)
    setMintTx(null)

    try {
      if (chainId !== from.chain.id) {
        setPhase('switching')
        await switchChainAsync({ chainId: from.chain.id })
      }

      let allowed = allowance ?? 0n
      if (allowed < quote.totalBurn) {
        setPhase('approving')
        const approveHash = await writeContractAsync({
          chainId: from.chain.id,
          address: from.usdc,
          abi: usdcAbi,
          functionName: 'approve',
          args: [TOKEN_MESSENGER_V2, maxUint256],
        })
        await publicClient.waitForTransactionReceipt({ hash: approveHash })
        const refreshed = await refetchAllowance()
        allowed = refreshed.data ?? 0n
        if (allowed < quote.totalBurn) {
          throw new Error('USDC approve for TokenMessenger did not settle. Try again.')
        }
      }

      setPhase('burning')
      const mintRecipient = pad(address, { size: 32 })
      const burnHash = await writeContractAsync({
        chainId: from.chain.id,
        address: TOKEN_MESSENGER_V2,
        abi: tokenMessengerV2Abi,
        functionName: 'depositForBurnWithHook',
        args: [
          quote.totalBurn,
          to.domain,
          mintRecipient,
          from.usdc,
          pad('0x', { size: 32 }),
          quote.maxFee,
          quote.finalityThreshold,
          CCTP_FORWARD_HOOK_DATA,
        ],
      })
      setBurnTx(burnHash)
      await publicClient.waitForTransactionReceipt({ hash: burnHash })

      setPhase('forwarding')
      const started = Date.now()
      let forwardHash: string | undefined
      while (Date.now() - started < 180_000) {
        const msg = await fetchCctpMessageByTx(from.domain, burnHash)
        if (msg?.forwardTxHash) {
          forwardHash = msg.forwardTxHash
          break
        }
        await new Promise((r) => setTimeout(r, 2500))
      }
      if (forwardHash) setMintTx(forwardHash)
      setPhase('done')
      void refetchBalance()
    } catch (err) {
      setError(describeError(err))
      setPhase('error')
    }
  }, [
    address,
    allowance,
    chainId,
    from,
    publicClient,
    quote,
    refetchAllowance,
    refetchBalance,
    sameChain,
    switchChainAsync,
    to.domain,
    writeContractAsync,
  ])

  const reset = useCallback(() => {
    setPhase('idle')
    setError(null)
    setBurnTx(null)
    setMintTx(null)
  }, [])

  return {
    chains: CCTP_CHAINS,
    fromId,
    toId,
    setFromChain,
    setToChain,
    flip,
    from,
    to,
    amountInput,
    setAmountInput,
    transferAmount,
    quote,
    quoteError,
    fromBalance,
    phase,
    error,
    burnTx,
    mintTx,
    isConnected,
    address,
    onSourceChain: chainId === from.chain.id,
    sameChain,
    bridge,
    reset,
    busy:
      phase === 'quoting' ||
      phase === 'switching' ||
      phase === 'approving' ||
      phase === 'burning' ||
      phase === 'forwarding',
  }
}
