import { useCallback } from 'react'
import { useAccount, useWriteContract } from 'wagmi'
import { parseUnits } from 'viem'
import { CUSDC_ADDRESS, USDC_MOCK_ADDRESS, cusdcAbi, usdcMockAbi } from '@/lib/chain'
import { USDC_DECIMALS } from '@/lib/config'
import { useTx } from '@/hooks/useTx'

/** Sepolia faucet: mint mock USDC, then wrap it 1:1 into confidential cUSDC (ERC-7984). */
export function useGetCusdc(onDone?: () => void) {
  const { address } = useAccount()
  const { writeContractAsync } = useWriteContract()
  const tx = useTx()

  const run = useCallback(
    async (opts: { mint: number; wrap: number }) => {
      if (!address) throw new Error('Connect a wallet first.')
      const mintUnits = parseUnits(String(opts.mint), USDC_DECIMALS)
      const wrapUnits = parseUnits(String(opts.wrap), USDC_DECIMALS)
      const steps = []
      if (mintUnits > 0n) {
        steps.push(() =>
          writeContractAsync({
            address: USDC_MOCK_ADDRESS,
            abi: usdcMockAbi,
            functionName: 'mint',
            args: [address, mintUnits],
          }),
        )
      }
      if (wrapUnits > 0n) {
        steps.push(
          () =>
            writeContractAsync({
              address: USDC_MOCK_ADDRESS,
              abi: usdcMockAbi,
              functionName: 'approve',
              args: [CUSDC_ADDRESS, wrapUnits],
            }),
          () =>
            writeContractAsync({
              address: CUSDC_ADDRESS,
              abi: cusdcAbi,
              functionName: 'wrap',
              args: [address, wrapUnits],
            }),
        )
      }
      await tx.run('cusdc', steps)
      onDone?.()
    },
    [address, onDone, tx, writeContractAsync],
  )

  return { run, working: tx.busy === 'cusdc', error: tx.error }
}
