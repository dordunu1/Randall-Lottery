import { AnimatePresence, motion } from 'motion/react'
import { useMemo, type ReactNode } from 'react'
import { useAccount } from 'wagmi'
import { ExternalLink, Eye, Lock } from 'lucide-react'
import { formatUsdc } from '@/lib/utils'
import { SEPOLIA } from '@/lib/config'
import { useLottery } from '@/context/LotteryContext'
import { usePoolState, type RecentBall } from '@/hooks/usePoolState'
import { useWalletPortfolio } from '@/hooks/useWalletPortfolio'
import { useMySlip } from '@/hooks/useMySlip'
import { ticketsOn, useMySlips, usePastSlip, type PastSlip, type SealedSlip } from '@/hooks/useMySlips'
import { SealedValue } from '@/components/SealedValue'

function SeatChip({ n, hit }: { n: number; hit?: boolean }) {
  return (
    <span
      className={`inline-grid size-6 place-items-center rounded-full border font-reel text-[11px] leading-none ${
        hit
          ? 'border-gold bg-gold text-[#120e0a] shadow-[0_0_10px_rgba(224,179,90,0.55)]'
          : 'border-brass/35 bg-[#120e0a]/80 text-gold'
      }`}
    >
      {n}
    </span>
  )
}

function SealedChips({ count = 3, decrypting }: { count?: number; decrypting?: boolean }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={`inline-grid size-6 place-items-center rounded-full border border-brass/35 bg-[#120e0a]/80 text-gold/70 ${
            decrypting ? 'animate-pulse' : ''
          }`}
          style={decrypting ? { animationDelay: `${i * 150}ms` } : undefined}
        >
          <Lock className="size-3" />
        </span>
      ))}
    </>
  )
}

/** Picks for one slip, with the drawn ball lit up. */
function SlipChips({ slip, ball, decrypting }: { slip: PastSlip; ball?: number; decrypting?: boolean }) {
  if (!slip.tiles) return <SealedChips decrypting={decrypting} />
  return (
    <>
      {slip.tiles.map((n) => (
        <SeatChip key={n} n={n} hit={ball != null && n === ball} />
      ))}
    </>
  )
}

function slipOutcome(slip: PastSlip, ball: RecentBall | undefined, currentRound: number | null) {
  if (!slip.tiles) return null
  if (slip.void) return { text: 'Void — not funded', tone: 'text-ruby' }
  if (ball) {
    const tickets = ticketsOn(slip, ball.winningNumber)
    return tickets > 0
      ? { text: `Hit #${ball.winningNumber} · ${tickets} ticket${tickets === 1 ? '' : 's'}`, tone: 'text-gold' }
      : { text: `No hit · ball ${ball.winningNumber}`, tone: 'text-mute' }
  }
  if (currentRound != null && slip.round < currentRound) return { text: 'No draw · refunded', tone: 'text-mute' }
  return { text: 'Awaiting draw', tone: 'text-mute' }
}

/** Encrypted winnings vault: eye to decrypt, claim only when there is something in it. */
function Vault() {
  const wallet = useWalletPortfolio()
  if (!wallet.hasCredits) return null

  return (
    <div className="rounded-xl border border-brass/20 bg-black/25 px-3 py-2.5 text-[11px]">
      <div className="flex items-center justify-between">
        <span className="font-display text-[10px] tracking-[0.28em] text-gold uppercase">Winnings vault</span>
        {!wallet.revealed && (
          <button
            type="button"
            aria-label="Decrypt vault"
            title="Decrypt with one signature"
            onClick={() => void wallet.reveal().catch(() => undefined)}
            disabled={wallet.granting}
            className="grid size-7 place-items-center rounded-full border border-brass/40 text-gold hover:border-gold/60 disabled:animate-pulse"
          >
            <Eye className="size-3.5" />
          </button>
        )}
      </div>
      <div className="mt-2 flex justify-between font-mono">
        <span className="text-mute">Unclaimed</span>
        <SealedValue value={wallet.pending} loading={wallet.pendingLoading || wallet.granting} />
      </div>
      <div className="mt-1 flex justify-between font-mono">
        <span className="text-mute">Lifetime won</span>
        <SealedValue value={wallet.winnings} loading={wallet.winningsLoading || wallet.granting} />
      </div>
      {wallet.claimable && (
        <button
          type="button"
          onClick={() => void wallet.claimPlayer().catch(() => undefined)}
          disabled={wallet.claiming}
          className="mt-2.5 w-full rounded-full border border-gold/50 bg-gold/15 px-3 py-2 text-sm text-gold hover:bg-gold/25 disabled:opacity-60"
        >
          {wallet.claiming ? 'Claiming…' : `Claim ${formatUsdc(wallet.pending ?? 0, 2)} cUSDC`}
        </button>
      )}
      {wallet.revealed && wallet.pending === 0 && (
        <p className="mt-1.5 text-[10px] text-mute">Nothing to claim right now.</p>
      )}
      {wallet.txError && <p className="mt-1.5 text-[10px] text-ruby">{wallet.txError}</p>}
    </div>
  )
}

