import { tableSound } from '@/lib/audio'
import { isWalletConnectConfigured } from '@/lib/config'
import { useOpenWalletModal } from '@/wallet/WalletProviders'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

function WalletModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { openWallet } = useOpenWalletModal()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enter the table</DialogTitle>
          <DialogDescription>
            Connect on Ethereum Sepolia with MetaMask, Rabby, or WalletConnect via Reown AppKit.
            Stakes are encrypted cUSDC (ERC-7984) — nobody else can read your balance.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-2">
          {!isWalletConnectConfigured() && (
            <p className="rounded-lg border border-brass/20 bg-panel px-3 py-2 text-xs text-mute">
              Injected wallets work now. For mobile / QR wallets, add{' '}
              <code className="text-ink">VITE_WALLETCONNECT_PROJECT_ID</code> from{' '}
              <a
                href="https://dashboard.reown.com"
                target="_blank"
                rel="noreferrer"
                className="text-gold underline"
              >
                dashboard.reown.com
              </a>
              .
            </p>
          )}
          <Button
            variant="gold"
            className="w-full"
            onClick={() => {
              tableSound.unlock()
              onOpenChange(false)
              openWallet()
            }}
          >
            Connect wallet
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export { WalletModal }
