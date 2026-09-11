/**
 * House-only: update roundDuration for newly opened rounds.
 *
 *   POOL_ADDRESS=0x… ROUND_DURATION_SECONDS=600 npm run set:duration
 */
import { ethers, network } from 'hardhat'

const ABI = [
  'function house() view returns (address)',
  'function roundDuration() view returns (uint64)',
  'function setRoundDuration(uint64 next)',
] as const

async function main() {
  if (network.name !== 'polygonAmoy') {
    throw new Error('Run with: npm run set:duration')
  }

  const poolAddr = process.env.POOL_ADDRESS?.trim()
  const seconds = Number(process.env.ROUND_DURATION_SECONDS)
  if (!poolAddr || !/^0x[a-fA-F0-9]{40}$/.test(poolAddr)) {
    throw new Error('Set POOL_ADDRESS to the deployed RandallPool')
  }
  if (!Number.isSafeInteger(seconds) || seconds <= 0) {
    throw new Error('Set ROUND_DURATION_SECONDS to a positive integer (60 … 604800)')
  }

  const [signer] = await ethers.getSigners()
  if (!signer) throw new Error('No signer. Set PRIVATE_KEY in contracts/.env')

  const pool = new ethers.Contract(poolAddr, ABI, signer)
  const house: string = await pool.house()
  if (house.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(`Signer ${signer.address} is not house ${house}`)
  }

  const before: bigint = await pool.roundDuration()
  console.log(`Pool ${poolAddr}`)
  console.log(`Current duration: ${before}s`)
  console.log(`Setting duration: ${seconds}s (${Math.round(seconds / 60)} min)`)

  const tx = await pool.setRoundDuration(seconds)
  console.log(`tx: ${tx.hash}`)
  await tx.wait()

  const after: bigint = await pool.roundDuration()
  console.log(`Updated duration: ${after}s (applies to the next opened round)`)
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
