import { LogOut, Pause, Play, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useModal } from 'connectkit'
import { tableSound } from '@/lib/audio'
import { formatUsdc, shortenAddress } from '@/lib/utils'
import { useLottery } from '@/context/LotteryContext'
import { useWalletPortfolio } from '@/hooks/useWalletPortfolio'
import { useWalletSession } from '@/wallet/WalletProviders'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

function WalletPortfolio({ onNeedWallet }: { onNeedWallet?: () => void }) {
  const [open, setOpen] = useState(false)
  const { setOpen: openConnectKit } = useModal()
  const { disconnect } = useLottery()
  const { disconnectAsync } = useWalletSession()
  const {
    address,
    isConnected,
    isHouse,
    poolConfigured,
    walletUsdc,
    pendingClaim,
    playerPending,
    houseFeePending,
    houseFeesAllTime,
    houseWithdrawn,
    claimIsHouseFees,
    lifetimeDeposited,
    paused,
    setPaused,
    pausing,
    claim,
    claiming,
    refetchAll,
  } = useWalletPortfolio()

  useEffect(() => {
    if (!open || !isConnected) return
    refetchAll()
  }, [open, isConnected, refetchAll])

  async function handleDisconnect() {
    tableSound.unlock()
    setOpen(false)
    try {
      await disconnectAsync()
    } catch {
      // still clear local session if the wallet RPC rejects
    }
    disconnect()
  }

  if (!isConnected) {
    return (
      <Button
        size="sm"
        variant="gold"
        onClick={() => {
          if (onNeedWallet) onNeedWallet()
          else openConnectKit(true)
        }}
      >
        Enter
      </Button>
    )
  }

  return (
    <>
      <div className="flex items-center gap-0.5 sm:gap-1">
        <button
          type="button"
          aria-label="Wallet portfolio"
          title={isHouse ? 'House treasury wallet' : 'Wallet & winnings'}
          onClick={() => setOpen(true)}
          className="relative grid size-10 place-items-center rounded-full border border-brass/30 bg-panel text-gold hover:border-gold/50"
        >
          <Wallet className="size-4" />
          {pendingClaim > 0 && (
            <span
              className={`absolute -top-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-void ${
                isHouse ? 'bg-brass' : 'bg-ruby'
              }`}
            />
          )}
        </button>
        <button
          type="button"
          aria-label="Disconnect wallet"
          title="Disconnect"
          onClick={() => void handleDisconnect()}
          className="grid size-9 place-items-center rounded-full border border-brass/20 text-mute hover:border-ruby/40 hover:text-ruby sm:size-10"
        >
          <LogOut className="size-3.5 sm:size-4" />
        </button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{isHouse ? 'House treasury' : 'Your wallet'}</DialogTitle>
            <DialogDescription>
              {isHouse
                ? 'House fees use a separate on-chain bucket from player winnings. claimHouseFees() vs claim().'
                : 'Polygon Amoy · plain test USDC. Player winnings stay in the pool until you claim.'}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2 space-y-4">
            <Row label="Address" value={address ? shortenAddress(address) : '—'} mono />
            {isHouse && <Row label="Role" value="House / deployer" highlight />}
            {poolConfigured && (
              <Row
                label="Contract"
                value={paused ? 'Frozen' : 'Live'}
                highlight={paused}
              />
            )}

            <Row label="Wallet USDC" value={`${formatUsdc(walletUsdc, 2)} USDC`} />

            {isHouse ? (
              <>
                <Row
                  label="House fees · all time"
                  value={`${formatUsdc(houseFeesAllTime, 2)} USDC`}
                />
                <Row
                  label="House fees · pending"
                  value={`${formatUsdc(houseFeePending, 2)} USDC`}
                  highlight={houseFeePending > 0}
                />
                <Row
                  label="House fees · withdrawn"
                  value={`${formatUsdc(houseWithdrawn, 2)} USDC`}
                  muted
                />
                {playerPending > 0 && (
                  <Row
                    label="Player winnings (this wallet)"
                    value={`${formatUsdc(playerPending, 2)} USDC`}
                    highlight
                  />
                )}
              </>
            ) : (
              <Row
                label="Claimable winnings"
                value={`${formatUsdc(pendingClaim, 2)} USDC`}
                highlight={pendingClaim > 0}
              />
            )}

            {poolConfigured && (
              <Row
                label={isHouse ? 'Lifetime staked (as player)' : 'Lifetime staked'}
                value={`${formatUsdc(lifetimeDeposited, 2)} USDC`}
                muted
              />
            )}

            {!poolConfigured && (
              <p className="text-xs text-mute">
                Set `VITE_CONTRACT_ADDRESS` after deploy to read on-chain balances.
              </p>
            )}

            {pendingClaim > 0 && poolConfigured && (
              <Button variant="gold" className="w-full" disabled={claiming} onClick={() => claim()}>
                {claiming
                  ? 'Claiming…'
                  : claimIsHouseFees
                    ? `Claim house fees · ${formatUsdc(houseFeePending, 2)} USDC`
                    : `Claim ${formatUsdc(pendingClaim, 2)} USDC`}
              </Button>
            )}

            {isHouse && poolConfigured && (
              <Button
                variant={paused ? 'gold' : 'danger'}
                className="w-full gap-2"
                disabled={pausing}
                onClick={() => {
                  tableSound.unlock()
                  setPaused(!paused)
                }}
              >
                {pausing ? (
                  'Updating…'
                ) : paused ? (
                  <>
                    <Play className="size-4" />
                    Resume contract
                  </>
                ) : (
                  <>
                    <Pause className="size-4" />
                    Pause contract
                  </>
                )}
              </Button>
            )}

            <Button
              variant="outline"
              className="w-full gap-2"
              onClick={() => void handleDisconnect()}
            >
              <LogOut className="size-4" />
              Disconnect
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function Row({
  label,
  value,
  mono,
  highlight,
  muted,
}: {
  label: string
  value: string
  mono?: boolean
  highlight?: boolean
  muted?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs tracking-wide text-mute uppercase">{label}</span>
      <span
        className={`text-sm ${mono ? 'font-mono' : ''} ${highlight ? 'text-gold' : muted ? 'text-mute' : 'text-ink'}`}
      >
        {value}
      </span>
    </div>
  )
}

export { WalletPortfolio }
