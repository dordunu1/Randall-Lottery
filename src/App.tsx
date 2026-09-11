import { useEffect, useState } from 'react'
import { Background } from '@/components/Background'
import { BuyBar, MultiplierStrip } from '@/components/BuyBar'
import { ChipPreview } from '@/components/ChipPreview'
import { Confetti } from '@/components/Confetti'
import { DrawCinematic } from '@/components/DrawCinematic'
import { FloorRail, FloorTabs, MobileFloorDrawer } from '@/components/FloorTabs'
import { Header } from '@/components/Header'
import { NumberGrid } from '@/components/NumberGrid'
import { NumberReel } from '@/components/NumberReel'
import { PresetBar } from '@/components/PresetBar'
import { Jackpot } from '@/components/PrizePool'
import { SoloRoundNotice } from '@/components/SoloRoundNotice'
import { FloorTicker } from '@/components/SidePanels'
import { TableAudio } from '@/components/TableAudio'
import { CasinoTable } from '@/components/CasinoTable'
import { WalletModal } from '@/components/WalletModal'
import { useLottery } from '@/context/LotteryContext'
import { useEnterRound } from '@/hooks/useEnterRound'
import { useTableOpen } from '@/hooks/useTableOpen'
import { useWalletPortfolio } from '@/hooks/useWalletPortfolio'
import { isChainConfigured } from '@/lib/chain'
import { tableSound } from '@/lib/audio'
import { formatUsdc } from '@/lib/utils'
import { Button } from '@/components/ui/button'

function App() {
  const [walletOpen, setWalletOpen] = useState(false)
  const [floorOpen, setFloorOpen] = useState(false)
  const { phase: reelPhase } = useLottery()

  return (
    <div className="relative min-h-svh">
      <Background />
      <TableAudio />
      <Header onOpenFloor={() => setFloorOpen(true)} />
      <DrawCinematic />
      <Confetti active={reelPhase === 'revealed'} />
      <main className="safe-bottom w-full px-4 pt-6 pb-8 sm:px-6 sm:pt-10 lg:px-8 xl:px-12">
        <Jackpot />
        <SoloRoundNotice />
        <div className="pit-wrap mt-8 lg:mt-10">
          <div className="pit-grid">
          <div className="pit-wheel">
            <NumberReel />
          </div>
          <div className="pit-felt">
            <CasinoTable>
              <ChipPreview />
              <div className="mt-4">
                <PresetBar />
              </div>
              <div className="mt-3 lg:hidden">
                <MultiplierStrip />
              </div>
              <div className="mt-5">
                <NumberGrid />
              </div>
              <div className="mt-5 hidden lg:block">
                <BuyBar onNeedWallet={() => setWalletOpen(true)} />
              </div>
            </CasinoTable>
          </div>
          <FloorRail>
            <FloorTabs className="floor-tabs-rail" />
          </FloorRail>
          </div>
        </div>
      </main>
      <FloorTicker />
      <MobileFloorDrawer open={floorOpen} onOpenChange={setFloorOpen} />
      <MobileDock onNeedWallet={() => setWalletOpen(true)} />
      <WalletModal open={walletOpen} onOpenChange={setWalletOpen} />
    </div>
  )
}

function MobileDock({ onNeedWallet }: { onNeedWallet: () => void }) {
  const { selected, cost, multiplier, clear, showToast } = useLottery()
  const { isConnected, walletUsdc, pendingClaim, claim, claiming, refetchAll, isHouse } =
    useWalletPortfolio()
  const tableOpen = useTableOpen()
  const { enterRound, entering, error: enterError } = useEnterRound(() => {
    clear()
    void refetchAll()
    showToast(`Entered round · ${formatUsdc(cost, 0)} USDC`)
  })
  const tickets = selected.length * multiplier
  const missing = !isConnected
  const locked = !tableOpen
  const canPlace = isConnected && selected.length > 0 && cost <= walletUsdc && !entering

  useEffect(() => {
    if (enterError) showToast(enterError)
  }, [enterError, showToast])

  const place = async () => {
    tableSound.unlock()
    if (missing) {
      onNeedWallet()
      return
    }
    if (!isChainConfigured() || locked) return
    try {
      tableSound.chip()
      await enterRound(selected, multiplier)
    } catch {
      /* toast via enterError */
    }
  }

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 border-t border-brass/20 bg-void p-3 lg:hidden"
      style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto flex max-w-lg items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-mute">
            {selected.length === 0 ? 'Pick up to five chips' : `${tickets} chips`}
          </p>
          {pendingClaim > 0 && (
            <p className="text-[10px] text-gold">
              {isHouse
                ? `House fees ${formatUsdc(pendingClaim)} waiting`
                : `Claim ${formatUsdc(pendingClaim)} waiting`}
            </p>
          )}
          <p className="font-reel text-2xl leading-none">{formatUsdc(cost, 0)} USDC</p>
        </div>
        {pendingClaim > 0 && locked ? (
          <Button
            variant="gold"
            className="h-12 min-w-[44%] px-4"
            disabled={claiming}
            onClick={() => {
              tableSound.unlock()
              claim()
            }}
          >
            {claiming ? '…' : isHouse ? 'House' : 'Claim'}
          </Button>
        ) : (
          <Button
            variant="gold"
            className="h-12 min-w-[44%] px-4"
            disabled={locked || entering || (isConnected && selected.length === 0)}
            onClick={() => void place()}
          >
            {entering
              ? 'Confirm…'
              : locked
                ? 'Locked'
                : missing
                  ? 'Enter'
                  : cost > walletUsdc
                    ? 'Need USDC'
                    : canPlace
                      ? 'Place'
                      : 'Select'}
          </Button>
        )}
      </div>
    </div>
  )
}

export default App
