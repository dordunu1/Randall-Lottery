import type { LucideIcon } from 'lucide-react'
import {
  ChartPie,
  Coins,
  Landmark,
  Layers3,
  Sparkles,
  Ticket,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { formatUsdc } from '@/lib/utils'
import { useAnalytics, type AnalyticsSnapshot } from '@/hooks/useAnalytics'
import { tableSound } from '@/lib/audio'

type Metric = {
  key: string
  label: string
  value: string
  hint: string
  Icon: LucideIcon
}

function metricsFrom(data: AnalyticsSnapshot): Metric[] {
  return [
    {
      key: 'pot',
      label: 'Live pot',
      value: `${formatUsdc(data.round.pot, 2)} USDC`,
      hint: `Round ${data.round.id} · ${data.round.status}`,
      Icon: Coins,
    },
    {
      key: 'volume',
      label: 'Lifetime volume',
      value: `${formatUsdc(data.lifetime.volume, 2)} USDC`,
      hint: 'All enter() deposits to date',
      Icon: Layers3,
    },
    {
      key: 'house-all',
      label: 'House fees · all time',
      value: `${formatUsdc(data.lifetime.houseFeesAllTime, 2)} USDC`,
      hint: `${formatUsdc(data.lifetime.houseWithdrawn, 2)} withdrawn on-chain`,
      Icon: Landmark,
    },
    {
      key: 'pending',
      label: 'House fees · pending',
      value: `${formatUsdc(data.lifetime.housePending, 2)} USDC`,
      hint: 'houseFeePending — claim via claimHouseFees()',
      Icon: Sparkles,
    },
    {
      key: 'prizes',
      label: 'Prizes paid',
      value: `${formatUsdc(data.lifetime.prizesPaid, 2)} USDC`,
      hint: `${data.lifetime.draws} draws · ${data.lifetime.rollovers} rollovers`,
      Icon: Trophy,
    },
    {
      key: 'seats',
      label: 'Seats this round',
      value: String(data.round.tickets),
      hint: `${data.round.players} wallets · ${formatUsdc(data.round.deposited, 2)} USDC in`,
      Icon: Ticket,
    },
    {
      key: 'players',
      label: 'Unique players',
      value: String(data.lifetime.uniquePlayers),
      hint: `${data.lifetime.entries} entries in history window`,
      Icon: Users,
    },
    {
      key: 'heat',
      label: 'Hottest number',
      value: data.numberHeat[0] ? `#${data.numberHeat[0].number}` : '—',
      hint: data.numberHeat[0]
        ? `${formatUsdc(data.numberHeat[0].seats, 1)} weighted seats now`
        : 'No seats yet',
      Icon: ChartPie,
    },
  ]
}

function GlassIcon({ Icon }: { Icon: LucideIcon }) {
  return (
    <span className="analytics-glass-icon" aria-hidden>
      <span className="analytics-glass-icon-sheen" />
      <Icon className="analytics-glass-glyph" strokeWidth={1.6} />
    </span>
  )
}

function SeriesChart({ series }: { series: AnalyticsSnapshot['roundSeries'] }) {
  if (series.length === 0) {
    return <p className="font-mono text-[11px] text-mute">No settled rounds in the history window yet.</p>
  }
  const max = Math.max(...series.map((s) => (s.rollover ? 0.01 : Math.max(s.prize, s.houseCut, 0.01))), 0.01)

  return (
    <div className="analytics-series-scroll space-y-2.5">
      {series.map((row) => {
        const prizePct = row.rollover ? 0 : (row.prize / max) * 100
        const housePct = row.rollover ? 0 : (row.houseCut / max) * 100
        return (
          <div key={row.round} className="grid grid-cols-[2.75rem_1fr_auto] items-center gap-3">
            <span className="font-mono text-[11px] text-mute">r{row.round}</span>
            <div className="analytics-bar-track">
              <div className="analytics-bar-prize" style={{ width: `${prizePct}%` }} />
              <div className="analytics-bar-house" style={{ width: `${housePct}%` }} />
            </div>
            <span className="font-mono text-[11px] text-gold">
              {row.rollover ? 'roll' : `#${row.winningNumber}`}
            </span>
          </div>
        )
      })}
      <p className="font-mono text-[10px] tracking-wide text-mute uppercase">
        Gold = player prize · brass = house cut
      </p>
    </div>
  )
}

export function AnalyticsModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data, loading, error, configured } = useAnalytics(open)
  const metrics = data ? metricsFrom(data) : []

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="analytics-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => onOpenChange(false)}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Table analytics"
            className="analytics-panel"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-xs tracking-[0.34em] text-gold uppercase sm:text-[13px]">
                  Analytics
                </p>
                <p className="mt-1.5 max-w-xl text-sm text-ink/85 sm:text-[15px]">
                  Live pot, all-time house fees vs pending in-contract, and table heat from the keeper.
                </p>
              </div>
              <button
                type="button"
                className="grid size-10 shrink-0 place-items-center rounded-full border border-brass/30 text-mute hover:text-gold"
                aria-label="Close analytics"
                onClick={() => onOpenChange(false)}
              >
                <X className="size-4" />
              </button>
            </div>

            {!configured && (
              <p className="mt-4 font-mono text-[11px] text-mute">Set VITE_KEEPER_API_URL to load metrics.</p>
            )}
            {configured && loading && !data && (
              <p className="mt-4 font-mono text-[11px] text-mute">Loading metrics…</p>
            )}
            {error && <p className="mt-4 font-mono text-[11px] text-ruby">{error}</p>}

            {data && (
              <>
                <div className="analytics-metric-grid mt-6">
                  {metrics.map((m) => (
                    <div key={m.key} className="analytics-metric">
                      <div className="flex items-start justify-between gap-3">
                        <GlassIcon Icon={m.Icon} />
                        <span className="pt-1 text-right font-mono text-[10px] tracking-[0.16em] text-mute uppercase sm:text-[11px]">
                          {m.label}
                        </span>
                      </div>
                      <p className="mt-4 font-reel text-[1.65rem] leading-none text-gold sm:text-[1.85rem]">
                        {m.value}
                      </p>
                      <p className="mt-2.5 font-mono text-[11px] leading-snug text-mute sm:text-xs">
                        {m.hint}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-6 grid gap-5 lg:grid-cols-2">
                  <div className="analytics-card">
                    <p className="font-display text-[11px] tracking-[0.28em] text-brass uppercase">
                      Round series
                    </p>
                    <div className="mt-4">
                      <SeriesChart series={data.roundSeries} />
                    </div>
                  </div>
                  <div className="analytics-card">
                    <p className="font-display text-[11px] tracking-[0.28em] text-brass uppercase">
                      Number heat
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2.5">
                      {data.numberHeat.length === 0 && (
                        <p className="font-mono text-[11px] text-mute">No seats this round.</p>
                      )}
                      {data.numberHeat.map((h) => (
                        <span key={h.number} className="analytics-heat-chip">
                          <strong>#{h.number}</strong>
                          <span>{formatUsdc(h.seats, 1)}</span>
                        </span>
                      ))}
                    </div>
                    <p className="mt-5 font-display text-[11px] tracking-[0.28em] text-brass uppercase">
                      Top wallets
                    </p>
                    <ul className="mt-3 space-y-2">
                      {data.topPlayers.length === 0 && (
                        <li className="font-mono text-[11px] text-mute">No entries indexed yet.</li>
                      )}
                      {data.topPlayers.map((p) => (
                        <li
                          key={p.address}
                          className="flex items-center justify-between gap-2 font-mono text-xs"
                        >
                          <span className="truncate text-ink/85">{p.label}</span>
                          <span className="shrink-0 text-gold">
                            {formatUsdc(p.stake, 2)} · {p.tickets}t
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <p className="mt-5 font-mono text-[10px] text-mute">
                  Updated {new Date(data.updatedAt).toLocaleTimeString()} · house fees all-time from
                  on-chain rounds · pending is live contract balance
                </p>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function AnalyticsHeaderButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Open table analytics"
      title="Analytics"
      className="analytics-header-btn"
      onClick={() => {
        tableSound.unlock()
        onClick()
      }}
    >
      <span className="analytics-glass-icon analytics-glass-icon-sm" aria-hidden>
        <span className="analytics-glass-icon-sheen" />
        <ChartPie className="analytics-glass-glyph" strokeWidth={1.6} />
      </span>
    </button>
  )
}
