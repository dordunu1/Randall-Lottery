import { useState } from 'react'
import { Background } from '@/components/Background'
import { BuyBar, MultiplierStrip } from '@/components/BuyBar'
import { ChipPreview } from '@/components/ChipPreview'
import { DrawCinematic } from '@/components/DrawCinematic'
import { DrawStage } from '@/components/DrawStage'
import { PersonalReveal } from '@/components/PersonalReveal'
import { isPoolLive } from '@/hooks/usePoolState'
import { FloorRail, FloorTabs, MobileFloorDrawer } from '@/components/FloorTabs'
import { Header } from '@/components/Header'
import { NumberGrid } from '@/components/NumberGrid'
import { NumberReel } from '@/components/NumberReel'
import { PresetBar } from '@/components/PresetBar'
import { Jackpot } from '@/components/PrizePool'
import { FirstVisitPath } from '@/components/FirstVisitPath'
import { SoloRoundNotice } from '@/components/SoloRoundNotice'
import { FloorTicker } from '@/components/SidePanels'
import { TableAudio } from '@/components/TableAudio'
import { CasinoTable } from '@/components/CasinoTable'
import { GetCusdcModal } from '@/components/GetCusdcModal'
import { WalletModal } from '@/components/WalletModal'
import { useLottery } from '@/context/LotteryContext'
import { usePlaceSlip } from '@/hooks/usePlaceSlip'
import { tableSound } from '@/lib/audio'
import { formatUsdc } from '@/lib/utils'
import { DISCLAIMER } from '@/lib/config'
import { Button } from '@/components/ui/button'

function App() {
  const [walletOpen, setWalletOpen] = useState(false)
  const [faucetOpen, setFaucetOpen] = useState(false)
  const [floorOpen, setFloorOpen] = useState(false)

  return (
    <div className="relative min-h-svh">
      <Background />
      <TableAudio />
      <Header onOpenFloor={() => setFloorOpen(true)} />
      {isPoolLive() ? <DrawStage /> : <DrawCinematic />}
      <PersonalReveal />
      <main className="safe-bottom w-full px-4 pt-6 pb-8 sm:px-6 sm:pt-10 lg:px-8 xl:px-12">
        <Jackpot />
        <FirstVisitPath />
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
                <BuyBar
                  onNeedWallet={() => setWalletOpen(true)}
                  onNeedFaucet={() => setFaucetOpen(true)}
                />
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
      <p className="px-4 pt-3 pb-28 text-center font-mono text-[10px] text-mute lg:pb-4">{DISCLAIMER}</p>
      <MobileFloorDrawer open={floorOpen} onOpenChange={setFloorOpen} />
      <MobileDock
        onNeedWallet={() => setWalletOpen(true)}
        onNeedFaucet={() => setFaucetOpen(true)}
      />
      <WalletModal open={walletOpen} onOpenChange={setWalletOpen} />
      <GetCusdcModal open={faucetOpen} onOpenChange={setFaucetOpen} />
    </div>
  )
}

function MobileDock({
  onNeedWallet,
  onNeedFaucet,
}: {
  onNeedWallet: () => void
  onNeedFaucet: () => void
}) {
  const { selected, cost, multiplier } = useLottery()
  const slip = usePlaceSlip(onNeedWallet, onNeedFaucet)
  const { claimable, pending, claimPlayer, claiming } = slip.wallet
  const tickets = selected.length * multiplier
  const showClaim = claimable && slip.locked

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 border-t border-brass/20 bg-void p-3 lg:hidden"
      style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto flex max-w-lg items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-mute">
            {slip.entered
              ? 'Slip sealed this round'
              : selected.length === 0
                ? 'Pick up to five chips'
                : `${tickets} encrypted tickets`}
          </p>
          {claimable && (
            <p className="text-[10px] text-gold">{`${formatUsdc(pending ?? 0)} cUSDC in your vault`}</p>
          )}
          <p className="font-reel text-2xl leading-none">{formatUsdc(cost, 0)} cUSDC</p>
        </div>
        {showClaim ? (
          <Button
            variant="gold"
            className="h-12 min-w-[44%] px-4"
            disabled={claiming}
            onClick={() => {
              tableSound.unlock()
              void claimPlayer().catch(() => undefined)
            }}
          >
            {claiming ? '…' : 'Claim'}
          </Button>
        ) : (
          <Button
            variant="gold"
            className="h-12 min-w-[44%] px-4"
            disabled={slip.disabled}
            onClick={() => void slip.place()}
          >
            {slip.label}
          </Button>
        )}
      </div>
    </div>
  )
}

export default App
