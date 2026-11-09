/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_WALLETCONNECT_PROJECT_ID?: string
  readonly VITE_APP_URL?: string
  readonly VITE_RPC_URL?: string
  readonly VITE_CONTRACT_ADDRESS?: string
  readonly VITE_HOUSE_ADDRESS?: string
  readonly VITE_KEEPER_API_URL?: string
  readonly VITE_CUSDC_ADDRESS?: string
  readonly VITE_USDC_MOCK_ADDRESS?: string
  readonly VITE_RELAYER_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
