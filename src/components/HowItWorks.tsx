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

const STEPS = [
  {
    k: '01',
    t: 'Pick up to five numbers',
    d: 'Each seat is 1 USDC. Multiplier (1×–5×) buys extra tickets on the same seats — not a flat fee bump. If number 12 hits, the prize splits across every ticket on 12. You at 5× and someone at 1× on 12 share 5:1.',
  },
  {
    k: '02',
    t: 'Clock runs the room',
    d: 'Rounds run about five minutes by default (house can change the on-chain duration). When the timer hits zero, deposits lock. The pot is whatever was bought plus any rollover from an empty hit.',
  },
  {
    k: '03',
    t: 'Encrypted draw, public number',
    d: 'Zama FHE draws a uniform encrypted number 1–30 on-chain. The contract marks that handle publicly decryptable. The keeper (or any client) runs public decrypt and submits the KMS proof so the wheel can land in the UI.',
  },
  {
    k: '04',
    t: 'House 15%, winners claim',
    d: 'If someone sat on the number, Randall takes 15% and the rest is split evenly across winning tickets (one share per ticket, including multiplier stacks). Winnings sit in the contract until you claim. Empty hit → full pot rolls over, no house cut.',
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>How Randall works</DialogTitle>
          <DialogDescription>
            A timed number raffle. Confidential randomness from Zama. Plain USDC in the pot.
            Public spectacle when the number hits.
          </DialogDescription>
        </DialogHeader>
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
      </DialogContent>
    </Dialog>
  )
}

export { HowItWorks }
