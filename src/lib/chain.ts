import { AMOY_USDC, CONTRACT_ADDRESS, POLYGON_AMOY, TICKET_PRICE_UNITS } from './config'
import { ERC20_ABI, RANDALL_POOL_ABI } from './abi'

export { AMOY_USDC, CONTRACT_ADDRESS, POLYGON_AMOY }

export function isChainConfigured() {
  return /^0x[a-fA-F0-9]{40}$/.test(CONTRACT_ADDRESS)
}

export function ticketCostUnits(picks: number, multiplier: number) {
  return BigInt(picks) * BigInt(multiplier) * BigInt(TICKET_PRICE_UNITS)
}

export const poolAbi = RANDALL_POOL_ABI
export const usdcAbi = ERC20_ABI
