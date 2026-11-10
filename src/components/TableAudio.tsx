import { useEffect, useRef } from 'react'
import { useLottery } from '@/context/LotteryContext'
import { usePersonalOutcome } from '@/hooks/usePersonalOutcome'
import { tableSound } from '@/lib/audio'

export function TableAudio() {
  const { phase, round, drawRound } = useLottery()
  const { kind } = usePersonalOutcome()
  const lockRound = useRef<number | null>(null)
  const landRound = useRef<number | null>(null)
  const outcomeRound = useRef<number | null>(null)

  useEffect(() => {
    const unlock = () => tableSound.unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    window.addEventListener('touchstart', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      window.removeEventListener('touchstart', unlock)
    }
  }, [])

  useEffect(() => {
    tableSound.setDrawing(phase === 'drawing')
  }, [phase])

  useEffect(() => {
    if (phase !== 'locking') return
    if (lockRound.current === round) return
    lockRound.current = round
    tableSound.lock()
  }, [phase, round])

  useEffect(() => {
    if (phase !== 'revealed') return
    const id = drawRound ?? round
    if (landRound.current === id) return
    landRound.current = id
    tableSound.land()
  }, [phase, round, drawRound])

  useEffect(() => {
    if (phase !== 'revealed') return
    if (kind !== 'hit' && kind !== 'miss') return
    const id = drawRound ?? round
    if (outcomeRound.current === id) return
    outcomeRound.current = id
    if (kind === 'hit') tableSound.win()
    else tableSound.miss()
  }, [phase, kind, round, drawRound])

  return null
}
