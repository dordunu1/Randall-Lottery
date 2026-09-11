import { ZamaSDK, memoryStorage } from '@zama-fhe/sdk'
import { createConfig } from '@zama-fhe/sdk/viem'
import { node, polygonAmoy, type FheChain } from '@zama-fhe/sdk/node'
import {
  createPublicClient,
  createWalletClient,
  http,
  type Hex,
  type PrivateKeyAccount,
} from 'viem'
import { polygonAmoy as viemPolygonAmoy } from 'viem/chains'

export type PublicDecryptResult = {
  winningNumber: number
  abiEncodedClearValue: Hex
  decryptionProof: Hex
}

let sdkPromise: Promise<ZamaSDK> | null = null

/** Node RelayerNode for permissionless public decrypt on Polygon Amoy testnet (no API key). */
export function getSdk(params: { rpcUrl: string; account: PrivateKeyAccount }): Promise<ZamaSDK> {
  if (!sdkPromise) {
    sdkPromise = (async () => {
      const publicClient = createPublicClient({
        chain: viemPolygonAmoy,
        transport: http(params.rpcUrl),
      })
      const walletClient = createWalletClient({
        account: params.account,
        chain: viemPolygonAmoy,
        transport: http(params.rpcUrl),
      })

      const chain = {
        ...polygonAmoy,
        network: params.rpcUrl,
      } as const satisfies FheChain

      const config = createConfig({
        chains: [chain],
        publicClient,
        walletClient,
        storage: memoryStorage,
        relayers: { [chain.id]: node() },
      })

      const sdk = new ZamaSDK(config)
      await sdk.relayer.fetchFheEncryptionKeyBytes()
      return sdk
    })()
  }
  return sdkPromise
}

export async function publicDecryptWinningHandle(
  sdk: ZamaSDK,
  handle: Hex,
  opts?: { attempts?: number; delayMs?: number },
): Promise<PublicDecryptResult> {
  const attempts = opts?.attempts ?? 12
  const delayMs = opts?.delayMs ?? 2_500
  let lastError: unknown

  for (let i = 0; i < attempts; i += 1) {
    try {
      const result = await sdk.decryption.decryptPublicValues([handle])
      const clearValues = result.clearValues as Record<string, bigint | number | string>
      const key = Object.keys(clearValues).find((k) => k.toLowerCase() === handle.toLowerCase())
      if (!key) throw new Error(`decryptPublicValues did not return cleartext for ${handle}`)

      const raw = clearValues[key]
      const winningNumber = typeof raw === 'bigint' ? Number(raw) : Number(raw)
      if (!Number.isInteger(winningNumber) || winningNumber < 1 || winningNumber > 30) {
        throw new Error(`Unexpected winning number: ${winningNumber}`)
      }

      return {
        winningNumber,
        abiEncodedClearValue: result.abiEncodedClearValues as Hex,
        decryptionProof: result.decryptionProof as Hex,
      }
    } catch (error) {
      lastError = error
      if (i < attempts - 1) await sleep(delayMs)
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`publicDecrypt failed after ${attempts} attempts`)
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}
