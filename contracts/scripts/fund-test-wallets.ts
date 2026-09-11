import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ethers, network } from 'hardhat'

type BotFile = {
  wallets: { index: number; address: string; privateKey: string }[]
}

const DEFAULT_USDC = '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582'

const ERC20_ABI = [
  'function balanceOf(address) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
]

/**
 * Fund bot wallets with Amoy POL (gas) + Circle test USDC (stakes).
 *
 * Env:
 *   FUND_POL_EACH=0.2     — native POL for gas (default 0.2)
 *   FUND_USDC_EACH=5      — test USDC for tickets (default 5)
 *   USDC_ADDRESS=0x41E9…  — Circle Amoy USDC
 *
 * Usage: npm run fund:bots
 */

async function main() {
  if (network.name !== 'polygonAmoy') {
    throw new Error('Run with: npx hardhat run scripts/fund-test-wallets.ts --network polygonAmoy')
  }

  const [funder] = await ethers.getSigners()
  if (!funder) throw new Error('No funder. Set PRIVATE_KEY in contracts/.env')

  const polEach = process.env.FUND_POL_EACH?.trim() || '0.2'
  const usdcEach = process.env.FUND_USDC_EACH?.trim() || '5'
  const polAmount = ethers.parseEther(polEach)
  const usdcAddress = (process.env.USDC_ADDRESS?.trim() || DEFAULT_USDC) as `0x${string}`

  const filePath = resolve(__dirname, '..', 'test-wallets', 'amoy-bots.json')
  const file = JSON.parse(readFileSync(filePath, 'utf8')) as BotFile
  if (!file.wallets?.length) throw new Error(`No wallets in ${filePath}. Run npm run gen:bots first.`)

  const usdc = new ethers.Contract(usdcAddress, ERC20_ABI, funder)
  const decimals: number = Number(await usdc.decimals())
  const symbol: string = await usdc.symbol()
  const usdcAmount = ethers.parseUnits(usdcEach, decimals)

  const polBal = await ethers.provider.getBalance(funder.address)
  const usdcBal: bigint = await usdc.balanceOf(funder.address)
  const polNeeded = polAmount * BigInt(file.wallets.length)
  const usdcNeeded = usdcAmount * BigInt(file.wallets.length)

  console.log(`Funder: ${funder.address}`)
  console.log(`POL balance:  ${ethers.formatEther(polBal)}`)
  console.log(`${symbol} balance: ${ethers.formatUnits(usdcBal, decimals)}`)
  console.log(
    `Sending per bot: ${polEach} POL (gas) + ${usdcEach} ${symbol} (stakes) × ${file.wallets.length}`,
  )

  if (polBal < polNeeded) {
    throw new Error(`Need ≥ ${ethers.formatEther(polNeeded)} POL (+ gas) to fund bots`)
  }
  if (usdcBal < usdcNeeded) {
    throw new Error(`Need ≥ ${ethers.formatUnits(usdcNeeded, decimals)} ${symbol} to fund bots`)
  }

  for (const w of file.wallets) {
    if (!/^0x[a-fA-F0-9]{40}$/.test(w.address)) {
      throw new Error(`Bad address at index ${w.index}: ${w.address}`)
    }

    const polTx = await funder.sendTransaction({ to: w.address, value: polAmount })
    await polTx.wait()

    const usdcTx = await usdc.transfer(w.address, usdcAmount)
    await usdcTx.wait()

    const polAfter = await ethers.provider.getBalance(w.address)
    const usdcAfter: bigint = await usdc.balanceOf(w.address)
    console.log(
      `  #${w.index} ${w.address} → ${ethers.formatEther(polAfter)} POL · ${ethers.formatUnits(usdcAfter, decimals)} ${symbol}`,
    )
  }

  console.log('')
  console.log('Done. Bots have POL for gas and USDC for 0.05 USDC tickets.')
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
