import { Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { DISCLAIMER } from '@/lib/config'

const STEPS = [
  {
    k: '01',
    t: 'Seal a slip',
    d: 'Pick up to five numbers at 1 cUSDC per ticket, and a 1×–5× multiplier. Your tiles and multiplier are FHE-encrypted in the browser; the contract computes the cost under encryption and pulls it as confidential cUSDC (ERC-7984). Nobody — not the house, not other players — can see what you picked or staked.',
  },
  {
    k: '02',
    t: 'Clock runs the room',
    d: 'Rounds run about five minutes (house-configurable). A draw needs two players; a solo slip is refunded (or you can exit early). Who entered is public; what they entered is not. The pot is an encrypted sum, plus any encrypted rollover.',
  },
  {
    k: '03',
    t: 'Encrypted draw, public number',
    d: 'Zama FHE samples a uniform encrypted number 1–30 on-chain and marks it publicly decryptable. The keeper submits the KMS-signed decryption so the wheel lands. Slips are then scored under FHE — hits are computed without decrypting anyone’s picks.',
  },
  {
    k: '04',
    t: 'Sealed winners',
    d: 'Only the total count of winning tickets is published (FHE division needs a public divisor). House takes 15%; the rest splits per winning ticket. Every player gets an encrypted credit — zero for losers — so nobody can tell who won. Decrypt your own with one signature, then claim.',
  },
  {
    k: '05',
    t: 'What leaks, honestly',
    d: 'Public: entrant wallets, player count, the winning number, and the winning-ticket count. A winner can infer the pot from their prize. In a 2-player round, a non-zero count says one of the two won, not which. Total volume stays encrypted until the house chooses to reveal a snapshot.',
  },
]

function HowItWorks({
  open,
  onOpenChange,
  showTrigger = true,
  triggerClassName,
}: {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  showTrigger?: boolean
  triggerClassName?: string
} = {}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {showTrigger && (
        <DialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label="How it works"
            className={triggerClassName}
          >
            <Info />
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[min(86vh,42rem)] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>How Randall works</DialogTitle>
          <DialogDescription>
            A sealed number game on Sepolia. Encrypted picks, stakes, pot and winners via Zama FHE.
            Public spectacle when the number hits.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4 rounded-2xl border border-gold/25 bg-gold/10 px-4 py-3">
          <p className="font-display text-[11px] tracking-[0.24em] text-gold uppercase">First round</p>
          <ol className="mt-2 space-y-1.5 text-sm text-ink/90">
            <li>1. Connect a wallet on Ethereum Sepolia.</li>
            <li>2. Get cUSDC — three wallet confirms: mint, approve, wrap.</li>
            <li>3. Decrypt your balance (one permit).</li>
            <li>4. Pick numbers and Seal slip.</li>
          </ol>
          <p className="mt-2 text-xs leading-relaxed text-mute">
            A round needs two players. A solo slip is refunded and there is no draw — don&apos;t wait
            out the five-minute clock alone.
          </p>
        </div>
        <ol className="mt-4 space-y-4">
          {STEPS.map((step) => (
            <li key={step.k} className="flex gap-3">
              <span className="font-display text-sm text-gold">{step.k}</span>
              <div>
                <p className="text-sm font-medium text-ink">{step.t}</p>
                <p className="mt-1 text-sm leading-relaxed text-mute">{step.d}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-5 border-t border-brass/20 pt-3 font-mono text-[11px] text-mute">{DISCLAIMER}</p>
      </DialogContent>
    </Dialog>
  )
}

export { HowItWorks }
