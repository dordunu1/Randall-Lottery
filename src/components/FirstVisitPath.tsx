import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { useAccount } from 'wagmi'
import { cn } from '@/lib/utils'
import { useMySlip } from '@/hooks/useMySlip'
import { usePoolState } from '@/hooks/usePoolState'
import { useWalletPortfolio } from '@/hooks/useWalletPortfolio'

const DISMISS_KEY = 'randall.firstPath'

const STEPS = [
  { t: 'Connect on Sepolia', d: 'MetaMask, Rabby, or WalletConnect — Ethereum Sepolia only.' },
  { t: 'Get cUSDC', d: 'Three wallet confirms: mint, approve, wrap.' },
  { t: 'Decrypt balance', d: 'One permit so the table can refuse an underfunded slip.' },
  { t: 'Seal slip', d: 'Pick up to five numbers and a multiplier, then seal.' },
] as const

function FirstVisitPath() {
  const [hidden, setHidden] = useState(() => {
    try {
      return window.localStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      return false
    }
  })
  const { isConnected } = useAccount()
  const wallet = useWalletPortfolio()
  const pool = usePoolState()
  const slip = useMySlip(pool.roundId)

  if (hidden) return null

  const funded = wallet.revealed && wallet.cusdc != null && wallet.cusdc > 0
  const done = [isConnected, funded, wallet.revealed, slip.entered]

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      /* storage blocked */
    }
    setHidden(true)
  }

  return (
    <div className="mx-auto mt-4 max-w-lg rounded-[18px] border border-brass/30 bg-panel/85 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-[11px] tracking-[0.28em] text-gold uppercase">First round</p>
          <p className="mt-1 text-xs leading-relaxed text-ink/85">
            A round needs two players. A solo slip is refunded — don&apos;t wait out the five-minute
            clock for a draw that will not run.
          </p>
        </div>
        <button
          type="button"
          aria-label="Dismiss first-round path"
          onClick={dismiss}
          className="grid size-8 shrink-0 place-items-center rounded-full text-mute hover:text-gold"
        >
          <X className="size-4" />
        </button>
      </div>
      <ol className="mt-3 space-y-2">
        {STEPS.map((step, i) => (
          <li key={step.t} className="flex gap-2.5">
            <span
              className={cn(
                'mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border',
                done[i] ? 'border-gold bg-gold text-void' : 'border-brass/40 text-mute',
              )}
            >
              {done[i] ? <Check className="size-2.5" strokeWidth={3} /> : <span className="text-[9px]">{i + 1}</span>}
            </span>
            <div className="min-w-0">
              <p className={cn('text-xs font-medium', done[i] ? 'text-gold' : 'text-ink')}>{step.t}</p>
              <p className="text-[11px] leading-snug text-mute">{step.d}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

export { FirstVisitPath }
