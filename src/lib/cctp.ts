import {
  arbitrumSepolia,
  avalancheFuji,
  baseSepolia,
  polygonAmoy,
  sepolia,
  type Chain,
} from 'viem/chains'
import { AMOY_USDC } from '@/lib/config'

/** Circle Iris (CCTP) sandbox API — testnets */
export const CCTP_IRIS_SANDBOX = 'https://iris-api-sandbox.circle.com'

/** Shared TokenMessengerV2 on all CCTP V2 EVM testnets */
export const TOKEN_MESSENGER_V2 =
  '0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA' as const

/**
 * Version-0 Forwarding Service hook:
 * magic `cctp-forward` + version 0 + empty Circle payload length.
 * Circle then attests and mints on the destination for the user.
 */
export const CCTP_FORWARD_HOOK_DATA =
  '0x636374702d666f72776172640000000000000000000000000000000000000000' as const

export type CctpChainId =
  | 'polygon-amoy'
  | 'base-sepolia'
  | 'avalanche-fuji'
  | 'eth-sepolia'
  | 'arb-sepolia'

export type CctpChain = {
  id: CctpChainId
  label: string
  short: string
  domain: number
  chain: Chain
  usdc: `0x${string}`
  explorerTx: (hash: string) => string
}

/** All CCTP V2 testnets we expose in the bridge UI (bidirectional). */
export const CCTP_CHAINS: CctpChain[] = [
  {
    id: 'polygon-amoy',
    label: 'Polygon Amoy',
    short: 'Amoy',
    domain: 7,
    chain: polygonAmoy,
    usdc: AMOY_USDC,
    explorerTx: (h) => `https://amoy.polygonscan.com/tx/${h}`,
  },
  {
    id: 'base-sepolia',
    label: 'Base Sepolia',
    short: 'Base',
    domain: 6,
    chain: baseSepolia,
    usdc: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    explorerTx: (h) => `https://sepolia.basescan.org/tx/${h}`,
  },
  {
    id: 'avalanche-fuji',
    label: 'Avalanche Fuji',
    short: 'Avalanche',
    domain: 1,
    chain: avalancheFuji,
    usdc: '0x5425890298aed601595a70AB815c96711a31Bc65',
    explorerTx: (h) => `https://testnet.snowtrace.io/tx/${h}`,
  },
  {
    id: 'eth-sepolia',
    label: 'Ethereum Sepolia',
    short: 'Ethereum',
    domain: 0,
    chain: sepolia,
    usdc: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
    explorerTx: (h) => `https://sepolia.etherscan.io/tx/${h}`,
  },
  {
    id: 'arb-sepolia',
    label: 'Arbitrum Sepolia',
    short: 'Arbitrum',
    domain: 3,
    chain: arbitrumSepolia,
    usdc: '0x75faf115ebaba5f74c1828998792725d37aeb54e',
    explorerTx: (h) => `https://sepolia.arbiscan.io/tx/${h}`,
  },
]

/** @deprecated alias — remote sources only (excludes Amoy) */
export const CCTP_SOURCES = CCTP_CHAINS.filter((c) => c.id !== 'polygon-amoy')

export const tokenMessengerV2Abi = [
  {
    type: 'function',
    name: 'depositForBurnWithHook',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'amount', type: 'uint256' },
      { name: 'destinationDomain', type: 'uint32' },
      { name: 'mintRecipient', type: 'bytes32' },
      { name: 'burnToken', type: 'address' },
      { name: 'destinationCaller', type: 'bytes32' },
      { name: 'maxFee', type: 'uint256' },
      { name: 'minFinalityThreshold', type: 'uint32' },
      { name: 'hookData', type: 'bytes' },
    ],
    outputs: [],
  },
] as const

export type CctpFeeTier = {
  finalityThreshold: number
  minimumFee: number
  forwardFee: { low: number; med: number; high: number }
}

export type CctpQuote = {
  transferAmount: bigint
  forwardFee: bigint
  protocolFee: bigint
  maxFee: bigint
  totalBurn: bigint
  finalityThreshold: number
  tiers: CctpFeeTier
}

export function getCctpChain(id: CctpChainId) {
  const row = CCTP_CHAINS.find((s) => s.id === id)
  if (!row) throw new Error(`Unknown CCTP chain ${id}`)
  return row
}

export async function fetchCctpForwardFees(
  sourceDomain: number,
  destDomain: number,
): Promise<CctpFeeTier[]> {
  const url = `${CCTP_IRIS_SANDBOX}/v2/burn/USDC/fees/${sourceDomain}/${destDomain}?forward=true`
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`CCTP fee quote failed (${res.status})`)
  const json = (await res.json()) as CctpFeeTier[]
  if (!Array.isArray(json) || json.length === 0) {
    throw new Error('CCTP fee quote empty')
  }
  return json
}

/** Prefer Fast (1000) when quoted; otherwise Standard (2000). */
export function pickFeeTier(tiers: CctpFeeTier[]): CctpFeeTier {
  return tiers.find((t) => t.finalityThreshold === 1000) ?? tiers[0]!
}

/**
 * Recipient should receive `transferAmount` USDC on the destination.
 * Burn = transfer + protocol bps + forwarding gas fee (med).
 */
export function buildCctpQuote(transferAmount: bigint, tiers: CctpFeeTier[]): CctpQuote {
  const picked = pickFeeTier(tiers)
  const forwardFee = BigInt(picked.forwardFee.med)
  const protocolFee =
    (transferAmount * BigInt(Math.round(picked.minimumFee * 100))) / 1_000_000n
  const maxFee = forwardFee + protocolFee
  return {
    transferAmount,
    forwardFee,
    protocolFee,
    maxFee,
    totalBurn: transferAmount + maxFee,
    finalityThreshold: picked.finalityThreshold,
    tiers: picked,
  }
}

export type CctpMessageStatus = {
  forwardTxHash?: string
  status?: string
  attestation?: string
}

export async function fetchCctpMessageByTx(
  sourceDomain: number,
  txHash: string,
): Promise<CctpMessageStatus | null> {
  const url = `${CCTP_IRIS_SANDBOX}/v2/messages/${sourceDomain}?transactionHash=${txHash}`
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!res.ok) return null
  const data = (await res.json()) as { messages?: CctpMessageStatus[] }
  return data.messages?.[0] ?? null
}
