import { tableSound } from '@/lib/audio'
import { formatUsdc, shortenAddress } from '@/lib/utils'
import { useLottery } from '@/context/LotteryContext'
import { useWalletPortfolio } from '@/hooks/useWalletPortfolio'
import { Button } from '@/components/ui/button'
import { useWalletSession } from '@/wallet/WalletProviders'

function HeaderSession({ onNeedWallet }: { onNeedWallet: () => void }) {
  const { disconnect } = useLottery()
  const { address, isConnected, disconnectAsync } = useWalletSession()
  const { walletUsdc } = useWalletPortfolio()

  // Wagmi is the source of truth — local lottery "wallet" can desync and fake a session.
  if (!isConnected || !address) {
    return (
      <Button
        size="sm"
        variant="gold"
        onClick={() => {
          tableSound.unlock()
          onNeedWallet()
        }}
      >
        Enter
      </Button>
    )
  }

  return (
    <WalletChip
      address={address}
      usdc={walletUsdc}
      onDisconnect={() => {
        tableSound.unlock()
        void disconnectAsync()
        disconnect()
      }}
    />
  )
}

function WalletChip({
  address,
  usdc,
  onDisconnect,
}: {
  address: string
  usdc: number
  onDisconnect: () => void
}) {
  return (
    <button
      type="button"
      title="Double-click to disconnect"
      onDoubleClick={onDisconnect}
      className="flex items-center gap-2 rounded-full border border-brass/30 bg-panel py-1.5 pr-2.5 pl-1.5 text-left sm:pr-3"
    >
      <span className="grid size-8 place-items-center rounded-full bg-gold/15 font-reel text-sm text-gold">
        $
      </span>
      <span>
        <span className="block font-mono text-xs text-ink">{formatUsdc(usdc, 2)} USDC</span>
        <span className="hidden font-mono text-[10px] text-mute sm:block">
          {shortenAddress(address)}
        </span>
      </span>
    </button>
  )
}

export { HeaderSession }
