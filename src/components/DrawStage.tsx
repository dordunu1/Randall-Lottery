import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Loader2, Lock, Sparkles } from 'lucide-react'
import { cn, pad2 } from '@/lib/utils'
import { useLottery } from '@/context/LotteryContext'
import { usePoolClock, usePoolState } from '@/hooks/usePoolState'
import { useMySlip } from '@/hooks/useMySlip'
import { useAccount } from 'wagmi'

type Stage = 'closing' | 'drawing' | 'scoring' | 'splitting' | 'crediting' | 'result'

const STEPS: { title: string; detail: (ctx: StepCtx) => string }[] = [
  { title: 'Round sealed', detail: (c) => `${c.players} encrypted slip${c.players === 1 ? '' : 's'} locked in — nobody can see them` },
  { title: 'Encrypted draw', detail: () => 'FHE.randEuint8 samples a uniform 1–30 ball that nobody can see yet' },
  { title: 'Public decryption', detail: () => 'Zama KMS signs the ball; the contract verifies the proof on-chain' },
  { title: 'Scoring slips', detail: (c) => `Each slip checked against the ball under FHE · ${c.scored}/${c.players}` },
  { title: 'Splitting the pot', detail: (c) => (c.h == null ? 'Only the winning-ticket count is published' : `${c.h} winning ticket${c.h === 1 ? '' : 's'} · 15% house · rest split per ticket`) },
  { title: 'Crediting winnings', detail: (c) => `Everyone gets an encrypted credit — losers get zero · ${c.credited}/${c.players}` },
]

type StepCtx = { players: number; scored: number; credited: number; h: number | null }

const ACTIVE_STEP: Record<Stage, number> = {
  closing: 1,
  drawing: 2,
  scoring: 3,
  splitting: 4,
  crediting: 5,
  result: 6,
}

function useStage() {
  const pool = usePoolState()
  const { phase, drawRound, round } = useLottery()
  const remaining = usePoolClock(pool.endsAtMs, pool.phase)
  const clockOver = pool.endsAtMs != null && remaining === 0 && pool.endsAtMs <= Date.now()

  if (!pool.live || pool.loading) return { stage: null, solo: false, empty: false }

  const drawing = phase === 'locking' || phase === 'drawing' || phase === 'revealed'
  if (drawing) {
    const nextRoundOpen =
      pool.status === 'open' && pool.roundId != null && pool.roundId > (drawRound ?? round)
    if (phase === 'revealed' && nextRoundOpen) return { stage: 'result' as Stage, solo: false, empty: false }
    if (pool.status === 'open') return { stage: nextRoundOpen ? ('result' as Stage) : ('closing' as Stage), solo: false, empty: false }
    if (pool.status === 'settled') return { stage: 'result' as Stage, solo: false, empty: false }
    return { stage: pool.status as Stage, solo: false, empty: false }
  }

  if (pool.status === 'open' && clockOver && pool.phase === 'open') {
    if (pool.playerCount === 0) return { stage: null, solo: false, empty: true }
    if (pool.playerCount === 1) return { stage: null, solo: true, empty: false }
  }
  return { stage: null, solo: false, empty: false }
}

function RollingBall({ settled, number }: { settled: boolean; number: number | null }) {
  const [n, setN] = useState(1)
  useEffect(() => {
    if (settled) return
    const id = window.setInterval(() => setN(1 + Math.floor(Math.random() * 30)), 70)
    return () => window.clearInterval(id)
  }, [settled])

  return (
    <div
      className={cn(
        'mx-auto grid size-28 place-items-center rounded-full border-2 sm:size-32',
        settled
          ? 'border-gold bg-gradient-to-b from-[#f4dc9a] to-[#c4922c] text-void shadow-[0_0_48px_rgba(224,179,90,0.55)]'
          : 'border-brass/40 bg-[#120e0a] text-gold/70',
      )}
    >
      <span className={cn('font-reel leading-none', settled ? 'text-6xl sm:text-7xl' : 'text-5xl blur-[1.5px] sm:text-6xl')}>
        {settled && number != null ? number : pad2(n)}
      </span>
    </div>
  )
}

function YourResult({ round, stage }: { round: number | null; stage: Stage }) {
  const { isConnected } = useAccount()
  const slip = useMySlip(round)
  const scored = stage === 'splitting' || stage === 'crediting' || stage === 'result'

  if (!isConnected) {
    return <p className="text-xs text-mute">Winners stay encrypted — only they can decrypt their win.</p>
  }
  if (!slip.entered) {
    return <p className="text-xs text-mute">You didn't play this round. Winners stay encrypted — only they know.</p>
  }
  if (!scored) {
    return <p className="text-xs text-mute">Your slip is being scored under encryption…</p>
  }
  if (!slip.revealed || slip.hits == null) {
    return (
      <button
        type="button"
        onClick={() => void slip.reveal()}
        disabled={slip.granting}
        className="w-full rounded-full border border-gold/50 bg-gold/15 px-4 py-2.5 text-sm text-gold hover:bg-gold/25 disabled:opacity-60"
      >
        {slip.granting ? 'Sign the decrypt permit…' : slip.revealed ? 'Decrypting your result…' : 'Decrypt my result'}
      </button>
    )
  }
  if (slip.void) {
    return <p className="text-sm text-ruby">Your slip was void (balance too low) — no stake moved, no win.</p>
  }
  return slip.hits > 0 ? (
    <p className="inline-flex items-center gap-2 text-sm text-gold">
      <Sparkles className="size-4" />
      You hit {slip.hits} ticket{slip.hits === 1 ? '' : 's'} — {stage === 'result' ? 'claim from your wallet' : 'crediting now'}
    </p>
  ) : (
    <p className="text-sm text-ink/80">No hit this time — your credit is an encrypted zero.</p>
  )
}

