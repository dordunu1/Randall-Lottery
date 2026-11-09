import { useEffect, useRef } from 'react'
import { DRAW_SPIN_MS } from '@/lib/config'
import { cn } from '@/lib/utils'
import { useLottery } from '@/context/LotteryContext'

const CELL = 108
const STAGE = 396
const COPIES = 12
const STRIP = Array.from({ length: COPIES * 30 }, (_, i) => (i % 30) + 1)
const CENTER = STAGE / 2
/** Tiles per second while waiting on the encrypted ball (matches the landing spin's opening pace). */
const ROLL_SPEED = 15

const CABINET = `${import.meta.env.BASE_URL}assets/cabinet_panel.webp`

/** Strip index whose tile shows `number` (1–30), nearest at/after `fromIndex`. */
function indexForNumber(fromIndex: number, number: number, loops = 7) {
  const want = number - 1 // tile 0 → 1, tile 7 → 8, …
  const current = ((Math.round(fromIndex) % 30) + 30) % 30
  const delta = (want - current + 30) % 30
  return Math.round(fromIndex) + 30 * loops + delta
}

function NumberReel() {
  const { phase, winningNumber, drawNonce } = useLottery()
  const stripRef = useRef<HTMLDivElement>(null)
  const visualRef = useRef(30)
  const modeRef = useRef<'idle' | 'roll' | 'spin' | 'hold'>('idle')
  const spinFrom = useRef(0)
  const spinTo = useRef(0)
  const spinStarted = useRef(0)
  const rafRef = useRef(0)
  const rollSpeed = useRef(0)
  const hit = phase === 'revealed' && winningNumber != null

  useEffect(() => {
    const paint = () => {
      const el = stripRef.current
      if (!el) return
      const y = -(visualRef.current * CELL) + CENTER - CELL / 2
      el.style.transform = `translate3d(0, ${y}px, 0)`
    }

    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(24, now - last)
      last = now
      if (modeRef.current === 'idle') {
        visualRef.current += (dt / 1000) * 0.38
        if (visualRef.current > 90) {
          visualRef.current = 30 + (visualRef.current % 30)
        }
      } else if (modeRef.current === 'roll') {
        // Open-ended roll while the encrypted ball is drawn + decrypted; the strip repeats every
        // 30 tiles, so wrapping by 60 is invisible.
        rollSpeed.current = Math.min(ROLL_SPEED, rollSpeed.current + (dt / 1000) * ROLL_SPEED * 1.4)
        visualRef.current += (dt / 1000) * rollSpeed.current
        if (visualRef.current > 150) visualRef.current -= 60
      } else if (modeRef.current === 'spin') {
        const t = Math.min(1, (now - spinStarted.current) / (DRAW_SPIN_MS - 80))
        const eased =
          t < 0.62
            ? t * 0.72
            : 0.72 + (1 - Math.pow(1 - (t - 0.62) / 0.38, 4)) * 0.28
        visualRef.current = spinFrom.current + (spinTo.current - spinFrom.current) * eased
        if (t >= 1) {
          visualRef.current = spinTo.current
          modeRef.current = 'hold'
        }
      }
      paint()
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [])

  useEffect(() => {
    if (phase === 'open' || phase === 'waiting') {
      modeRef.current = 'idle'
      return
    }
    if (phase === 'locking') {
      if (modeRef.current !== 'roll') rollSpeed.current = 0.4
      modeRef.current = 'roll'
      return
    }
    if (phase === 'drawing' && winningNumber != null) {
      const from = visualRef.current
      // Already rolling at speed → fewer loops so the hand-off into the ease-out stays seamless.
      const target = indexForNumber(from, winningNumber, modeRef.current === 'roll' ? 4 : 7)
      spinFrom.current = from
      spinTo.current = target
      spinStarted.current = performance.now()
      modeRef.current = 'spin'
      return
    }
    if (phase === 'revealed' && winningNumber != null) {
      // Hard-snap so the payline always matches the API winner (no float drift).
      visualRef.current = indexForNumber(visualRef.current, winningNumber, 0)
      modeRef.current = 'hold'
    }
  }, [phase, winningNumber, drawNonce])

  return (
    <div className="relative mx-auto w-full max-w-[540px] sm:max-w-[620px] lg:max-w-none">
      <div
        className="cabinet slot-chassis relative overflow-hidden rounded-[28px] px-3 pt-5 pb-6 sm:rounded-[36px] sm:px-6 sm:pt-6 sm:pb-8"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(18,12,8,0.28), rgba(8,6,4,0.7)), url(${CABINET})`,
        }}
      >
        <div className="slot-rivets" aria-hidden />
        <div className="mb-4 flex items-center justify-center gap-1.5 sm:gap-2">
          {Array.from({ length: 13 }, (_, i) => (
            <span
              key={i}
              className={cn('bulb size-2 rounded-full bg-gold sm:size-2.5', hit && 'bulb-win')}
              style={{ animationDelay: `${i * 0.1}s` }}
            />
          ))}
        </div>
        <p className="mb-3 text-center font-display text-[11px] tracking-[0.5em] text-gold uppercase">
          {(phase === 'open' || phase === 'waiting') && 'The wheel'}
          {phase === 'locking' && 'Drawing · encrypted'}
          {phase === 'drawing' && 'Landing'}
          {phase === 'revealed' && winningNumber != null && `Number ${winningNumber}`}
        </p>

        <div className="slot-well relative mx-auto max-w-[420px] sm:max-w-[480px] lg:max-w-[520px]">
          <div className="slot-side slot-side-left" aria-hidden />
          <div className="slot-side slot-side-right" aria-hidden />
          <div
            className={cn('reel-stage relative overflow-hidden', hit && 'reel-stage-win')}
            style={{ contain: 'strict', height: STAGE }}
          >
            <div className="slot-glass" aria-hidden />
            <div className="pointer-events-none absolute inset-y-10 left-2 z-20 w-[4px] rounded-full bg-gradient-to-b from-transparent via-[#d7b56a] to-transparent shadow-[0_0_10px_rgba(224,179,90,0.55)] sm:left-3" />
            <div className="pointer-events-none absolute inset-y-10 right-2 z-20 w-[4px] rounded-full bg-gradient-to-b from-transparent via-[#d7b56a] to-transparent shadow-[0_0_10px_rgba(224,179,90,0.55)] sm:right-3" />
            <div className="reel-mask relative h-full">
              <div
                ref={stripRef}
                className="will-change-transform"
                style={{ transform: 'translate3d(0,0,0)' }}
              >
                {STRIP.map((n, i) => {
                  const isHit = hit && n === winningNumber
                  return (
                    <div
                      key={i}
                      className={cn('reel-tile', isHit && 'reel-tile-win')}
                      style={{ height: CELL }}
                    >
                      <span className="reel-tile-num">{n}</span>
                    </div>
                  )
                })}
              </div>
            </div>
            <div className={cn('payline', hit && 'payline-win')} aria-hidden>
              <span className="payline-pointer payline-pointer-left" />
              <span className="payline-window" />
              <span className="payline-pointer payline-pointer-right" />
            </div>
            {hit && (
              <div className="winner-flag">
                <span>Winner</span>
                <strong>{winningNumber}</strong>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export { NumberReel }
