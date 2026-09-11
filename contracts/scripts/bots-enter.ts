import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ethers, network } from 'hardhat'

type BotFile = {
  wallets: { index: number; address: string; privateKey: string }[]
}

const DEFAULT_USDC = '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582'

const POOL_ABI = [
  'function enter(uint8[] numbers, uint8 multiplier)',
  'function TICKET_PRICE() view returns (uint256)',
  'function usdc() view returns (address)',
  'function currentRoundId() view returns (uint256)',
  'function getRound(uint256 roundId) view returns (uint64 endsAt, uint8 status, uint8 winningNumber, uint256 pot, uint256 deposited, uint256 prize, uint32 ticketCount, bytes32 encryptedWinning, uint32 playerCount, address soloPlayer)',
]

const ERC20_ABI = [
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
]

function randomPicks(count: number): number[] {
  const bag = Array.from({ length: 30 }, (_, i) => i + 1)
  const picks: number[] = []
  for (let i = 0; i < count; i += 1) {
    const idx = Math.floor(Math.random() * bag.length)
    picks.push(bag.splice(idx, 1)[0]!)
  }
  return picks.sort((a, b) => a - b)
}

function shortErr(err: unknown) {
  if (!(err instanceof Error)) return String(err)
  const anyErr = err as Error & { shortMessage?: string; reason?: string; data?: string }
  return anyErr.shortMessage || anyErr.reason || anyErr.message.split('\n')[0] || 'failed'
}

async function main() {
  if (network.name !== 'polygonAmoy') {
    throw new Error('Run with: npx hardhat run scripts/bots-enter.ts --network polygonAmoy')
  }

  let poolAddress = process.env.POOL_ADDRESS?.trim()
  if (!poolAddress) {
    const deployment = JSON.parse(
      readFileSync(resolve(__dirname, '..', 'deployments', 'polygon-amoy.json'), 'utf8'),
    ) as { pool?: string }
    poolAddress = deployment.pool
  }
  if (!poolAddress || !/^0x[a-fA-F0-9]{40}$/.test(poolAddress)) {
    throw new Error('Set POOL_ADDRESS or deploy first (deployments/polygon-amoy.json)')
  }

  // Default 5 numbers so test rounds actually cover the wheel.
  const picks = Math.min(5, Math.max(1, Number(process.env.BOT_PICKS ?? '5')))
  const multiplier = Math.min(5, Math.max(1, Number(process.env.BOT_MULTIPLIER ?? '1')))

  const filePath = resolve(__dirname, '..', 'test-wallets', 'amoy-bots.json')
  const file = JSON.parse(readFileSync(filePath, 'utf8')) as BotFile
  if (!file.wallets?.length) throw new Error(`No wallets in ${filePath}`)

  const reader = new ethers.Contract(poolAddress, POOL_ABI, ethers.provider)
  const ticketPrice: bigint = await reader.TICKET_PRICE()
  const usdcAddress: string = (await reader.usdc()) || DEFAULT_USDC
  const roundId: bigint = await reader.currentRoundId()
  const round = await reader.getRound(roundId)
  const [endsAt, status] = round

  if (Number(status) !== 0) throw new Error(`Round ${roundId} is not Open (status=${status})`)
  if (BigInt(Math.floor(Date.now() / 1000)) >= BigInt(endsAt)) {
    throw new Error(`Round ${roundId} already ended — wait for next open round`)
  }

  const cost = ticketPrice * BigInt(picks) * BigInt(multiplier)
  console.log(`Pool ${poolAddress}`)
  console.log(`USDC ${usdcAddress}`)
  console.log(
    `Round ${roundId} · each bot pays ${Number(cost) / 1e6} USDC (${picks} picks × ${multiplier}×)`,
  )

  let ok = 0
  let fail = 0

  for (const bot of file.wallets) {
    try {
      const live = await reader.getRound(roundId)
      if (Number(live[1]) !== 0 || BigInt(Math.floor(Date.now() / 1000)) >= BigInt(live[0])) {
        console.log(`  stop — round ${roundId} no longer open (${ok} entered)`)
        break
      }

      const wallet = new ethers.Wallet(bot.privateKey, ethers.provider)
      const numbers = randomPicks(picks)
      const usdc = new ethers.Contract(usdcAddress, ERC20_ABI, wallet)
      const pool = new ethers.Contract(poolAddress, POOL_ABI, wallet)

      const bal: bigint = await usdc.balanceOf(wallet.address)
      const polBal = await ethers.provider.getBalance(wallet.address)
      if (bal < cost) {
        console.log(`  skip #${bot.index} — only ${Number(bal) / 1e6} USDC`)
        fail += 1
        continue
      }
      if (polBal < ethers.parseEther('0.02')) {
        console.log(`  skip #${bot.index} — low POL (${ethers.formatEther(polBal)})`)
        fail += 1
        continue
      }

      const allowance: bigint = await usdc.allowance(wallet.address, poolAddress)
      if (allowance < cost) {
        const approveTx = await usdc.approve(poolAddress, ethers.MaxUint256)
        await approveTx.wait()
      }

      // Preflight so we get a clear revert instead of a mined empty failure.
      await pool.enter.staticCall(numbers, multiplier)
      const tx = await pool.enter(numbers, multiplier)
      await tx.wait()
      ok += 1
      console.log(`  #${bot.index} entered ${numbers.join(',')} ×${multiplier} · ${tx.hash}`)
    } catch (err) {
      fail += 1
      console.log(`  fail #${bot.index}: ${shortErr(err)}`)
    }
  }

  console.log(`Done. ${ok} entered, ${fail} skipped/failed. Keeper draws when the clock ends.`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
