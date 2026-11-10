import { MULTIPLIERS, TICKET_PRICE } from '@/lib/config'
import { formatUsdc } from '@/lib/utils'
import { useLottery } from '@/context/LotteryContext'
import { usePlaceSlip } from '@/hooks/usePlaceSlip'
import { useTablePickable } from '@/hooks/useTableOpen'
import { Button } from '@/components/ui/button'

function BuyBar({
  onNeedWallet,
  onNeedFaucet,
}: {
  onNeedWallet: () => void
  onNeedFaucet: () => void
}) {
  const { selected, multiplier, setMultiplier, cost } = useLottery()
  const slip = usePlaceSlip(onNeedWallet, onNeedFaucet)
  const pickLocked = !useTablePickable() || slip.entered
  const tickets = selected.length * multiplier

  return (
    <div className="chip-tray stake-bar w-full rounded-[22px] p-4 sm:p-5">
      <p className="font-display text-[11px] tracking-[0.32em] text-gold uppercase">Stake</p>
      <p className="stake-copy mt-2 w-full text-xs leading-relaxed text-mute">
        {slip.paused
          ? 'Emergency pause — contract frozen. No enter, draw, settle, or claim until house resumes.'
          : slip.entered
            ? 'Your slip is sealed for this round. Tiles, multiplier and stake are encrypted on-chain.'
            : `${TICKET_PRICE} cUSDC per ticket · up to five numbers${
                selected.length === 0
                  ? ' · pick a number or a preset'
                  : ` · ${tickets} ticket${tickets === 1 ? '' : 's'}`
              }`}
      </p>
      <p className="stake-copy mt-2 w-full text-[10px] leading-relaxed text-mute/90">
        Picks and multiplier are FHE-encrypted in your browser. A round needs two players — a solo
        slip is refunded, no draw. Same winning number splits the pot by ticket count — 5× earns five
        shares vs 1×. Nobody sees who won but the winner.
        {slip.needsOperator && ' First slip also authorizes Randall as your cUSDC operator.'}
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
            <span className="ml-1 font-sans text-xs text-mute">cUSDC</span>
          </p>
          {slip.isConnected && (
            <p className="mt-1 text-[10px] text-mute">
              Wallet {slip.balance == null ? '•••• (sealed)' : `${formatUsdc(slip.balance, 2)} cUSDC`}
            </p>
          )}
        </div>
        <Button
          variant="gold"
          className="h-12 min-w-[9.5rem] shrink-0 px-6"
          disabled={slip.disabled}
          onClick={() => void slip.place()}
        >
          {slip.label}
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
