import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

function Badge({
  className,
  tone = 'mute',
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  tone?: 'mute' | 'blue' | 'ice' | 'gold' | 'live' | 'danger'
}) {
  const tones = {
    mute: 'border-line text-mute bg-white/3',
    blue: 'border-brass/35 text-gold bg-gold/10',
    ice: 'border-gold/30 text-ice bg-gold/10',
    gold: 'border-gold/40 text-gold bg-gold/10',
    live: 'border-ruby/40 text-[#f0b4b4] bg-ruby/15',
    danger: 'border-ruby/40 text-[#f0b4b4] bg-ruby/15',
  }
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide uppercase',
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}

export { Badge }
