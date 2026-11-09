import { CONTRACT_ADDRESS, CUSDC_ADDRESS, SEPOLIA, USDC_MOCK_ADDRESS } from './config'
import { CUSDC_ABI, RANDALL_ABI, USDC_MOCK_ABI } from './abi'

export { CONTRACT_ADDRESS, CUSDC_ADDRESS, SEPOLIA, USDC_MOCK_ADDRESS }

export const ZERO_HANDLE = `0x${'0'.repeat(64)}` as const

export function isChainConfigured() {
  return /^0x[a-fA-F0-9]{40}$/.test(CONTRACT_ADDRESS)
}

export function poolAddress(): `0x${string}` | undefined {
  return isChainConfigured() ? (CONTRACT_ADDRESS as `0x${string}`) : undefined
}

export function isHandleSet(handle: string | undefined | null): handle is `0x${string}` {
  return Boolean(handle && handle !== ZERO_HANDLE)
}

export const poolAbi = RANDALL_ABI
export const cusdcAbi = CUSDC_ABI
export const usdcMockAbi = USDC_MOCK_ABI
