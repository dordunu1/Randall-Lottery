import { cn } from '@/lib/utils'
import { useLottery } from '@/context/LotteryContext'
import { useTablePickable } from '@/hooks/useTableOpen'

const PRESETS = [
  { key: 'lucky1', label: 'Lucky 1' },
  { key: 'lucky3', label: 'Lucky 3' },
  { key: 'lucky5', label: 'Lucky 5' },
  { key: 'hot', label: 'Hot 5' },
  { key: 'cold', label: 'Cold 5' },
]

function PresetBar() {
  const { applyPreset, selected } = useLottery()
  const locked = !useTablePickable()

  return (
    <div className="flex flex-wrap justify-center gap-2 lg:justify-start">
      {PRESETS.map((preset) => {
        const active =
          (preset.key === 'lucky5' && selected.length === 5) ||
          (preset.key === 'lucky3' && selected.length === 3) ||
          (preset.key === 'lucky1' && selected.length === 1)
        return (
          <button
            key={preset.key}
            type="button"
            disabled={locked}
            onClick={() => applyPreset(preset.key)}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-xs font-medium tracking-wide transition-all shadow-[inset_0_1px_0_rgba(243,216,154,0.15)]',
              active
                ? 'border-gold bg-gold/20 text-gold'
                : 'border-gold/25 bg-[#120e0a]/45 text-ink/90 hover:border-gold/55 hover:text-gold',
            )}
          >
            {preset.label}
          </button>
        )
      })}
      <button
        type="button"
        disabled={locked || selected.length === 0}
        onClick={() => applyPreset('clear')}
        className="rounded-full border border-white/10 px-3.5 py-1.5 text-xs font-medium text-mute hover:text-ink disabled:opacity-30"
      >
        Clear
      </button>
    </div>
  )
}

export { PresetBar }
