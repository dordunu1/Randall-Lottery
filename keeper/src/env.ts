import { config as loadDotenv } from 'dotenv'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts'

const here = dirname(fileURLToPath(import.meta.url))
// Never override process.env — Railway / container secrets win over an empty mounted .env.
loadDotenv({ path: resolve(here, '../.env'), override: false })

export type KeeperConfig = {
  rpcUrl: string
  poolAddress: `0x${string}`
  keeperPrivateKey: `0x${string}`
  pollIntervalMs: number
  apiPort: number
  corsOrigin: string
  /** First block to scan for Entered logs (Randall deploy block). */
  deployBlock: bigint
  /** Slips per scoreBatch / creditBatch tx (contract caps at MAX_BATCH = 8). */
  batchSize: number
}

function normalizeHexKey(raw: string | undefined): `0x${string}` | undefined {
  if (!raw) return undefined
  let value = raw.trim()
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim()
  }
  if (/^[a-fA-F0-9]{64}$/.test(value)) value = `0x${value}`
  if (!/^0x[a-fA-F0-9]{64}$/.test(value)) return undefined
  return value as `0x${string}`
}

export function loadKeeperConfig(): KeeperConfig {
  const rpcUrl = process.env.RPC_URL?.trim() || 'https://ethereum-sepolia-rpc.publicnode.com'
  const poolAddress = process.env.POOL_ADDRESS?.trim() as `0x${string}` | undefined
  // Prefer KEEPER_PRIVATE_KEY; accept PRIVATE_KEY as alias (common when copying contracts/.env).
  const keeperPrivateKey = normalizeHexKey(
    process.env.KEEPER_PRIVATE_KEY || process.env.PRIVATE_KEY,
  )

  if (!poolAddress || !/^0x[a-fA-F0-9]{40}$/.test(poolAddress)) {
    throw new Error('POOL_ADDRESS must be set to the deployed Randall address')
  }
  if (!keeperPrivateKey) {
    throw new Error(
      'Set KEEPER_PRIVATE_KEY (or PRIVATE_KEY) to a 32-byte hex key, e.g. 0x + 64 hex chars',
    )
  }

  const pollIntervalMs = Number(process.env.POLL_INTERVAL_MS ?? '5000')
  // Railway injects PORT; local/dev can use API_PORT
  const apiPort = Number(process.env.PORT ?? process.env.API_PORT ?? '8787')
  const corsOrigin = process.env.CORS_ORIGIN?.trim() || '*'
  const deployBlockRaw = process.env.DEPLOY_BLOCK?.trim() || '0'
  const batchSize = Number(process.env.BATCH_SIZE ?? '8')

  return {
    rpcUrl,
    poolAddress,
    keeperPrivateKey,
    pollIntervalMs: Number.isFinite(pollIntervalMs) && pollIntervalMs >= 1000 ? pollIntervalMs : 5000,
    apiPort: Number.isFinite(apiPort) && apiPort > 0 ? apiPort : 8787,
    corsOrigin,
    deployBlock: /^\d+$/.test(deployBlockRaw) ? BigInt(deployBlockRaw) : 0n,
    batchSize: Number.isInteger(batchSize) && batchSize >= 1 && batchSize <= 8 ? batchSize : 8,
  }
}

export function loadKeeperAccount(config: KeeperConfig): PrivateKeyAccount {
  return privateKeyToAccount(config.keeperPrivateKey)
}
