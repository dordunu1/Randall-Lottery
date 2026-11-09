import { createAppKit } from '@reown/appkit/react'
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi'
import type { AppKitNetwork } from '@reown/appkit/networks'
import { sepolia } from '@reown/appkit/networks'
import { APP_URL, SEPOLIA, WALLETCONNECT_PROJECT_ID, isWalletConnectConfigured } from '@/lib/config'

/** Reown Cloud project id — required for WalletConnect / QR / mobile wallets. */
export const projectId = isWalletConnectConfigured()
  ? WALLETCONNECT_PROJECT_ID
  : '00000000000000000000000000000000'

export const networks = [sepolia] as [AppKitNetwork, ...AppKitNetwork[]]

const metadataUrl =
  (APP_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '') ||
  'http://localhost:5173'

export const metadata = {
  name: 'Randall',
  description: 'The encrypted number lottery. Sealed picks and winners, cUSDC on Sepolia.',
  url: metadataUrl,
  icons: [`${metadataUrl}/favicon.svg`],
}

const customRpcUrls = {
  [`eip155:${sepolia.id}`]: [{ url: SEPOLIA.rpcUrl }],
}

export const wagmiAdapter = new WagmiAdapter({
  projectId,
  networks,
  customRpcUrls,
  ssr: false,
})

// Visitors from the old Polygon Amoy build keep `eip155:80002` cached, which makes AppKit
// pop "Switch network" on load even with no wallet connected.
if (typeof window !== 'undefined') {
  try {
    const key = '@appkit/active_caip_network_id'
    const cached = window.localStorage.getItem(key)
    if (cached && cached !== `eip155:${sepolia.id}`) window.localStorage.removeItem(key)
  } catch {
    // storage blocked
  }
}

createAppKit({
  adapters: [wagmiAdapter],
  networks,
  projectId,
  metadata,
  defaultNetwork: sepolia,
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
