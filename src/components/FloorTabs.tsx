import { useState, type ReactNode } from 'react'
import { useRoundBoard } from '@/hooks/useRoundBoard'
import { formatUsdc } from '@/lib/utils'
import { History, SlipHistory } from '@/components/SidePanels'

export type FloorTab = 'slip' | 'board' | 'balls'

const TABS: { id: FloorTab; label: string }[] = [
  { id: 'board', label: 'Board' },
  { id: 'slip', label: 'Slip' },
  { id: 'balls', label: 'Last balls' },
]

function SeatChip({ n }: { n: number }) {
  return (
    <span className="inline-grid size-6 place-items-center rounded-full border border-brass/35 bg-[#120e0a]/80 font-reel text-[11px] leading-none text-gold">
      {n}
    </span>
  )
}

function BoardPanel() {
  const { configured, loading, error, board, roundId } = useRoundBoard()

  return (
    <div className="plaque floor-plaque-fill rounded-[22px] px-4 py-4 sm:px-5">
      <p className="mb-3 shrink-0 font-display text-[11px] tracking-[0.22em] text-brass uppercase">
        {configured && roundId != null ? `Round ${roundId} · tickets in` : 'This round · tickets in'}
      </p>
      <div className="floor-plaque-body">
        {!configured ? (
          <p className="font-mono text-[11px] text-mute">
            Set `VITE_KEEPER_API_URL` (keeper `/api/board`) to show live entrants.
          </p>
        ) : error && board.length === 0 ? (
          <p className="font-mono text-[11px] text-mute">Board offline — {error}</p>
        ) : loading && board.length === 0 ? (
          <p className="font-mono text-[11px] text-mute">Loading board…</p>
        ) : board.length === 0 ? (
          <p className="font-mono text-[11px] text-mute">Nobody on the felt yet.</p>
        ) : (
          <ol className="space-y-2.5">
            {board.map((row) => (
              <li
                key={row.owner}
                className={`boarding-card w-full rounded-xl border px-3 py-2.5 ${
                  row.you
                    ? 'border-gold/35 bg-gold/10'
                    : 'border-brass/20 bg-black/30'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm text-gold">{row.rank}</span>
                      <span className="min-w-0 truncate font-mono text-[11px] text-ink/90">
                        {row.label}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {row.numbers.map((n) => (
                        <SeatChip key={n} n={n} />
                      ))}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-[11px] text-gold">
                      {formatUsdc(row.stake, 2)} <span className="text-mute">USDC</span>
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-mute">
                      {row.tickets} ticket{row.tickets === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}

export function FloorTabs({ className = '' }: { className?: string }) {
  const [tab, setTab] = useState<FloorTab>('board')

  return (
    <section className={`floor-tabs ${className}`.trim()}>
      <div className="floor-tablist" role="tablist" aria-label="Table boards">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? 'on' : ''}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="floor-tabpanel" role="tabpanel">
        <div className={tab === 'board' ? 'h-full' : 'hidden'} aria-hidden={tab !== 'board'}>
          <BoardPanel />
        </div>
        <div className={tab === 'slip' ? 'h-full' : 'hidden'} aria-hidden={tab !== 'slip'}>
          <SlipHistory fill />
        </div>
        <div className={tab === 'balls' ? 'h-full' : 'hidden'} aria-hidden={tab !== 'balls'}>
          <History fill />
        </div>
      </div>
    </section>
  )
}

export function MobileFloorDrawer({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <div className={`floor-drawer lg:hidden ${open ? 'open' : ''}`} aria-hidden={!open}>
      <button
        type="button"
        className="floor-drawer-backdrop"
        aria-label="Close table menu"
        onClick={() => onOpenChange(false)}
      />
      <div
        className="floor-drawer-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Slip, board, and history"
      >
        <div className="floor-drawer-grab" aria-hidden />
        <div className="floor-drawer-head">
          <p className="font-display text-[11px] tracking-[0.28em] text-brass uppercase">Table</p>
          <button type="button" className="floor-drawer-close" onClick={() => onOpenChange(false)}>
            Close
          </button>
        </div>
        <FloorTabs />
      </div>
    </div>
  )
}

export function FloorRail({ children }: { children: ReactNode }) {
  return <aside className="floor-rail hidden lg:flex">{children}</aside>
}
