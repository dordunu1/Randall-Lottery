import { useEffect, useRef } from 'react'
import { Confetti } from '@/components/Confetti'
import { useLottery } from '@/context/LotteryContext'
import { usePersonalOutcome } from '@/hooks/usePersonalOutcome'

/** Confetti and copy for the connected wallet's decrypted result — never the public ball. */
function PersonalReveal() {
  const { kind } = usePersonalOutcome()
  const { showToast, drawRound, round } = useLottery()
  const seen = useRef(new Set<string>())

  useEffect(() => {
    const key = `${drawRound ?? round}:${kind}`
    if (seen.current.has(key)) return
    if (kind === 'waiting-decrypt') {
      seen.current.add(key)
      showToast('Decrypt to see if you hit')
    } else if (kind === 'miss') {
      seen.current.add(key)
      showToast('Encrypted zero — nobody else can tell')
    }
  }, [kind, drawRound, round, showToast])

  return <Confetti active={kind === 'hit'} />
}

export { PersonalReveal }
