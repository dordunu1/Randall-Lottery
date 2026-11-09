import { useEffect, useState } from 'react'
import { Lock } from 'lucide-react'
import { formatUsdc } from '@/lib/utils'

const GLYPHS = '0123456789abcdef'

function scramble(length: number) {
  return Array.from({ length }, () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)]).join('')
}

/** Ciphertext that keeps shuffling while the Zama relayer decrypts it. */
function Decrypting({ length = 6, className = '' }: { length?: number; className?: string }) {
  const [text, setText] = useState(() => scramble(length))

  useEffect(() => {
    const id = setInterval(() => setText(scramble(length)), 70)
    return () => clearInterval(id)
  }, [length])

  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-gold/85 ${className}`} aria-label="Decrypting">
      <span className="live-dot size-1.5 rounded-full bg-gold" />
      0x{text}
    </span>
  )
}

/** A cUSDC amount: lock while sealed, shuffling cipher while decrypting, the number once clear. */
function SealedValue({
  value,
  loading,
  suffix = 'cUSDC',
  decimals = 2,
}: {
  value: number | null
  loading?: boolean
  suffix?: string
  decimals?: number
}) {
  if (value != null) {
    return (
      <span>
        {formatUsdc(value, decimals)} {suffix && <span className="text-mute">{suffix}</span>}
      </span>
    )
  }
  if (loading) return <Decrypting />
  return (
    <span className="inline-flex items-center gap-1 text-mute">
      <Lock className="size-3" /> ••••
    </span>
  )
}

export { Decrypting, SealedValue }
