import { useState } from 'react'
import { Coins } from 'lucide-react'
import { useAccount } from 'wagmi'
import { FAUCET_AMOUNT, SEPOLIA, CUSDC_ADDRESS } from '@/lib/config'
import { formatUsdc } from '@/lib/utils'
import { tableSound } from '@/lib/audio'
import { useGetCusdc } from '@/hooks/useGetCusdc'
import { useWalletPortfolio } from '@/hooks/useWalletPortfolio'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export function GetCusdcModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { isConnected } = useAccount()
  const wallet = useWalletPortfolio()
  const [amount, setAmount] = useState(String(FAUCET_AMOUNT))
  const { run, working, error } = useGetCusdc(() => wallet.refetchAll())
  const value = Math.max(0, Math.floor(Number(amount) || 0))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display tracking-[0.2em] text-gold uppercase">Get cUSDC</DialogTitle>
          <DialogDescription className="text-xs text-mute">
            Randall settles in Zama's confidential USDC (ERC-7984) on Sepolia. Mint test USDC, then wrap
            it 1:1 — once wrapped, your balance is an encrypted handle only you can decrypt.
          </DialogDescription>
        </DialogHeader>

        {!isConnected ? (
          <p className="text-sm text-mute">Connect a wallet first.</p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-brass/25 bg-black/30 p-3 font-mono text-xs">
              <div>
                <p className="text-mute">Test USDC</p>
                <p className="mt-1 text-ink">{formatUsdc(wallet.walletUsdc, 2)}</p>
              </div>
              <div>
                <p className="text-mute">cUSDC</p>
                <p className="mt-1 text-gold">
                  {wallet.cusdc == null ? '•••• sealed' : formatUsdc(wallet.cusdc, 2)}
                </p>
              </div>
            </div>

            <label className="block text-[11px] tracking-[0.2em] text-mute uppercase">
              Amount
              <input
                type="number"
                min={1}
                step={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-brass/30 bg-black/40 px-3 py-2 font-mono text-sm text-ink outline-none focus:border-gold/60"
              />
            </label>

            <div className="grid gap-2">
              <Button
                variant="gold"
                disabled={working || value === 0}
                onClick={() => {
                  tableSound.unlock()
                  void run({ mint: value, wrap: value }).catch(() => undefined)
                }}
              >
                {working ? 'Confirm in wallet…' : `Mint & wrap ${value} cUSDC`}
              </Button>
              {wallet.walletUsdc > 0 && (
                <Button
                  variant="outline"
                  disabled={working}
                  onClick={() => void run({ mint: 0, wrap: Math.floor(wallet.walletUsdc) }).catch(() => undefined)}
                >
                  Wrap my {formatUsdc(Math.floor(wallet.walletUsdc), 0)} test USDC
                </Button>
              )}
            </div>

            {error && <p className="text-xs text-ruby">{error}</p>}
            <p className="text-[10px] leading-relaxed text-mute">
              Three wallet steps: mint → approve → wrap. Needs Sepolia ETH for gas. Token:{' '}
              <a
                className="text-gold underline"
                href={`${SEPOLIA.explorer}/address/${CUSDC_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
              >
                {CUSDC_ADDRESS.slice(0, 8)}…
              </a>
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function GetCusdcHeaderButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Get cUSDC"
      title="Get cUSDC"
      className="analytics-header-btn"
      onClick={() => {
        tableSound.unlock()
        onClick()
      }}
    >
      <span className="analytics-glass-icon analytics-glass-icon-sm" aria-hidden>
        <span className="analytics-glass-icon-sheen" />
        <Coins className="analytics-glass-glyph" strokeWidth={1.6} />
      </span>
    </button>
  )
}
