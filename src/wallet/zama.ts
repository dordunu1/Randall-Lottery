import { createConfig } from '@zama-fhe/react-sdk/wagmi'
import { indexedDBStorage } from '@zama-fhe/sdk'
import { sepolia as fheSepolia, type FheChain } from '@zama-fhe/sdk/chains'
import { web } from '@zama-fhe/sdk/web'
import { RELAYER_URL, SEPOLIA } from '@/lib/config'
import { wagmiConfig } from '@/wallet/appkit'

/** Matches the SDK's default permit TTL so a permit and its keypair expire together. */
const TRANSPORT_KEY_PAIR_TTL_SECONDS = 2_592_000

const zamaSepolia = {
  ...fheSepolia,
  ...(RELAYER_URL ? { relayerUrl: RELAYER_URL } : {}),
  network: SEPOLIA.rpcUrl,
} as const satisfies FheChain

/** RelayerWeb (browser WASM workers) bound to the AppKit wagmi config. */
export const zamaConfig = createConfig({
  chains: [zamaSepolia],
  wagmiConfig,
  relayers: { [zamaSepolia.id]: web() },
  storage: indexedDBStorage,
  transportKeyPairTTL: TRANSPORT_KEY_PAIR_TTL_SECONDS,
})
