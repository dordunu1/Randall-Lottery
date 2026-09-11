import { useEffect, useId, useRef, useState } from 'react'
import { ArrowDownUp, ArrowLeftRight, ChevronDown, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { formatUnits } from 'viem'
import { formatUsdc } from '@/lib/utils'
import { USDC_DECIMALS } from '@/lib/config'
import { useCctpBridge } from '@/hooks/useCctpBridge'
import { tableSound } from '@/lib/audio'
import { Button } from '@/components/ui/button'
import type { CctpChain, CctpChainId } from '@/lib/cctp'

export function BridgeModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const bridge = useCctpBridge(open)
  const fromSelectId = useId()
  const toSelectId = useId()
  const [openMenu, setOpenMenu] = useState<'from' | 'to' | null>(null)

  useEffect(() => {
    if (!open) setOpenMenu(null)
  }, [open])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="analytics-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => onOpenChange(false)}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Bridge USDC"
            className="bridge-panel"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-xs tracking-[0.34em] text-gold uppercase sm:text-[13px]">
                  Bridge USDC
                </p>
                <p className="mt-1.5 max-w-lg text-sm text-ink/85">
                  Circle CCTP Forwarding — burn on the top chain, Circle mints on the bottom.
                  In or out of Polygon Amoy.
                </p>
              </div>
              <button
                type="button"
                className="grid size-10 shrink-0 place-items-center rounded-full border border-brass/30 text-mute hover:text-gold"
                aria-label="Close bridge"
                onClick={() => onOpenChange(false)}
              >
                <X className="size-4" />
              </button>
            </div>

            {!bridge.isConnected && (
              <p className="mt-5 font-mono text-[11px] text-mute">
                Connect a wallet, then choose From / To and the amount to receive.
              </p>
            )}

            <div className="bridge-route mt-5">
              {/* FROM */}
              <div className={`bridge-leg ${openMenu === 'from' ? 'is-menu-open' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={fromSelectId}
                    className="font-mono text-[10px] tracking-[0.18em] text-mute uppercase"
                  >
                    You send from
                  </label>
                  <span className="font-mono text-[10px] text-mute">
                    Bal {formatUsdc(bridge.fromBalance, 2)} USDC
                  </span>
                </div>
                <div className="mt-2 flex items-end gap-3">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={bridge.amountInput}
                    onChange={(e) => {
                      bridge.setAmountInput(e.target.value)
                      if (bridge.phase === 'done' || bridge.phase === 'error') bridge.reset()
                    }}
                    className="min-w-0 flex-1 bg-transparent font-reel text-3xl text-gold outline-none placeholder:text-mute/40"
                    placeholder="0.00"
                  />
                  <ChainSelect
                    id={fromSelectId}
                    chains={bridge.chains}
                    value={bridge.fromId}
                    exclude={bridge.toId}
                    placement="down"
                    open={openMenu === 'from'}
                    onOpenChange={(next) => setOpenMenu(next ? 'from' : null)}
                    onChange={(id) => {
                      tableSound.unlock()
                      bridge.setFromChain(id)
                    }}
                  />
                </div>
              </div>

              {/* FLIP */}
              <div className={`bridge-flip-wrap ${openMenu ? 'is-dimmed' : ''}`}>
                <button
                  type="button"
                  aria-label="Flip bridge direction"
                  title="Flip chains"
                  className="bridge-flip"
                  onClick={() => {
                    tableSound.unlock()
                    bridge.flip()
                  }}
                >
                  <ArrowDownUp className="size-4" strokeWidth={2} />
                </button>
              </div>

              {/* TO */}
              <div className={`bridge-leg ${openMenu === 'to' ? 'is-menu-open' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={toSelectId}
                    className="font-mono text-[10px] tracking-[0.18em] text-mute uppercase"
                  >
                    You receive on
                  </label>
                  <span className="font-mono text-[10px] text-gold">
                    {bridge.amountInput || '—'} USDC
                  </span>
                </div>
                <div className="mt-2 flex items-end gap-3">
                  <p className="min-w-0 flex-1 font-reel text-3xl text-ink/90">
                    {bridge.amountInput || '0.00'}
                  </p>
                  <ChainSelect
                    id={toSelectId}
                    chains={bridge.chains}
                    value={bridge.toId}
                    exclude={bridge.fromId}
                    placement="up"
                    open={openMenu === 'to'}
                    onOpenChange={(next) => setOpenMenu(next ? 'to' : null)}
                    onChange={(id) => {
                      tableSound.unlock()
                      bridge.setToChain(id)
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-2 rounded-2xl border border-brass/20 bg-panel/60 px-4 py-3 font-mono text-[11px] sm:grid-cols-2">
              <Row
                label="Forward fee"
                value={
                  bridge.quote
                    ? `${formatUsdc(Number(formatUnits(bridge.quote.forwardFee, USDC_DECIMALS)), 4)} USDC`
                    : '—'
                }
              />
              <Row
                label="Protocol fee"
                value={
                  bridge.quote
                    ? `${formatUsdc(Number(formatUnits(bridge.quote.protocolFee, USDC_DECIMALS)), 4)} USDC`
                    : '—'
                }
              />
              <Row
                label={`Burn on ${bridge.from.short}`}
                value={
                  bridge.quote
                    ? `${formatUsdc(Number(formatUnits(bridge.quote.totalBurn, USDC_DECIMALS)), 4)} USDC`
                    : '—'
                }
                highlight
              />
              <Row
                label={`Receive on ${bridge.to.short}`}
                value={`${bridge.amountInput || '—'} USDC`}
                highlight
              />
            </div>

            {bridge.quoteError && (
              <p className="mt-3 font-mono text-[11px] text-ruby">{bridge.quoteError}</p>
            )}
            {bridge.error && <p className="mt-3 font-mono text-[11px] text-ruby">{bridge.error}</p>}

            {bridge.phase === 'forwarding' && (
              <p className="mt-3 font-mono text-[11px] text-gold">
                Burn confirmed — Circle is minting on {bridge.to.short}…
              </p>
            )}
            {bridge.phase === 'done' && (
              <div className="mt-3 space-y-1 font-mono text-[11px] text-ink/85">
                <p className="text-gold">Bridge complete.</p>
                {bridge.burnTx && (
                  <a
                    className="block truncate text-mute underline-offset-2 hover:text-gold hover:underline"
                    href={bridge.from.explorerTx(bridge.burnTx)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Burn · {bridge.burnTx.slice(0, 10)}…
                  </a>
                )}
                {bridge.mintTx ? (
                  <a
                    className="block truncate text-mute underline-offset-2 hover:text-gold hover:underline"
                    href={bridge.to.explorerTx(bridge.mintTx)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Mint · {bridge.mintTx.slice(0, 10)}…
                  </a>
                ) : (
                  <p className="text-mute">
                    Mint may still be finalizing — check {bridge.to.short} USDC shortly.
                  </p>
                )}
              </div>
            )}

            <Button
              variant="gold"
              className="mt-4 h-12 w-full"
              disabled={
                !bridge.isConnected ||
                !bridge.quote ||
                bridge.busy ||
                bridge.sameChain ||
                bridge.transferAmount <= 0n ||
                bridge.phase === 'done'
              }
              onClick={() => {
                tableSound.unlock()
                void bridge.bridge()
              }}
            >
              {bridge.phase === 'switching'
                ? `Switch to ${bridge.from.short}…`
                : bridge.phase === 'approving'
                  ? 'Approve USDC (once)…'
                  : bridge.phase === 'burning'
                    ? 'Burn + forward…'
                    : bridge.phase === 'forwarding'
                      ? `Minting on ${bridge.to.short}…`
                      : bridge.phase === 'quoting'
                        ? 'Fetching fees…'
                        : bridge.phase === 'done'
                          ? 'Done'
                          : `Bridge ${bridge.from.short} → ${bridge.to.short}`}
            </Button>

            <p className="mt-3 font-mono text-[10px] leading-relaxed text-mute">
              Flip the arrow to reverse direction. First burn on a chain may need a one-time USDC
              approve; Circle Forwarding handles attestation and the destination mint.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function ChainSelect({
  id,
  chains,
  value,
  exclude,
  placement = 'down',
  open,
  onOpenChange,
  onChange,
}: {
  id: string
  chains: CctpChain[]
  value: CctpChainId
  exclude: CctpChainId
  placement?: 'up' | 'down'
  open: boolean
  onOpenChange: (open: boolean) => void
  onChange: (id: CctpChainId) => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const selected = chains.find((c) => c.id === value)
  const options = chains.filter((c) => c.id !== exclude)

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) onOpenChange(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onOpenChange(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onOpenChange])

  return (
    <div className={`bridge-chain-select ${open ? 'is-open' : ''}`} ref={rootRef}>
      <button
        type="button"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select chain"
        className="bridge-chain-trigger"
        onClick={() => onOpenChange(!open)}
      >
        <span className="truncate font-mono text-[11px] text-gold">{selected?.short ?? '—'}</span>
        <ChevronDown
          className={`size-3.5 shrink-0 text-mute transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <ul
          className={`bridge-chain-menu ${placement === 'up' ? 'is-up' : 'is-down'}`}
          role="listbox"
          aria-labelledby={id}
        >
          {options.map((c) => {
            const active = c.id === value
            return (
              <li key={c.id} role="option" aria-selected={active}>
                <button
                  type="button"
                  className={`bridge-chain-option ${active ? 'is-active' : ''}`}
                  onClick={() => {
                    onChange(c.id)
                    onOpenChange(false)
                  }}
                >
                  <span className="font-mono text-[12px] text-gold">{c.short}</span>
                  <span className="truncate font-mono text-[10px] text-mute">{c.label}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function Row({
  label,
  value,
  highlight,
}: {
  label: string
  value: string
  highlight?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-mute">{label}</span>
      <span className={highlight ? 'text-gold' : 'text-ink/85'}>{value}</span>
    </div>
  )
}

export function BridgeHeaderButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Bridge USDC"
      title="Bridge USDC"
      className="analytics-header-btn"
      onClick={() => {
        tableSound.unlock()
        onClick()
      }}
    >
      <span className="analytics-glass-icon analytics-glass-icon-sm" aria-hidden>
        <span className="analytics-glass-icon-sheen" />
        <ArrowLeftRight className="analytics-glass-glyph" strokeWidth={1.6} />
      </span>
    </button>
  )
}
