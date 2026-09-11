export const NUMBER_COUNT = 30
export const NUMBERS = Array.from({ length: NUMBER_COUNT }, (_, i) => i + 1)
export const MAX_PICKS = 5
export const TICKET_PRICE = 0.05
export const HOUSE_BPS = 1500
export const ROUND_SECONDS = 120
export const MAX_ENTRIES_PER_ROUND = 100
export const LOCK_MS = 1200
export const DRAW_SPIN_MS = 5600
export const RESULT_HOLD_MS = 11000
export const STARTING_BALANCE = 500
export const YOU = 'you'

export const MULTIPLIERS = [1, 2, 3, 5] as const
export type Multiplier = (typeof MULTIPLIERS)[number]

/** Polygon Amoy — Zama FHE host chain. Plain Circle test USDC pot; POL only for gas. */
export const POLYGON_AMOY = {
  chainId: 80002,
  name: 'Polygon Amoy',
  rpcUrl:
    (import.meta.env.VITE_RPC_URL as string | undefined)?.trim() ||
    'https://polygon-amoy-bor-rpc.publicnode.com',
  explorer: 'https://amoy.polygonscan.com',
  nativeCurrency: { name: 'POL', symbol: 'POL', decimals: 18 },
} as const

export const AMOY_USDC = '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582' as const
export const USDC_DECIMALS = 6
/** 0.05 USDC in base units (6 decimals) */
export const TICKET_PRICE_UNITS = 50_000

export const CONTRACT_ADDRESS = (import.meta.env.VITE_CONTRACT_ADDRESS as string | undefined) || ''
export const HOUSE_ADDRESS = (import.meta.env.VITE_HOUSE_ADDRESS as string | undefined) || ''
export const KEEPER_API_URL = (import.meta.env.VITE_KEEPER_API_URL as string | undefined) || ''
export const WALLETCONNECT_PROJECT_ID =
  (import.meta.env.VITE_WALLETCONNECT_PROJECT_ID as string | undefined)?.trim() || ''

export const APP_URL =
  (import.meta.env.VITE_APP_URL as string | undefined)?.trim() ||
  'https://dordunu1.github.io/slot-machine'

export function isWalletConnectConfigured() {
  return /^[a-f0-9]{32}$/i.test(WALLETCONNECT_PROJECT_ID)
}
