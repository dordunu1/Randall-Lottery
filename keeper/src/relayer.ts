import { ZamaSDK, memoryStorage } from '@zama-fhe/sdk'
import { createConfig } from '@zama-fhe/sdk/viem'
import { node, sepolia, type FheChain } from '@zama-fhe/sdk/node'
import {
  createPublicClient,
  createWalletClient,
  http,
  type Hex,
  type PrivateKeyAccount,
} from 'viem'
import { sepolia as viemSepolia } from 'viem/chains'

export type PublicDecryptResult = {
  value: bigint
  abiEncodedClearValues: Hex
  decryptionProof: Hex
}

let sdkPromise: Promise<ZamaSDK> | null = null

/** Node RelayerNode for permissionless public decrypt on Sepolia (no API key on testnet). */
export function getSdk(params: { rpcUrl: string; account: PrivateKeyAccount }): Promise<ZamaSDK> {
  if (!sdkPromise) {
    sdkPromise = (async () => {
      const publicClient = createPublicClient({
        chain: viemSepolia,
        transport: http(params.rpcUrl),
      })
      const walletClient = createWalletClient({
        account: params.account,
        chain: viemSepolia,
        transport: http(params.rpcUrl),
      })

      const chain = {
        ...sepolia,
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

/** Public-decrypt one handle marked with `FHE.makePubliclyDecryptable`, with the KMS proof. */
export async function publicDecrypt(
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
      const clearValues = result.clearValues as Record<string, bigint | number | string | boolean>
      const key = Object.keys(clearValues).find((k) => k.toLowerCase() === handle.toLowerCase())
      if (!key) throw new Error(`decryptPublicValues did not return cleartext for ${handle}`)
      const raw = clearValues[key]
      const value = typeof raw === 'boolean' ? (raw ? 1n : 0n) : BigInt(raw as bigint | number | string)
      return {
        value,
        abiEncodedClearValues: result.abiEncodedClearValues as Hex,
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
