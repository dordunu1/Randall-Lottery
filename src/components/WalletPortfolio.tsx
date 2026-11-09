import { LogOut, Pause, Play, Wallet } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { tableSound } from '@/lib/audio'
import { formatUsdc, shortenAddress } from '@/lib/utils'
import { useLottery } from '@/context/LotteryContext'
import { useWalletPortfolio } from '@/hooks/useWalletPortfolio'
import { useOpenWalletModal, useWalletSession } from '@/wallet/WalletProviders'
import { Button } from '@/components/ui/button'
import { GetCusdcModal } from '@/components/GetCusdcModal'
import { SealedValue } from '@/components/SealedValue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

function WalletPortfolio({ onNeedWallet }: { onNeedWallet?: () => void }) {
  const [open, setOpen] = useState(false)
  const { openWallet } = useOpenWalletModal()
  const { disconnect } = useLottery()
  const { disconnectAsync } = useWalletSession()
  const [getOpen, setGetOpen] = useState(false)
  const {
    address,
    isConnected,
    isHouse,
    poolConfigured,
    walletUsdc,
    cusdc,
    pending,
    winnings,
    houseVolume,
    houseFees,
    claimable,
    pendingLoading,
    winningsLoading,
    volumeAlreadyPublic,
    revealed,
    reveal,
    granting,
    decrypting,
    decryptError,
    paused,
    setPaused,
    pausing,
    claimPlayer,
    claimHouseFees,
    revealVolume,
    busy,
    txError,
    refetchAll,
  } = useWalletPortfolio()
  const sealed = (v: number | null, loading = revealed && decrypting) => (
    <SealedValue value={v} loading={loading} />
  )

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
          else openWallet()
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
          {claimable && (
            <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-ruby ring-2 ring-void" />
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
              Sepolia · confidential cUSDC (ERC-7984). Balances and winnings are FHE ciphertexts — one
              EIP-712 signature lets the Zama relayer decrypt them for you alone.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2 space-y-4">
            <Row label="Address" value={address ? shortenAddress(address) : '—'} mono />
            {isHouse && <Row label="Role" value="House / deployer" highlight />}
            {poolConfigured && <Row label="Contract" value={paused ? 'Frozen' : 'Live'} highlight={paused} />}

            {!revealed && (
              <Button variant="outline" className="w-full" disabled={granting} onClick={() => void reveal()}>
                {granting ? 'Sign the decrypt permit…' : 'Decrypt my balances'}
              </Button>
            )}
            {decryptError && <p className="text-xs text-ruby">{decryptError.message}</p>}

            <Row label="cUSDC" value={sealed(cusdc)} highlight={cusdc != null} />
            <Row label="Test USDC" value={`${formatUsdc(walletUsdc, 2)} USDC`} muted />
            <Row label="Unclaimed winnings" value={sealed(pending, pendingLoading)} highlight={(pending ?? 0) > 0} />
            <Row label="Lifetime winnings" value={sealed(winnings, winningsLoading)} muted />

            {isHouse && (
              <>
                <Row label="House fees · pending" value={sealed(houseFees)} highlight={(houseFees ?? 0) > 0} />
                <Row label="Total volume" value={sealed(houseVolume)} />
              </>
            )}

            {!poolConfigured && (
              <p className="text-xs text-mute">Set `VITE_CONTRACT_ADDRESS` after deploy to read on-chain balances.</p>
            )}

            <Button variant="outline" className="w-full" onClick={() => setGetOpen(true)}>
              Get cUSDC
            </Button>

            {claimable && poolConfigured && (
              <Button
                variant="gold"
                className="w-full"
                disabled={busy != null}
                onClick={() => void claimPlayer().catch(() => undefined)}
              >
                {busy === 'claim' ? 'Claiming…' : `Claim ${formatUsdc(pending ?? 0, 2)} cUSDC`}
              </Button>
            )}

            {isHouse && poolConfigured && (
              <>
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={busy != null || houseFees === 0}
                  onClick={() => void claimHouseFees().catch(() => undefined)}
                >
                  {busy === 'claimHouseFees' ? 'Claiming…' : 'Claim house fees'}
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={busy != null || volumeAlreadyPublic}
                  onClick={() => void revealVolume().catch(() => undefined)}
                >
                  {busy === 'revealVolume'
                    ? 'Publishing…'
                    : volumeAlreadyPublic
                      ? 'Volume already public'
                      : 'Make volume publicly decryptable'}
                </Button>
              </>
            )}
            {txError && <p className="text-xs text-ruby">{txError}</p>}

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
      <GetCusdcModal open={getOpen} onOpenChange={setGetOpen} />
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
  value: ReactNode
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
