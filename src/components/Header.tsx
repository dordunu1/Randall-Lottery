import { useEffect, useState, type ReactNode } from 'react'
import {
  ChartPie,
  Coins,
  Eye,
  Info,
  Menu,
  MoreHorizontal,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { formatUsdc, pad2 } from '@/lib/utils'
import { useLottery } from '@/context/LotteryContext'
import { usePoolClock, usePoolState } from '@/hooks/usePoolState'
import { useWalletPortfolio } from '@/hooks/useWalletPortfolio'
import { tableSound } from '@/lib/audio'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { HowItWorks } from '@/components/HowItWorks'
import { WalletModal } from '@/components/WalletModal'
import { WalletPortfolio } from '@/components/WalletPortfolio'
import { AnalyticsHeaderButton, AnalyticsModal } from '@/components/AnalyticsModal'
import { GetCusdcHeaderButton, GetCusdcModal } from '@/components/GetCusdcModal'
import { RandallMark } from '@/components/RandallMark'
import { navigate } from '@/lib/route'
import { Decrypting } from '@/components/SealedValue'

function Header({ onOpenFloor }: { onOpenFloor?: () => void }) {
  const pool = usePoolState()
  const { winningNumber } = useLottery()
  const { hasCredits, claimable, pending, pendingLoading, revealed, reveal, granting, claimPlayer, claiming } =
    useWalletPortfolio()
  const vaultSealed = hasCredits && !revealed
  const claimLabel = `Claim ${formatUsdc(pending ?? 0, 2)} cUSDC`
  const claim = () => void claimPlayer().catch(() => undefined)
  const openVault = () => void reveal().catch(() => undefined)
  const remainingMs = usePoolClock(pool.endsAtMs, pool.phase)
  const [walletOpen, setWalletOpen] = useState(false)
  const [analyticsOpen, setAnalyticsOpen] = useState(false)
  const [getOpen, setGetOpen] = useState(false)
  const [howOpen, setHowOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [muted, setMuted] = useState(tableSound.muted)
  const [needsGesture, setNeedsGesture] = useState(!tableSound.unlocked && !tableSound.muted)
  const live = pool.live && pool.phase === 'open' && remainingMs > 0
  const seconds = Math.ceil(Math.max(0, remainingMs) / 1000)
  const clock = `${pad2(Math.floor(seconds / 60))}:${pad2(seconds % 60)}`

  useEffect(() => {
    return tableSound.subscribe(() => {
      setMuted(tableSound.muted)
      setNeedsGesture(!tableSound.unlocked && !tableSound.muted)
    })
  }, [])

  function toggleSound() {
    if (muted) {
      tableSound.setMuted(false)
    } else if (!tableSound.unlocked) {
      tableSound.unlock()
    } else {
      tableSound.setMuted(true)
    }
    setMuted(tableSound.muted)
    setNeedsGesture(!tableSound.unlocked && !tableSound.muted)
  }

  const statusLabel = !pool.live
    ? 'OFFLINE'
    : live
      ? clock
      : pool.phase === 'revealed'
        ? `#${winningNumber ?? '—'}`
        : pool.loading
          ? '…'
          : 'LOCKED'

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-brass/20 bg-void">
        <div className="mx-auto grid h-[60px] w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-3 sm:h-20 sm:gap-3 sm:px-6 lg:px-8 xl:px-12">
          {/* Brand — mobile: menu + mark only */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3 justify-self-start">
            {onOpenFloor && (
              <button
                type="button"
                aria-label="Open slip, board, and history"
                className="grid size-10 shrink-0 place-items-center rounded-full text-mute hover:text-gold lg:hidden"
                onClick={() => {
                  tableSound.unlock()
                  onOpenFloor()
                }}
              >
                <Menu className="size-5" />
              </button>
            )}
            <button
              type="button"
              aria-label="Randall home"
              onClick={() => navigate('/')}
              className="flex min-w-0 items-center gap-2 text-left sm:gap-3"
            >
              <div className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-brass/50 bg-gradient-to-b from-[#2a2118] to-[#120e0a] p-1.5 shadow-[0_0_18px_rgba(224,179,90,0.2)] sm:size-10">
                <RandallMark className="h-full w-full" />
              </div>
              <div className="min-w-0 hidden sm:block">
                <p className="font-display text-[15px] tracking-[0.42em] text-ink">RANDALL</p>
                <p className="hidden text-[10px] tracking-[0.28em] text-mute uppercase md:block">
                  Encrypted number lottery
                </p>
              </div>
            </button>
          </div>

          {/* Center: live clock; desktop also shows round / claim / tools */}
          <div className="flex items-center justify-center gap-2 sm:gap-3 md:gap-4 lg:gap-5">
            <Badge tone="gold" className="hidden md:inline-flex">
              {pool.roundId != null ? `Round ${pool.roundId}` : 'Round —'}
            </Badge>
            <Badge
              tone={live ? 'live' : pool.phase === 'revealed' ? 'gold' : 'mute'}
              className="font-mono normal-case tracking-normal"
            >
              {live && <span className="live-dot size-1.5 rounded-full bg-ruby" />}
              {statusLabel}
            </Badge>
            {(vaultSealed || pendingLoading) && (
              <button
                type="button"
                title="Decrypt your encrypted winnings vault"
                disabled={granting || pendingLoading}
                onClick={openVault}
                className="hidden h-8 items-center gap-2 rounded-full border border-brass/40 bg-black/30 px-3 text-xs text-ink/90 hover:border-gold/50 disabled:cursor-wait lg:inline-flex"
              >
                <Eye className="size-3.5 text-gold" />
                <span className="tracking-wide">Vault</span>
                {pendingLoading || granting ? (
                  <Decrypting length={4} className="text-[11px]" />
                ) : (
                  <span className="font-mono text-mute">••••</span>
                )}
              </button>
            )}
            {claimable && (
              <Button
                size="sm"
                variant="gold"
                className="hidden h-8 px-3 lg:inline-flex"
                disabled={claiming}
                onClick={() => {
                  tableSound.unlock()
                  claim()
                }}
              >
                {claiming ? 'Claiming…' : claimLabel}
              </Button>
            )}
            <span className="hidden md:inline-flex md:ml-1 gap-2">
              <GetCusdcHeaderButton onClick={() => setGetOpen(true)} />
              <AnalyticsHeaderButton onClick={() => setAnalyticsOpen(true)} />
            </span>
            <HowItWorks
              open={howOpen}
              onOpenChange={setHowOpen}
              triggerClassName="hidden md:inline-flex"
            />
          </div>

          {/* Right: wallet always; mute desktop; ⋯ mobile overflow */}
          <div className="flex items-center gap-1 sm:gap-2 md:gap-3 justify-self-end">
            <button
              type="button"
              aria-label={muted ? 'Unmute salon' : needsGesture ? 'Tap for music' : 'Mute salon'}
              title={muted ? 'Unmute' : needsGesture ? 'Tap to start Casio loop' : 'Mute'}
              className={`hidden size-10 place-items-center rounded-full hover:text-gold md:grid ${
                needsGesture ? 'text-gold' : 'text-mute'
              }`}
              onClick={toggleSound}
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>

            <WalletPortfolio onNeedWallet={() => setWalletOpen(true)} />

            <button
              type="button"
              aria-label="More table actions"
              aria-expanded={moreOpen}
              className="grid size-10 place-items-center rounded-full text-mute hover:text-gold md:hidden"
              onClick={() => {
                tableSound.unlock()
                setMoreOpen(true)
              }}
            >
              <MoreHorizontal className="size-5" />
            </button>
          </div>
        </div>
      </header>

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent className="max-w-sm gap-0 overflow-hidden p-0 sm:rounded-3xl">
          <DialogHeader className="border-b border-brass/20 px-5 py-4 text-left">
            <DialogTitle className="font-display text-base tracking-[0.2em] text-gold uppercase">
              Table
            </DialogTitle>
            <DialogDescription className="text-xs text-mute">
              {pool.roundId != null ? `Round ${pool.roundId}` : 'Round —'} · {statusLabel}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col p-2">
            {vaultSealed && (
              <MobileMenuRow
                icon={<Eye className="size-4" />}
                label={granting ? 'Sign the decrypt permit…' : 'Open encrypted vault'}
                disabled={granting}
                onClick={openVault}
              />
            )}
            {claimable && (
              <MobileMenuRow
                icon={<Wallet className="size-4" />}
                label={claiming ? 'Claiming…' : claimLabel}
                disabled={claiming}
                accent
                onClick={() => {
                  setMoreOpen(false)
                  tableSound.unlock()
                  claim()
                }}
              />
            )}
            <MobileMenuRow
              icon={<Coins className="size-4" />}
              label="Get cUSDC"
              onClick={() => {
                setMoreOpen(false)
                setGetOpen(true)
              }}
            />
            <MobileMenuRow
              icon={<ChartPie className="size-4" />}
              label="Analytics"
              onClick={() => {
                setMoreOpen(false)
                setAnalyticsOpen(true)
              }}
            />
            <MobileMenuRow
              icon={<Info className="size-4" />}
              label="How it works"
              onClick={() => {
                setMoreOpen(false)
                setHowOpen(true)
              }}
            />
            <MobileMenuRow
              icon={muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
              label={muted ? 'Unmute salon' : needsGesture ? 'Start music' : 'Mute salon'}
              onClick={toggleSound}
            />
          </div>
        </DialogContent>
      </Dialog>

      <WalletModal open={walletOpen} onOpenChange={setWalletOpen} />
      <GetCusdcModal open={getOpen} onOpenChange={setGetOpen} />
      <AnalyticsModal open={analyticsOpen} onOpenChange={setAnalyticsOpen} />
      <Toast />
    </>
  )
}

function MobileMenuRow({
  icon,
  label,
  onClick,
  disabled,
  accent,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
  disabled?: boolean
  accent?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left text-sm transition-colors disabled:opacity-60 ${
        accent ? 'bg-gold/12 text-gold hover:bg-gold/20' : 'text-ink hover:bg-white/5'
      }`}
    >
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-full border ${
          accent ? 'border-gold/40 bg-gold/10 text-gold' : 'border-brass/30 bg-panel text-mute'
        }`}
      >
        {icon}
      </span>
      <span className="font-medium">{label}</span>
    </button>
  )
}

function Toast() {
  const { toast } = useLottery()
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          className="fixed top-[5.5rem] left-1/2 z-40 -translate-x-1/2 rounded-full border border-brass/30 bg-panel px-4 py-2 text-sm text-ink shadow-2xl"
        >
          {toast}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export { Header }
