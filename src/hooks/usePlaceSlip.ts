import { useCallback, useEffect } from 'react'
import { MAX_PICKS, MAX_PLAYERS_PER_ROUND } from '@/lib/config'
import { isChainConfigured } from '@/lib/chain'
import { formatUsdc } from '@/lib/utils'
import { tableSound } from '@/lib/audio'
import { useLottery } from '@/context/LotteryContext'
import { useEnterRound } from '@/hooks/useEnterRound'
import { useMySlip } from '@/hooks/useMySlip'
import { usePoolState } from '@/hooks/usePoolState'
import { useTableOpen } from '@/hooks/useTableOpen'
import { useWalletPortfolio } from '@/hooks/useWalletPortfolio'

/**
 * Shared "seal a slip" flow for the desktop stake bar and the mobile dock.
 * An underfunded slip doesn't revert on-chain (that would leak the balance) — it becomes a
 * void slip. So the UI insists on a decrypted cUSDC balance before sealing.
 */
export function usePlaceSlip(onNeedWallet: () => void, onNeedFaucet: () => void) {
  const { selected, multiplier, cost, clear, showToast } = useLottery()
  const wallet = useWalletPortfolio()
  const pool = usePoolState()
  const slip = useMySlip(pool.roundId)
  const tableOpen = useTableOpen()

  const { enterRound, entering, error } = useEnterRound(() => {
    clear()
    wallet.refetchAll()
    slip.refetch()
    showToast(`Slip sealed · ${formatUsdc(cost, 0)} cUSDC encrypted`)
  })

  useEffect(() => {
    if (error) showToast(error)
  }, [error, showToast])

  const full = pool.playerCount >= MAX_PLAYERS_PER_ROUND && !slip.entered
  const locked = !tableOpen || wallet.paused || full
  const balance = wallet.cusdc

  type Action = 'wallet' | 'reveal' | 'faucet' | 'enter' | null
  let label: string
  let action: Action = null
  if (entering) label = 'Sealing…'
  else if (!wallet.isConnected) [label, action] = ['Enter table', 'wallet']
  else if (wallet.paused) label = 'Paused'
  else if (full) label = 'Round full'
  else if (!tableOpen) label = 'Locked'
  else if (slip.entered) label = 'Slip sealed'
  else if (!wallet.revealed) [label, action] = [wallet.granting ? 'Sign permit…' : 'Decrypt balance', 'reveal']
  else if (balance == null) label = 'Decrypting…'
  else if (selected.length === 0) label = 'Select'
  else if (cost > balance) [label, action] = ['Get cUSDC', 'faucet']
  else [label, action] = ['Seal slip', 'enter']

  const place = useCallback(async () => {
    tableSound.unlock()
    if (action === 'wallet') {
      onNeedWallet()
      return
    }
    if (action === 'faucet') {
      onNeedFaucet()
      return
    }
    if (action === 'reveal') {
      await wallet.reveal().catch(() => showToast('Permit not signed.'))
      return
    }
    if (action !== 'enter') return
    if (!isChainConfigured()) {
      showToast('Pool not configured on this build.')
      return
    }
    if (selected.length === 0 || selected.length > MAX_PICKS) return
    try {
      tableSound.chip()
      await enterRound(selected, multiplier, !wallet.isOperator)
    } catch {
      /* surfaced via error toast */
    }
  }, [action, enterRound, multiplier, onNeedFaucet, onNeedWallet, selected, showToast, wallet])

  return {
    label,
    place,
    disabled: action == null || entering || wallet.granting,
    locked,
    entering,
    entered: slip.entered,
    balance,
    revealed: wallet.revealed,
    isConnected: wallet.isConnected,
    paused: wallet.paused,
    needsOperator: wallet.isConnected && !wallet.isOperator,
    wallet,
  }
}
