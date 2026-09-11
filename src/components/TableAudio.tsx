import { useEffect, useRef } from 'react'
import { useLottery } from '@/context/LotteryContext'
import { tableSound } from '@/lib/audio'

export function TableAudio() {
  const { phase, round, lastPayout } = useLottery()
  const lockRound = useRef<number | null>(null)
  const revealRound = useRef<number | null>(null)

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
    if (revealRound.current === round) return
    revealRound.current = round
    tableSound.land()
    if (lastPayout > 0) tableSound.win()
  }, [phase, round, lastPayout])

  return null
}
