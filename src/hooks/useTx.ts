import { useCallback, useState } from 'react'
import { usePublicClient } from 'wagmi'
import type { Hash } from 'viem'

export function describeTxError(error: unknown) {
  if (error instanceof Error) {
    const msg = error.message
    if (/user rejected|denied|cancelled/i.test(msg)) return 'Transaction cancelled in wallet.'
    if (/insufficient funds/i.test(msg)) return 'Not enough Sepolia ETH for gas.'
    if (/Paused/i.test(msg)) return 'Contract is paused by the house.'
    if (/AlreadyEntered/i.test(msg)) return 'You already sealed a slip this round.'
    if (/NotOpen/i.test(msg)) return 'Round is closed — wait for the next one.'
    if (/RoundFull/i.test(msg)) return 'Round is full (32 players).'
    if (/NothingToClaim/i.test(msg)) return 'Nothing credited to this wallet yet.'
    if (/AlreadyRevealed/i.test(msg)) return 'That volume snapshot is already public.'
    if (/UnauthorizedSpender/i.test(msg)) return 'Authorize Randall on cUSDC first.'
    return msg.split('\n')[0] ?? msg
  }
  return 'Transaction failed.'
}

/** Runs one or more wallet txs, waiting for each receipt, with a busy key + error string. */
export function useTx() {
  const publicClient = usePublicClient()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = useCallback(
    async (key: string, steps: Array<() => Promise<Hash | void>>) => {
      if (!publicClient) throw new Error('Wallet not ready.')
      setBusy(key)
      setError(null)
      try {
        for (const step of steps) {
          const hash = await step()
          if (hash) {
            const receipt = await publicClient.waitForTransactionReceipt({ hash })
            if (receipt.status !== 'success') throw new Error('Transaction reverted.')
          }
        }
      } catch (err) {
        setError(describeTxError(err))
        throw err
      } finally {
        setBusy(null)
      }
    },
    [publicClient],
  )

  return { run, busy, error, clearError: () => setError(null) }
}
