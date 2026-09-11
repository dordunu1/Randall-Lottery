import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ethers, network } from 'hardhat'

const DEFAULT_USDC = '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582'

async function main() {
  if (network.name !== 'polygonAmoy') {
    throw new Error('Run with: npx hardhat run scripts/deploy-amoy.ts --network polygonAmoy')
  }

  const [deployer] = await ethers.getSigners()
  if (!deployer) {
    throw new Error('No deployer. Set PRIVATE_KEY in contracts/.env')
  }

  const usdc = process.env.USDC_ADDRESS?.trim() ?? DEFAULT_USDC
  const houseRaw = process.env.HOUSE_ADDRESS?.trim()
  const house =
    houseRaw && /^0x[a-fA-F0-9]{40}$/.test(houseRaw) ? houseRaw : deployer.address
  const roundDuration = Number(process.env.ROUND_DURATION_SECONDS ?? '300')

  if (!/^0x[a-fA-F0-9]{40}$/.test(usdc)) throw new Error('USDC_ADDRESS must be a valid address')
  if (!/^0x[a-fA-F0-9]{40}$/.test(house)) throw new Error('HOUSE_ADDRESS must be a valid address')
  if (!Number.isSafeInteger(roundDuration) || roundDuration <= 0) {
    throw new Error('ROUND_DURATION_SECONDS must be a positive integer')
  }

  if ((await ethers.provider.getCode(usdc)) === '0x') {
    throw new Error(`No ERC-20 contract at USDC ${usdc} on Amoy`)
  }

  console.log(`Deploying RandallPool from ${deployer.address}`)
  console.log(`USDC: ${usdc}`)
  console.log(`House: ${house}`)
  console.log(`Ticket price: 1 USDC`)
  console.log(`Round duration: ${roundDuration}s (${Math.round(roundDuration / 60)} min)`)

  const factory = await ethers.getContractFactory('RandallPool', deployer)
  const pool = await factory.deploy(usdc, house, roundDuration)
  await pool.waitForDeployment()

  const poolAddress = await pool.getAddress()
  const receipt = await pool.deploymentTransaction()?.wait()

  const deployment = {
    chainId: 80002,
    network: 'polygonAmoy',
    currency: 'USDC',
    ticketPrice: '1',
    deployer: deployer.address,
    pool: poolAddress,
    usdc,
    house,
    roundDuration,
    deployedAt: new Date().toISOString(),
    transactionHash: receipt?.hash ?? null,
  }

  const outputDir = resolve(__dirname, '..', 'deployments')
  mkdirSync(outputDir, { recursive: true })
  const outputPath = resolve(outputDir, 'polygon-amoy.json')
  writeFileSync(outputPath, `${JSON.stringify(deployment, null, 2)}\n`, 'utf8')

  console.log('')
  console.log(`RandallPool deployed: ${poolAddress}`)
  console.log(`Saved: ${outputPath}`)
  console.log('')
  console.log('Frontend (.env):')
  console.log(`VITE_CONTRACT_ADDRESS=${poolAddress}`)
  console.log(`VITE_HOUSE_ADDRESS=${house}`)
  console.log('')
  console.log('Keeper (keeper/.env):')
  console.log(`POOL_ADDRESS=${poolAddress}`)
  console.log('')
  console.log('New in this deploy:')
  console.log('  getHouseStats() · claimHouseFees() · skimSurplus() · isSolvent()')
  console.log('  House fees are NOT mixed into pending[house] player winnings.')
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