function DrawStage() {
  const pool = usePoolState()
  const { winningNumber, phase, drawRound, round, history } = useLottery()
  const { stage, solo, empty } = useStage()
  const [minimizedRound, setMinimizedRound] = useState<number | null>(null)

  const activeRound = drawRound ?? round
  const minimized = minimizedRound === activeRound
  const settledBall = phase === 'revealed' && winningNumber != null
  const latest = history.find((h) => h.round === activeRound)
  const sameRound = pool.roundId === activeRound
  const h = latest?.settled ? latest.winnerTickets : sameRound && (pool.status === 'splitting' || pool.status === 'crediting') ? pool.winningTickets : null
  const players = sameRound ? pool.playerCount : (pool.recentBalls.find((b) => b.round === activeRound)?.players ?? pool.playerCount)
  const ctx: StepCtx = {
    players,
    scored: pool.status === 'scoring' && sameRound ? pool.cursor : players,
    credited: pool.status === 'crediting' && sameRound ? pool.cursor : stage === 'result' ? players : 0,
    h,
  }

  if (!stage) {
    return (
      <AnimatePresence>
        {(solo || empty) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none fixed inset-x-0 top-[4.75rem] z-20 mx-auto max-w-lg px-4"
          >
            <div className="rounded-full border border-brass/35 bg-[#120e0a]/90 px-5 py-2.5 text-center text-xs text-ink/85 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-md">
              {solo
                ? 'Time — only one player, so no draw. Their encrypted stake is refunded and a new round opens.'
                : 'Time — no slips this round. A new round is opening.'}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    )
  }

  const active = ACTIVE_STEP[stage]
  const title =
    stage === 'result'
      ? h === 0
        ? `Ball ${winningNumber} · rollover`
        : `Ball ${winningNumber}`
      : settledBall
        ? `Ball ${winningNumber} drawn`
        : 'Drawing the encrypted ball'

  return (
    <>
      <AnimatePresence>
        {minimized && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            onClick={() => setMinimizedRound(null)}
            className="fixed inset-x-0 top-[4.75rem] z-30 mx-auto flex w-fit items-center gap-2 rounded-full border border-gold/40 bg-[#120e0a]/95 px-5 py-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-md"
          >
            {stage !== 'result' && <Loader2 className="size-3.5 animate-spin text-gold" />}
            <span className="font-display text-xs tracking-[0.22em] text-gold uppercase">
              Round {activeRound} · {stage === 'result' ? title : STEPS[Math.min(active, 5)]!.title}
            </span>
            <span className="text-[10px] text-mute">Show</span>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!minimized && (
          <motion.div
            className="fixed inset-0 z-40 grid place-items-center bg-black/55 px-4 backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMinimizedRound(activeRound)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Live draw"
              className="plaque w-full max-w-md rounded-[26px] px-5 py-5 sm:px-6"
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display text-[11px] tracking-[0.32em] text-brass uppercase">
                    Round {activeRound} · live draw
                  </p>
                  <p className="mt-1 font-display text-lg tracking-[0.12em] text-gold uppercase">{title}</p>
                </div>
                <button
                  type="button"
                  aria-label="Minimize"
                  onClick={() => setMinimizedRound(activeRound)}
                  className="grid size-9 shrink-0 place-items-center rounded-full border border-brass/30 text-mute hover:text-gold"
                >
                  <ChevronDown className="size-4" />
                </button>
              </div>

              <div className="mt-5">
                <RollingBall settled={settledBall} number={winningNumber} />
              </div>

              <ol className="mt-5 space-y-2.5">
                {STEPS.map((step, i) => {
                  const done = i < active
                  const now = i === active
                  return (
                    <li key={step.title} className="flex gap-3">
                      <span
                        className={cn(
                          'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border',
                          done && 'border-gold bg-gold text-void',
                          now && 'border-gold text-gold',
                          !done && !now && 'border-brass/30 text-mute/50',
                        )}
                      >
                        {done ? <Check className="size-3" strokeWidth={3} /> : now ? <Loader2 className="size-3 animate-spin" /> : null}
                      </span>
                      <div className="min-w-0">
                        <p className={cn('text-sm', done || now ? 'text-ink' : 'text-mute/60')}>{step.title}</p>
                        {(done || now) && <p className="text-[11px] leading-snug text-mute">{step.detail(ctx)}</p>}
                      </div>
                    </li>
                  )
                })}
              </ol>

              <div className="mt-5 rounded-2xl border border-brass/25 bg-black/30 px-4 py-3">
                <p className="mb-2 inline-flex items-center gap-1.5 font-display text-[10px] tracking-[0.26em] text-brass uppercase">
                  <Lock className="size-3" /> Your result
                </p>
                <YourResult round={activeRound} stage={stage} />
              </div>

              <p className="mt-4 text-center text-[10px] text-mute">
                {stage === 'result'
                  ? 'Next round is open — tap outside to return to the table.'
                  : 'Each step is a Sepolia transaction. You can minimise this; the keeper keeps going.'}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

export { DrawStage }
