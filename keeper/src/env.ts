import { config as loadDotenv } from 'dotenv'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts'

const here = dirname(fileURLToPath(import.meta.url))
loadDotenv({ path: resolve(here, '../.env'), override: true })

export type KeeperConfig = {
  rpcUrl: string
  poolAddress: `0x${string}`
  keeperPrivateKey: `0x${string}`
  pollIntervalMs: number
  apiPort: number
  corsOrigin: string
}

export function loadKeeperConfig(): KeeperConfig {
  const rpcUrl = process.env.RPC_URL?.trim() || 'https://polygon-amoy-bor-rpc.publicnode.com'
  const poolAddress = process.env.POOL_ADDRESS?.trim() as `0x${string}` | undefined
  const keeperPrivateKey = process.env.KEEPER_PRIVATE_KEY?.trim() as `0x${string}` | undefined

  if (!poolAddress || !/^0x[a-fA-F0-9]{40}$/.test(poolAddress)) {
    throw new Error('POOL_ADDRESS must be set to the deployed RandallPool address')
  }
  if (!keeperPrivateKey || !/^0x[a-fA-F0-9]{64}$/.test(keeperPrivateKey)) {
    throw new Error('KEEPER_PRIVATE_KEY must be a 32-byte hex private key (0x…)')
  }

  const pollIntervalMs = Number(process.env.POLL_INTERVAL_MS ?? '5000')
  // Railway injects PORT; local/dev can use API_PORT
  const apiPort = Number(process.env.PORT ?? process.env.API_PORT ?? '8787')
  const corsOrigin = process.env.CORS_ORIGIN?.trim() || '*'

  return {
    rpcUrl,
    poolAddress,
    keeperPrivateKey,
    pollIntervalMs: Number.isFinite(pollIntervalMs) && pollIntervalMs >= 1000 ? pollIntervalMs : 5000,
    apiPort: Number.isFinite(apiPort) && apiPort > 0 ? apiPort : 8787,
    corsOrigin,
  }
}

export function loadKeeperAccount(config: KeeperConfig): PrivateKeyAccount {
  return privateKeyToAccount(config.keeperPrivateKey)
}
