import type { LucideIcon } from 'lucide-react'
import {
  ArrowRight,
  Coins,
  Dices,
  EyeOff,
  Github,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react'
import { motion } from 'motion/react'
import { Background } from '@/components/Background'
import { RandallMark } from '@/components/RandallMark'
import { Button } from '@/components/ui/button'
import { usePoolClock, usePoolState } from '@/hooks/usePoolState'
import { CONTRACT_ADDRESS, CUSDC_ADDRESS, DISCLAIMER, SEPOLIA } from '@/lib/config'
import { navigate, PLAY_PATH } from '@/lib/route'
import { pad2 } from '@/lib/utils'

const REPO_URL = 'https://github.com/dordunu1/Randall-Lottery'
const CHIP_GOLD = `${import.meta.env.BASE_URL}assets/chip_gold.webp`
const CHIP_GREEN = `${import.meta.env.BASE_URL}assets/chip_green.webp`
const CHIP_IVORY = `${import.meta.env.BASE_URL}assets/chip_ivory.webp`

const enter = () => navigate(PLAY_PATH)

function Section({ id, eyebrow, title, children }: { id?: string; eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto w-full max-w-6xl scroll-mt-24 px-5 py-16 sm:px-8 sm:py-20">
      <p className="font-display text-[11px] tracking-[0.42em] text-brass uppercase">{eyebrow}</p>
      <h2 className="mt-3 max-w-3xl font-display text-2xl leading-tight tracking-[0.06em] text-ink sm:text-4xl">{title}</h2>
      <div className="mt-10">{children}</div>
    </section>
  )
}

function Card({ Icon, title, children }: { Icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <div className="plaque rounded-[22px] px-5 py-5">
      <span className="grid size-10 place-items-center rounded-full border border-gold/35 bg-gold/10 text-gold">
        <Icon className="size-5" strokeWidth={1.6} />
      </span>
      <p className="mt-4 font-display text-sm tracking-[0.14em] text-gold uppercase">{title}</p>
      <p className="mt-2 text-sm leading-relaxed text-mute">{children}</p>
    </div>
  )
}

function LiveStrip() {
  const pool = usePoolState()
  const remaining = usePoolClock(pool.endsAtMs, pool.phase)
  const seconds = Math.ceil(remaining / 1000)
  if (!pool.live) return null

  const clock =
    pool.phase === 'waiting'
      ? 'syncing'
      : pool.phase === 'open' && remaining > 0
        ? `${pad2(Math.floor(seconds / 60))}:${pad2(seconds % 60)}`
        : pool.phase === 'open'
          ? pool.playerCount >= 2
            ? 'drawing'
            : 'next round'
          : 'drawing'

  return (
    <div className="mx-auto mt-10 flex w-fit flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-full border border-brass/30 bg-black/45 px-5 py-2.5 font-mono text-[11px] text-ink/85 backdrop-blur-md">
      <span className="inline-flex items-center gap-1.5">
        <span className="live-dot size-1.5 rounded-full bg-ruby" />
        Round {pool.roundId ?? '—'}
      </span>
      <span>{clock}</span>
      <span>
        {pool.playerCount} sealed slip{pool.playerCount === 1 ? '' : 's'}
      </span>
      <span className="inline-flex items-center gap-1.5 text-gold">
        <Lock className="size-3" /> pot ••••
      </span>
      {pool.recentBalls.length > 0 && (
        <span className="inline-flex items-center gap-1.5">
          last balls
          {pool.recentBalls.slice(0, 5).map((b) => (
            <span key={b.round} className="grid size-5 place-items-center rounded-full border border-gold/40 text-[10px] text-gold">
              {b.winningNumber}
            </span>
          ))}
        </span>
      )}
    </div>
  )
}

function HeroChips() {
  const chips = [
    { src: CHIP_GOLD, n: 7, cls: 'left-[6%] top-[18%] size-20 rotate-[-12deg] sm:size-24', delay: 0 },
    { src: CHIP_GREEN, n: '?', cls: 'right-[8%] top-[12%] size-16 rotate-[14deg] sm:size-20', delay: 0.4 },
    { src: CHIP_IVORY, n: 23, cls: 'left-[12%] bottom-[8%] size-14 rotate-[8deg] sm:size-16', delay: 0.8 },
    { src: CHIP_GOLD, n: '?', cls: 'right-[12%] bottom-[14%] size-20 rotate-[-6deg] sm:size-24', delay: 1.2 },
  ]
  return (
    <div className="pointer-events-none absolute inset-0 hidden md:block" aria-hidden>
      {chips.map((c, i) => (
        <motion.div
          key={i}
          className={`absolute ${c.cls}`}
          animate={{ y: [0, -10, 0] }}
          transition={{ duration: 5, repeat: Infinity, delay: c.delay, ease: 'easeInOut' }}
        >
          <span className="chip-face block size-full" style={{ backgroundImage: `url(${c.src})` }} />
          <span className="absolute inset-0 grid place-items-center font-reel text-2xl text-void">{c.n}</span>
        </motion.div>
      ))}
    </div>
  )
}

function Landing() {
  const contractUrl = `${SEPOLIA.explorer}/address/${CONTRACT_ADDRESS}`

  return (
    <div className="relative min-h-svh">
      <Background />

      <header className="sticky top-0 z-30 border-b border-brass/20 bg-void/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:h-20 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center overflow-hidden rounded-full border border-brass/50 bg-gradient-to-b from-[#2a2118] to-[#120e0a] p-1.5 sm:size-10">
              <RandallMark className="h-full w-full" />
            </div>
            <div>
              <p className="font-display text-[15px] tracking-[0.42em] text-ink">RANDALL</p>
              <p className="hidden text-[10px] tracking-[0.28em] text-mute uppercase sm:block">A sealed number game</p>
            </div>
          </div>
          <nav className="hidden items-center gap-7 text-xs tracking-[0.18em] text-mute uppercase md:flex">
            <a href="#how" className="hover:text-gold">How it works</a>
            <a href="#privacy" className="hover:text-gold">Privacy</a>
            <a href="#fair" className="hover:text-gold">Fairness</a>
          </nav>
          <Button variant="gold" size="sm" onClick={enter}>
            Play now
          </Button>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <HeroChips />
          <div className="relative mx-auto flex max-w-4xl flex-col items-center px-5 pt-20 pb-16 text-center sm:pt-28 sm:pb-24">
            <p className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-gold/10 px-4 py-1.5 font-display text-[10px] tracking-[0.32em] text-gold uppercase">
              <Sparkles className="size-3" /> Built on Zama FHE · Sepolia
            </p>
            <h1 className="gold-text mt-6 font-reel text-[64px] leading-[0.95] tracking-wide sm:text-[112px]">
              Pick your numbers.
              <br />
              Nobody sees them.
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-ink/80 sm:text-lg">
              Randall is a sealed number game. Every five minutes the table plays one 1-in-30 ball — your picks,
              your stake, the pot and the winners stay encrypted on-chain. Only the ball is public, drawn by fully
              homomorphic encryption and verified on-chain.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <Button variant="gold" className="h-12 gap-2 px-7 text-base" onClick={enter}>
                Enter the table <ArrowRight className="size-4" />
              </Button>
              <Button variant="outline" className="h-12 px-7 text-base" onClick={() => document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' })}>
                How it works
              </Button>
            </div>
            <p className="mt-4 font-mono text-[11px] text-mute">{DISCLAIMER}</p>
            <div className="mt-8 w-full max-w-2xl rounded-[22px] border border-brass/30 bg-black/35 px-5 py-4 text-left backdrop-blur-md">
              <p className="font-display text-[11px] tracking-[0.28em] text-gold uppercase">Sit down in four steps</p>
              <ol className="mt-3 grid gap-2 text-sm text-ink/90 sm:grid-cols-2">
                <li className="flex gap-2">
                  <Wallet className="mt-0.5 size-4 shrink-0 text-gold" strokeWidth={1.6} />
                  Connect on Ethereum Sepolia
                </li>
                <li className="flex gap-2">
                  <Coins className="mt-0.5 size-4 shrink-0 text-gold" strokeWidth={1.6} />
                  Get cUSDC — mint, approve, wrap
                </li>
                <li className="flex gap-2">
                  <KeyRound className="mt-0.5 size-4 shrink-0 text-gold" strokeWidth={1.6} />
                  Decrypt your balance
                </li>
                <li className="flex gap-2">
                  <Lock className="mt-0.5 size-4 shrink-0 text-gold" strokeWidth={1.6} />
                  Seal slip
                </li>
              </ol>
              <p className="mt-3 text-xs leading-relaxed text-mute">
                A round needs two players. A solo slip is refunded — there is no draw if you wait out
                the five-minute clock alone.
              </p>
            </div>
            <LiveStrip />
          </div>
        </section>

        {/* Problem */}
        <Section eyebrow="Why it needs FHE" title="On a public chain, this game breaks the moment people can see the slips.">
          <div className="grid gap-4 md:grid-cols-3">
            <Card Icon={Users} title="Copycats dilute you">
              Prizes split per winning ticket. If everyone can see a big 5× slip on #12, they pile onto #12 — and
              if it hits, the winner's share shrinks. Visible picks punish conviction.
            </Card>
            <Card Icon={Target} title="Whales become targets">
              Stakes and balances in the clear tell everyone who is betting big. On Randall, the stake is an
              encrypted cUSDC transfer and the slip is a ciphertext.
            </Card>
            <Card Icon={EyeOff} title="Winners get doxxed">
              Transparent payouts announce every winner and amount. Here, every player receives an encrypted
              credit — zero for losers — so nobody can tell who won.
            </Card>
          </div>
        </Section>

        {/* How it works */}
        <Section id="how" eyebrow="How a round works" title="Seal a slip, watch the encrypted ball, decrypt your result.">
          <p className="mb-6 max-w-3xl text-sm leading-relaxed text-mute">
            First sit-down: connect on Sepolia, Get cUSDC (three wallet confirms: mint, approve, wrap),
            decrypt your balance, then seal a slip. A round needs two players — a solo slip is refunded
            and the table will not draw, so bring a second wallet before the five-minute clock runs out.
          </p>
          <ol className="grid gap-4 md:grid-cols-4">
            {[
              { Icon: Coins, t: 'Get cUSDC', d: 'Mint test USDC, approve, and wrap 1:1 into confidential cUSDC (ERC-7984) — three wallet confirms. Your balance becomes a ciphertext only you can read.' },
              { Icon: Lock, t: 'Seal your slip', d: 'Decrypt your balance, pick up to five numbers and a 1×–5× multiplier at 1 cUSDC per ticket. They are encrypted in your browser before they leave it.' },
              { Icon: Dices, t: 'Encrypted draw', d: 'When two or more slips are in and the clock hits zero, FHE.randEuint8 samples the ball. Zama KMS decrypts it publicly and the contract verifies the signatures.' },
              { Icon: Trophy, t: 'Sealed winners', d: 'Slips are scored under FHE. 85% of the pot splits per winning ticket. One signature decrypts your own result — then claim.' },
            ].map((s, i) => (
              <li key={s.t} className="plaque relative rounded-[22px] px-5 py-5">
                <span className="font-reel text-4xl text-gold/30">{pad2(i + 1)}</span>
                <s.Icon className="absolute top-5 right-5 size-5 text-gold" strokeWidth={1.6} />
                <p className="mt-2 font-display text-sm tracking-[0.14em] text-gold uppercase">{s.t}</p>
                <p className="mt-2 text-sm leading-relaxed text-mute">{s.d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-x-8 gap-y-2 font-mono text-[11px] text-mute">
            <span className="inline-flex items-center gap-1.5"><Timer className="size-3.5 text-gold" /> ~5-minute rounds</span>
            <span>30 numbers · up to 5 picks · 1 slip per wallet</span>
            <span>15% house · empty hit = full rollover</span>
            <span>Keeper bot runs every step — fully on-chain</span>
          </div>
        </Section>

        {/* Privacy */}
        <Section id="privacy" eyebrow="Confidentiality design" title="Everything that would give the game away stays encrypted.">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="plaque rounded-[22px] px-6 py-6">
              <p className="inline-flex items-center gap-2 font-display text-sm tracking-[0.16em] text-gold uppercase">
                <Lock className="size-4" /> Encrypted on-chain
              </p>
              <ul className="mt-4 space-y-2.5 text-sm text-ink/85">
                {[
                  'Your picked numbers and multiplier',
                  'Your stake and cUSDC balance',
                  'The pot and any rollover',
                  'Whether each slip hit, and how many tickets',
                  'Who won and how much — every player gets a credit',
                  'Total volume and house fees (until the house reveals volume)',
                ].map((t) => (
                  <li key={t} className="flex gap-2.5"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-gold" />{t}</li>
                ))}
              </ul>
            </div>
            <div className="plaque rounded-[22px] px-6 py-6">
              <p className="inline-flex items-center gap-2 font-display text-sm tracking-[0.16em] text-ink uppercase">
                <ShieldCheck className="size-4" /> Public on purpose
              </p>
              <ul className="mt-4 space-y-2.5 text-sm text-ink/85">
                {[
                  ['Who entered and how many players', 'entry is a normal transaction'],
                  ['The winning number', 'so anyone can verify the draw'],
                  ['Total winning tickets (H)', 'the pot is divided by it under FHE'],
                ].map(([t, why]) => (
                  <li key={t} className="flex gap-2.5">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brass" />
                    <span>{t} <span className="text-mute">— {why}</span></span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-xs leading-relaxed text-mute">
                Honest leaks: a winner can infer the pot from their prize; in a two-player round a non-zero H says
                one of the two won, not which.
              </p>
            </div>
          </div>
        </Section>

        {/* Fairness */}
        <Section id="fair" eyebrow="Provably fair" title="The ball is random, on-chain, and anyone can check it.">
          <div className="grid gap-4 md:grid-cols-3">
            <Card Icon={Dices} title="On-chain FHE randomness">
              The contract draws <code className="text-gold">FHE.randEuint8</code> and rejection-samples it to a
              uniform 1–30. No oracle, no server seed, no operator can see or steer it.
            </Card>
            <Card Icon={KeyRound} title="Verified decryption">
              The ball is made publicly decryptable. Zama's KMS returns it with threshold signatures, and{' '}
              <code className="text-gold">FHE.checkSignatures</code> verifies them before anything settles.
            </Card>
            <Card Icon={ShieldCheck} title="Check it yourself">
              Every step is a Sepolia transaction from a permissionless keeper. Read the encrypted ball handle,
              decrypt it publicly, and compare with the <code className="text-gold">WinningRevealed</code> event.
            </Card>
          </div>
        </Section>

        {/* CTA */}
        <section className="mx-auto max-w-4xl px-5 pt-6 pb-20 text-center">
          <div className="plaque rounded-[28px] px-6 py-12">
            <p className="gold-text font-reel text-5xl sm:text-6xl">Your numbers. Your secret.</p>
            <p className="mx-auto mt-4 max-w-xl text-sm text-mute">
              Connect on Sepolia, Get cUSDC (mint, approve, wrap), decrypt your balance, and seal a
              slip. Two players to draw — a solo slip refunds.
            </p>
            <Button variant="gold" className="mt-8 h-12 gap-2 px-8 text-base" onClick={enter}>
              Enter the table <ArrowRight className="size-4" />
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-brass/20 bg-void/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 font-mono text-[11px] text-mute sm:px-8">
          <div className="space-y-1">
            <p>Randall — a sealed number game · Sepolia testnet</p>
            <p className="text-ink/70">{DISCLAIMER}</p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            {CONTRACT_ADDRESS && (
              <a href={contractUrl} target="_blank" rel="noreferrer" className="hover:text-gold">Contract</a>
            )}
            <a href={`${SEPOLIA.explorer}/address/${CUSDC_ADDRESS}`} target="_blank" rel="noreferrer" className="hover:text-gold">cUSDC</a>
            <a href="https://docs.zama.org/protocol/latest" target="_blank" rel="noreferrer" className="hover:text-gold">Zama docs</a>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-gold">
              <Github className="size-3.5" /> GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}

export { Landing }