/** Your live slip, winnings vault, and every past slip — decrypted for this wallet only. */
function SlipHistory({ fill }: { fill?: boolean }) {
  const { isConnected } = useAccount()
  const pool = usePoolState()
  const slip = useMySlip(pool.roundId)
  const past = useMySlips()

  const balls = useMemo(() => new Map(pool.recentBalls.map((b) => [b.round, b])), [pool.recentBalls])
  const history = past.slips.filter((s) => s.round !== pool.roundId)

  return (
    <div className={`plaque rounded-[22px] px-5 py-4 ${fill ? 'floor-plaque-fill' : ''}`}>
      <p className="shrink-0 font-display text-[11px] tracking-[0.32em] text-gold uppercase">Your slip</p>
      <div className={fill ? 'floor-plaque-body mt-2 space-y-3' : 'mt-2 space-y-3'}>
        {!isConnected && <p className="text-sm text-mute">Connect a wallet to see your sealed slips.</p>}

        {isConnected && !past.revealed && (slip.entered || history.length > 0) && (
          <button
            type="button"
            onClick={() => void past.reveal().catch(() => undefined)}
            disabled={past.granting}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-brass/40 bg-black/30 px-3 py-2 text-sm text-ink/90 hover:border-gold/50 disabled:opacity-60"
          >
            <Eye className="size-4 text-gold" />
            {past.granting ? 'Sign the decrypt permit…' : 'Decrypt my slips'}
          </button>
        )}

        {isConnected && <Vault />}

        {isConnected && slip.entered && pool.roundId != null && (
          <div className="rounded-xl border border-gold/30 bg-gold/5 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[11px] text-ink/90">Round {pool.roundId} · live</p>
              <p className="font-mono text-[10px] text-mute">
                {slip.multiplier ? `${slip.multiplier}× · ` : ''}
                <SealedValue value={slip.stake} loading={slip.revealed && slip.decrypting} />
              </p>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {slip.tiles ? (
                slip.tiles.map((n) => (
                  <SeatChip key={n} n={n} hit={pool.winningNumber > 0 && n === pool.winningNumber} />
                ))
              ) : (
                <SealedChips decrypting={slip.revealed} />
              )}
            </div>
            {slip.void && (
              <p className="mt-1.5 text-[10px] text-ruby">
                Void slip — your cUSDC balance was too low, so nothing moved and it can't win.
              </p>
            )}
            {slip.hits != null && pool.winningNumber > 0 && pool.status !== 'scoring' && (
              <p className="mt-1.5 font-mono text-[10px] text-gold">
                {slip.hits > 0 ? `${slip.hits} winning ticket(s)` : 'No hit this round'}
              </p>
            )}
          </div>
        )}

        {isConnected && history.length === 0 && !slip.entered && (
          <p className="text-sm text-mute">No slips yet — seal one to start your history.</p>
        )}

        {history.length > 0 && (
          <p className="pt-1 font-display text-[10px] tracking-[0.28em] text-mute uppercase">Past rounds</p>
        )}
        {history.map((s) => (
          <PastSlipRow key={s.round} sealed={s} ball={balls.get(s.round)} currentRound={pool.roundId} />
        ))}
      </div>
    </div>
  )
}

function DecryptFailed({ retry }: { retry: () => void }) {
  return (
    <button type="button" onClick={retry} className="font-mono text-[10px] text-ruby hover:text-gold">
      couldn&apos;t decrypt · retry
    </button>
  )
}

function PastSlipRow({
  sealed,
  ball,
  currentRound,
}: {
  sealed: SealedSlip
  ball: RecentBall | undefined
  currentRound: number | null
}) {
  const { slip, decrypting, failed, retry } = usePastSlip(sealed)
  const outcome = slipOutcome(slip, ball, currentRound)

  return (
    <div className="rounded-xl border border-brass/20 bg-black/25 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
        <span className="text-ink/90">
          Round {slip.round}
          {ball && <span className="text-mute"> · ball {ball.winningNumber}</span>}
        </span>
        <a
          href={`${SEPOLIA.explorer}/tx/${slip.txHash}`}
          target="_blank"
          rel="noreferrer"
          aria-label={`Round ${slip.round} entry transaction`}
          className="text-mute hover:text-gold"
        >
          <ExternalLink className="size-3" />
        </a>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <SlipChips slip={slip} ball={ball?.winningNumber} decrypting={decrypting} />
        {slip.multiplier != null && slip.tiles && (
          <span className="ml-1 font-mono text-[10px] text-mute">{slip.multiplier}×</span>
        )}
      </div>
      {failed ? (
        <p className="mt-1.5">
          <DecryptFailed retry={retry} />
        </p>
      ) : (
        outcome && <p className={`mt-1.5 font-mono text-[10px] ${outcome.tone}`}>{outcome.text}</p>
      )}
    </div>
  )
}

