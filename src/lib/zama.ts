import { ZamaSDK, memoryStorage } from '@zama-fhe/sdk'
import { polygonAmoy } from '@zama-fhe/sdk/chains'
import { createConfig } from '@zama-fhe/sdk/viem'
import { web } from '@zama-fhe/sdk/web'
import type { PublicClient, WalletClient } from 'viem'

export type PublicDecryptBundle = {
  winningNumber: number
  abiEncodedClearValue: `0x${string}`
  decryptionProof: `0x${string}`
}

let browserSdkPromise: Promise<ZamaSDK> | null = null

/** Browser RelayerWeb — for optional in-app public decrypt (keeper normally runs on Node). */
export function getBrowserSdk(params: {
  publicClient: PublicClient
  walletClient: WalletClient
}): Promise<ZamaSDK> {
  if (!browserSdkPromise) {
    browserSdkPromise = (async () => {
      const chain = {
        ...polygonAmoy,
        network: params.publicClient.transport.url ?? polygonAmoy.network,
      }

      const config = createConfig({
        chains: [chain],
        publicClient: params.publicClient,
        walletClient: params.walletClient,
        storage: memoryStorage,
        relayers: { [chain.id]: web() },
      })

      const sdk = new ZamaSDK(config)
      await sdk.relayer.fetchFheEncryptionKeyBytes()
      return sdk
    })()
  }
  return browserSdkPromise
}

/**
 * Public-decrypt the encrypted winning handle after `draw()`.
 * Returns cleartext 1–30 plus the KMS proof bundle for `settle()`.
 */
export async function publicDecryptWinning(
  handle: `0x${string}`,
  sdk: ZamaSDK,
  opts?: { attempts?: number; delayMs?: number },
): Promise<PublicDecryptBundle> {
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
        throw new Error(`Unexpected winning number from relayer: ${winningNumber}`)
      }

      return {
        winningNumber,
        abiEncodedClearValue: result.abiEncodedClearValues as `0x${string}`,
        decryptionProof: result.decryptionProof as `0x${string}`,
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
