import { useEffect, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { WagmiProvider, useAccount } from 'wagmi'
import { useAppKit, useDisconnect } from '@reown/appkit/react'
import { ZamaProvider } from '@zama-fhe/react-sdk'
import { useLottery } from '@/context/LotteryContext'
import { isWalletConnectConfigured } from '@/lib/config'
import { wagmiConfig } from '@/wallet/appkit'
import { zamaConfig } from '@/wallet/zama'

const queryClient = new QueryClient()

export function WalletProviders({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (!isWalletConnectConfigured()) {
      console.warn(
        '[Randall] Set VITE_WALLETCONNECT_PROJECT_ID in .env (Reown Cloud) for WalletConnect / mobile wallets. Injected wallets (MetaMask, Rabby) still work.',
      )
    }
  }, [])

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ZamaProvider config={zamaConfig}>{children}</ZamaProvider>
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
  const { disconnect } = useDisconnect()
  return {
    address,
    isConnected,
    disconnectAsync: async () => {
      await disconnect()
    },
  }
}

/** Open Reown AppKit connect / account modal. */
export function useOpenWalletModal() {
  const { open } = useAppKit()
  return {
    openWallet: () => {
      void open()
    },
  }
}
