export const NUMBER_COUNT = 30
export const NUMBERS = Array.from({ length: NUMBER_COUNT }, (_, i) => i + 1)
export const MAX_PICKS = 5
export const TICKET_PRICE = 1
export const HOUSE_BPS = 1500
export const ROUND_SECONDS = 300
export const MAX_PLAYERS_PER_ROUND = 32
export const LOCK_MS = 1200
export const DRAW_SPIN_MS = 5600
export const RESULT_HOLD_MS = 11000
export const STARTING_BALANCE = 500
export const YOU = 'you'

export const MULTIPLIERS = [1, 2, 3, 5] as const
export type Multiplier = (typeof MULTIPLIERS)[number]

/** Ethereum Sepolia — Zama FHE host chain for Randall. */
export const SEPOLIA = {
  chainId: 11155111,
  name: 'Sepolia',
  rpcUrl:
    (import.meta.env.VITE_RPC_URL as string | undefined)?.trim() ||
    'https://ethereum-sepolia-rpc.publicnode.com',
  explorer: 'https://sepolia.etherscan.io',
} as const

/** Zama's official Sepolia cUSDCMock (ERC-7984, 6 decimals, wraps mock USDC 1:1). */
export const CUSDC_ADDRESS = ((import.meta.env.VITE_CUSDC_ADDRESS as string | undefined)?.trim() ||
  '0x7c5BF43B851c1dff1a4feE8dB225b87f2C223639') as `0x${string}`
/** Mock USDC behind cUSDC — public `mint` faucet. */
export const USDC_MOCK_ADDRESS = ((import.meta.env.VITE_USDC_MOCK_ADDRESS as string | undefined)?.trim() ||
  '0x9b5Cd13b8eFbB58Dc25A05CF411D8056058aDFfF') as `0x${string}`
export const USDC_DECIMALS = 6
/** 1 cUSDC in base units (6 decimals) */
export const TICKET_PRICE_UNITS = 1_000_000
/** Faucet mint per click (mock USDC). */
export const FAUCET_AMOUNT = 100

/** Zama relayer HTTP base. Empty = SDK Sepolia preset (CORS-enabled testnet relayer). */
export const RELAYER_URL = (import.meta.env.VITE_RELAYER_URL as string | undefined)?.trim() || ''

export const CONTRACT_ADDRESS = (import.meta.env.VITE_CONTRACT_ADDRESS as string | undefined) || ''
export const HOUSE_ADDRESS = (import.meta.env.VITE_HOUSE_ADDRESS as string | undefined) || ''
export const KEEPER_API_URL = (import.meta.env.VITE_KEEPER_API_URL as string | undefined) || ''
export const WALLETCONNECT_PROJECT_ID =
  (import.meta.env.VITE_WALLETCONNECT_PROJECT_ID as string | undefined)?.trim() || ''

export const APP_URL =
  (import.meta.env.VITE_APP_URL as string | undefined)?.trim() || ''

export function isWalletConnectConfigured() {
  return /^[a-f0-9]{32}$/i.test(WALLETCONNECT_PROJECT_ID)
}

export const DISCLAIMER = 'This project is not audited, endorsed or operated by Zama. Use at your own risk.'
