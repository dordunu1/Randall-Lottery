import { useEffect } from 'react'
import { MAX_PICKS, MULTIPLIERS, TICKET_PRICE } from '@/lib/config'
import { formatUsdc } from '@/lib/utils'
import { tableSound } from '@/lib/audio'
import { useLottery } from '@/context/LotteryContext'
import { useEnterRound } from '@/hooks/useEnterRound'
import { useWalletPortfolio } from '@/hooks/useWalletPortfolio'
import { useTableOpen, useTablePickable } from '@/hooks/useTableOpen'
import { isChainConfigured } from '@/lib/chain'
import { Button } from '@/components/ui/button'

function BuyBar({ onNeedWallet }: { onNeedWallet: () => void }) {
  const { selected, multiplier, setMultiplier, cost, clear, showToast } = useLottery()
  const { isConnected, walletUsdc, refetchAll, paused } = useWalletPortfolio()
  const placeLocked = !useTableOpen() || paused
  const pickLocked = !useTablePickable()
  const { enterRound, entering, canEnterOnChain, error: enterError } = useEnterRound(() => {
    clear()
    void refetchAll()
    showToast(`Entered round · ${formatUsdc(cost, 0)} USDC`)
  })
  const tickets = selected.length * multiplier
  const missing = !isConnected
  const tooPoor = isConnected && cost > walletUsdc && selected.length > 0
  const canPlace =
    isConnected &&
    selected.length > 0 &&
    selected.length <= MAX_PICKS &&
    cost <= walletUsdc &&
    !entering &&
    !paused

  useEffect(() => {
    if (enterError) showToast(enterError)
  }, [enterError, showToast])

  const place = async () => {
    tableSound.unlock()
    if (missing) {
      onNeedWallet()
      return
    }
    if (!canEnterOnChain || !isChainConfigured()) {
      showToast('Pool not configured on this build.')
      return
    }
    if (placeLocked) return
    if (selected.length === 0) return
    try {
      tableSound.chip()
      await enterRound(selected, multiplier)
    } catch {
      // enterRound sets error; toast handled below via hook if needed
    }
  }

  return (
    <div className="chip-tray stake-bar w-full rounded-[22px] p-4 sm:p-5">
      <p className="font-display text-[11px] tracking-[0.32em] text-gold uppercase">Stake</p>
      <p className="stake-copy mt-2 w-full text-xs leading-relaxed text-mute">
        {paused
          ? 'Emergency pause — contract frozen. No enter, draw, settle, or claim until house resumes.'
          : `${TICKET_PRICE} USDC per ticket · up to five numbers${
              selected.length === 0
                ? ' · pick a number or a preset'
                : ` · ${tickets} ticket${tickets === 1 ? '' : 's'}`
            }`}
      </p>
      <p className="stake-copy mt-2 w-full text-[10px] leading-relaxed text-mute/90">
        Multiplier stacks extra tickets on each seat. Same winning number splits the pot by ticket
        count — 5× on a seat earns five shares vs someone at 1×.
      </p>
      <div className="stake-mult mt-4 grid w-full grid-cols-4 gap-2">
        {MULTIPLIERS.map((m) => (
          <button
            key={m}
            type="button"
            disabled={pickLocked}
            onClick={() => setMultiplier(m)}
            className={`h-10 w-full rounded-full border text-sm font-medium transition-all ${
              multiplier === m
                ? 'border-gold bg-gold/15 text-gold'
                : 'border-line text-mute hover:text-ink'
            }`}
          >
            {m}×
          </button>
        ))}
      </div>
      <div className="stake-actions mt-4 flex w-full items-end justify-between gap-4">
        <div>
          <p className="text-[10px] tracking-[0.2em] text-mute uppercase">Total</p>
          <p className="font-reel text-4xl leading-none text-ink">
            {formatUsdc(cost, 0)}
            <span className="ml-1 font-sans text-xs text-mute">USDC</span>
          </p>
          {isConnected && (
            <p className="mt-1 text-[10px] text-mute">Wallet {formatUsdc(walletUsdc, 2)} USDC</p>
          )}
        </div>
        <Button
          variant="gold"
          className="h-12 min-w-[9.5rem] shrink-0 px-6"
          disabled={placeLocked || entering || (isConnected && selected.length === 0)}
          onClick={() => void place()}
        >
          {entering
            ? 'Confirm…'
            : paused
              ? 'Paused'
              : placeLocked
                ? 'Locked'
                : missing
                  ? 'Enter table'
                  : tooPoor
                  ? 'Need USDC'
                  : canPlace
                    ? 'Place chips'
                    : 'Select'}
        </Button>
      </div>
    </div>
  )
}

function MultiplierStrip() {
  const { multiplier, setMultiplier } = useLottery()
  const locked = !useTablePickable()
  return (
    <div className="grid grid-cols-4 gap-2">
      {MULTIPLIERS.map((m) => (
        <button
          key={m}
          type="button"
          disabled={locked}
          onClick={() => setMultiplier(m)}
          className={`h-10 w-full rounded-full border text-sm font-medium transition-all ${
            multiplier === m
              ? 'border-gold bg-gold/15 text-gold'
              : 'border-white/10 text-ink/80 hover:text-gold'
          }`}
        >
          {m}×
        </button>
      ))}
    </div>
  )
}

export { BuyBar, MultiplierStrip }
