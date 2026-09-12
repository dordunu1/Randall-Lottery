import { createAppKit } from '@reown/appkit/react'
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi'
import type { AppKitNetwork } from '@reown/appkit/networks'
import {
  arbitrumSepolia,
  avalancheFuji,
  baseSepolia,
  polygonAmoy,
  sepolia,
} from '@reown/appkit/networks'
import {
  APP_URL,
  POLYGON_AMOY,
  WALLETCONNECT_PROJECT_ID,
  isWalletConnectConfigured,
} from '@/lib/config'

/** Reown Cloud project id — required for WalletConnect / QR / mobile wallets. */
export const projectId = isWalletConnectConfigured()
  ? WALLETCONNECT_PROJECT_ID
  : '00000000000000000000000000000000'

export const networks = [
  polygonAmoy,
  baseSepolia,
  avalancheFuji,
  sepolia,
  arbitrumSepolia,
] as [AppKitNetwork, ...AppKitNetwork[]]

const metadataUrl =
  (APP_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '') ||
  'http://localhost:5173'

export const metadata = {
  name: 'Randall',
  description: 'Encrypted number raffle. Plain USDC on Polygon Amoy.',
  url: metadataUrl,
  icons: [`${metadataUrl}/favicon.svg`],
}

const customRpcUrls = {
  [`eip155:${polygonAmoy.id}`]: [{ url: POLYGON_AMOY.rpcUrl }],
}

export const wagmiAdapter = new WagmiAdapter({
  projectId,
  networks,
  customRpcUrls,
  ssr: false,
})

createAppKit({
  adapters: [wagmiAdapter],
  networks,
  projectId,
  metadata,
  defaultNetwork: polygonAmoy,
  customRpcUrls,
  themeMode: 'dark',
  themeVariables: {
    // Accent only — color-mix also tints the full-screen overlay, so keep it off.
    '--apkt-accent': '#e0b35a',
    '--apkt-border-radius-master': '2px',
    '--apkt-font-family': 'Outfit, ui-sans-serif, system-ui, sans-serif',
  },
  features: {
    analytics: false,
    email: false,
    socials: false,
  },
})

export const wagmiConfig = wagmiAdapter.wagmiConfig