function FloorTicker() {
  const { activity } = useLottery()
  const latest = activity.find((row) => !/seated with \d+(\.\d+)? USDC/i.test(row.text))

  return (
    <div className="border-y border-brass/20 bg-black/35 px-4 py-3">
      <div className="mx-auto flex min-h-[44px] w-full items-center justify-center px-4 text-center lg:px-8 xl:px-12">
        <AnimatePresence mode="wait">
          {latest && (
            <motion.p
              key={latest.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.45 }}
              className={
                latest.kind === 'win'
                  ? 'text-sm text-gold sm:text-base'
                  : 'text-sm text-ink/80 sm:text-base'
              }
            >
              {latest.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function History({ fill }: { fill?: boolean }) {
  const { history } = useLottery()
  const pool = usePoolState()
  const mine = useMySlips()

  const balls: RecentBall[] =
    pool.recentBalls.length > 0
      ? pool.recentBalls
      : history.map((row) => ({
          round: row.round,
          winningNumber: row.winningNumber,
          winningTickets: row.winnerTickets,
          players: 0,
          rollover: row.rollover,
        }))

  return (
    <div className={`plaque rounded-[22px] px-5 py-4 ${fill ? 'floor-plaque-fill' : ''}`}>
      <p className="mb-3 shrink-0 font-display text-[11px] tracking-[0.32em] text-gold uppercase">
        Last balls
      </p>
      <div className={fill ? 'floor-plaque-body space-y-3' : 'space-y-3'}>
        {balls.length === 0 && (
          <p className="font-mono text-[11px] text-mute">No draws yet — waiting for settle.</p>
        )}
        {balls.map((row) => {
          const sealed = mine.byRound.get(row.round)
          return sealed ? (
            <MyBallCard key={row.round} row={row} sealed={sealed} />
          ) : (
            <BallCard key={row.round} row={row} />
          )
        })}
      </div>
    </div>
  )
}

function BallCard({ row, hit, children }: { row: RecentBall; hit?: boolean; children?: ReactNode }) {
  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${hit ? 'border-gold/50 bg-gold/8' : 'border-brass/20 bg-black/25'}`}
    >
      <div className="flex items-center gap-3">
        <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-full border border-brass/30 bg-panel">
          <span className="font-reel text-xl leading-none text-gold">{row.winningNumber}</span>
          <span className="text-[8px] tracking-wide text-mute">r{row.round}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] text-ink/90">
            {row.rollover || row.winningTickets === 0
              ? 'Rollover — encrypted pot carries'
              : `${row.winningTickets} winning ticket${row.winningTickets === 1 ? '' : 's'}`}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-mute">
            <Lock className="size-3" />
            {row.players > 0 ? `${row.players} players · ` : ''}winners & prize sealed
          </p>
        </div>
      </div>
      {children}
    </div>
  )
}

/** A ball you played: your picks under it, decrypted for you alone. */
function MyBallCard({ row, sealed }: { row: RecentBall; sealed: SealedSlip }) {
  const { slip, revealed, decrypting, failed, retry } = usePastSlip(sealed)
  const tickets = ticketsOn(slip, row.winningNumber)

  return (
    <BallCard row={row} hit={tickets > 0}>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-brass/15 pt-2">
        <span className="mr-1 font-mono text-[10px] text-mute">You</span>
        <SlipChips slip={slip} ball={row.winningNumber} decrypting={decrypting} />
        <span className="ml-auto">
          {failed ? (
            <DecryptFailed retry={retry} />
          ) : (
            <span
              className={`font-mono text-[10px] ${
                !slip.tiles ? 'text-mute' : tickets > 0 ? 'text-gold' : slip.void ? 'text-ruby' : 'text-mute'
              }`}
            >
              {!slip.tiles
                ? revealed
                  ? 'decrypting…'
                  : 'sealed'
                : slip.void
                  ? 'void'
                  : tickets > 0
                    ? `you hit · ${tickets} ticket${tickets === 1 ? '' : 's'}`
                    : 'no hit'}
            </span>
          )}
        </span>
      </div>
    </BallCard>
  )
}

export { FloorTicker, History, SlipHistory }
