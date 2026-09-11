import { useMemo, useEffect, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ConnectKitProvider, getDefaultConfig } from 'connectkit'
import { WagmiProvider, createConfig, http, useAccount, useDisconnect } from 'wagmi'
import {
  arbitrumSepolia,
  avalancheFuji,
  baseSepolia,
  polygonAmoy,
  sepolia,
} from 'wagmi/chains'
import { useLottery } from '@/context/LotteryContext'
import {
  APP_URL,
  POLYGON_AMOY,
  WALLETCONNECT_PROJECT_ID,
  isWalletConnectConfigured,
} from '@/lib/config'
import { CCTP_SOURCES } from '@/lib/cctp'

const queryClient = new QueryClient()

function walletMetadata() {
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : APP_URL.replace(/\/$/, '')
  return {
    appUrl: origin,
    appIcon: `${origin}/favicon.svg`,
  }
}

function buildWagmiConfig() {
  const { appUrl, appIcon } = walletMetadata()
  const sourceTransports = Object.fromEntries(
    CCTP_SOURCES.map((s) => [s.chain.id, http()]),
  ) as Record<number, ReturnType<typeof http>>

  return createConfig(
    getDefaultConfig({
      chains: [polygonAmoy, baseSepolia, avalancheFuji, sepolia, arbitrumSepolia],
      transports: {
        [polygonAmoy.id]: http(POLYGON_AMOY.rpcUrl),
        ...sourceTransports,
      },
      walletConnectProjectId: isWalletConnectConfigured()
        ? WALLETCONNECT_PROJECT_ID
        : '00000000000000000000000000000000',
      appName: 'Randall',
      appDescription: 'Encrypted number raffle. Plain USDC on Polygon Amoy.',
      appUrl,
      appIcon,
    }),
  )
}

export function WalletProviders({ children }: { children: ReactNode }) {
  const wagmiConfig = useMemo(() => buildWagmiConfig(), [])

  useEffect(() => {
    if (!isWalletConnectConfigured()) {
      console.warn(
        '[Randall] Set VITE_WALLETCONNECT_PROJECT_ID in .env for WalletConnect / mobile wallets. Injected wallets (MetaMask, Rabby) still work.',
      )
    }
  }, [])

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ConnectKitProvider
          theme="midnight"
          mode="dark"
          options={{
            enforceSupportedChains: true,
            initialChainId: polygonAmoy.id,
            hideBalance: true,
            overlayBlur: 8,
          }}
          customTheme={{
            '--ck-font-family': 'Outfit, ui-sans-serif, system-ui, sans-serif',
            '--ck-border-radius': '16px',
            '--ck-accent-color': '#e0b35a',
            '--ck-accent-text-color': '#0c0a08',
            '--ck-body-background': '#17140f',
            '--ck-body-color': '#f4ebd8',
            '--ck-primary-button-background': '#e0b35a',
            '--ck-primary-button-color': '#0c0a08',
          }}
        >
          {children}
        </ConnectKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  )
}

export function WalletSync() {
  const { address, isConnected } = useAccount()
  const { connect, disconnect, wallet } = useLottery()

  useEffect(() => {
    if (isConnected && address) {
      if (!wallet.connected || wallet.address.toLowerCase() !== address.toLowerCase()) {
        connect(address, 'wallet')
      }
      return
    }
    if (wallet.source === 'wallet' && wallet.connected) disconnect()
  }, [address, isConnected, connect, disconnect, wallet.address, wallet.connected, wallet.source])

  return null
}

export function useWalletSession() {
  const { address, isConnected } = useAccount()
  const { disconnectAsync } = useDisconnect()
  return { address, isConnected, disconnectAsync }
}
