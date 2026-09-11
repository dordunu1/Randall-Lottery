import { formatUsdc } from '@/lib/utils'
import { useAccount } from 'wagmi'
import { useLottery } from '@/context/LotteryContext'
import { usePoolState } from '@/hooks/usePoolState'
import { useSoloExit } from '@/hooks/useSoloExit'
import { Button } from '@/components/ui/button'

function SoloRoundNotice() {
  const pool = usePoolState()
  const { address, isConnected } = useAccount()
  const { showToast } = useLottery()
  const { soloExit, exiting, error, roundDeposit, hasRoundDeposit } = useSoloExit(() => {
    showToast(`Refunded ${formatUsdc(roundDeposit, 2)} USDC — new round opening`)
  })

  if (!pool.live || pool.phase !== 'open') return null

  if (pool.playerCount === 0) {
    return (
      <div className="mx-auto mt-4 max-w-lg rounded-[18px] border border-brass/25 bg-panel/80 px-4 py-3 text-center">
        <p className="text-sm text-ink/90">Waiting for players — need at least two wallets to run a draw.</p>
      </div>
    )
  }

  if (pool.playerCount !== 1) return null

  const isSoloPlayer =
    isConnected &&
    address &&
    pool.soloPlayer &&
    address.toLowerCase() === pool.soloPlayer.toLowerCase()

  return (
    <div className="mx-auto mt-4 max-w-lg rounded-[18px] border border-gold/30 bg-gold/10 px-4 py-3 text-center">
      <p className="font-display text-[11px] tracking-[0.28em] text-gold uppercase">Solo round</p>
      <p className="mt-2 text-sm text-ink/90">
        Only one player entered. No draw will run — exit anytime for a full USDC refund, or wait for
        another player to join.
      </p>
      {isSoloPlayer && hasRoundDeposit && (
        <Button
          variant="outline"
          className="mt-3 border-gold/40 text-gold hover:bg-gold/15"
          disabled={exiting}
          onClick={() => void soloExit().catch(() => undefined)}
        >
          {exiting ? 'Refunding…' : `Exit round · refund ${formatUsdc(roundDeposit, 2)} USDC`}
        </Button>
      )}
      {error && <p className="mt-2 text-xs text-ruby">{error}</p>}
    </div>
  )
}

export { SoloRoundNotice }
