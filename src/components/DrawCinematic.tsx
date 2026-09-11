import { AnimatePresence, motion } from 'motion/react'
import { formatUsdc } from '@/lib/utils'
import { useLottery } from '@/context/LotteryContext'

function DrawCinematic() {
  const { phase, winningNumber, ciphertext, lastPayout, pot, history } = useLottery()
  const show = phase === 'locking' || phase === 'drawing' || phase === 'revealed'
  const latest = history[0]
  const youWon = phase === 'revealed' && lastPayout > 0

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="pointer-events-none fixed inset-x-0 top-[4.75rem] z-20 mx-auto max-w-lg px-4"
        >
          <div className="rounded-full border border-brass/35 bg-[#120e0a]/90 px-5 py-2.5 text-center shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-md">
            {phase === 'locking' && (
              <p className="font-display text-xs tracking-[0.28em] text-gold uppercase">
                Table sealed · drawing entropy
              </p>
            )}
            {phase === 'drawing' && (
              <div>
                <p className="font-display text-xs tracking-[0.28em] text-gold uppercase">
                  The wheel is live
                </p>
                {ciphertext && (
                  <p className="mt-0.5 truncate font-mono text-[10px] text-mute">{ciphertext}</p>
                )}
              </div>
            )}
            {phase === 'revealed' && winningNumber != null && (
              <div>
                <p className="font-display text-sm tracking-[0.2em] text-gold uppercase">
                  {youWon ? `Claim ${formatUsdc(lastPayout)} USDC` : `Ball ${winningNumber}`}
                </p>
                <p className="mt-0.5 text-[11px] text-mute">
                  {latest?.rollover
                    ? `${formatUsdc(pot, 0)} USDC rolls forward`
                    : `${latest?.winnerTickets ?? 0} winning chip${(latest?.winnerTickets ?? 0) === 1 ? '' : 's'}`}
                </p>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export { DrawCinematic }
