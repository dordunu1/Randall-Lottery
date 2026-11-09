import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ethers, network } from 'hardhat'

/** Zama's official Sepolia cUSDCMock (ERC-7984 wrapper over mock USDC, 6 decimals, 1:1). */
const DEFAULT_CUSDC = '0x7c5BF43B851c1dff1a4feE8dB225b87f2C223639'
const ADDRESS = /^0x[a-fA-F0-9]{40}$/

async function main() {
  if (network.name !== 'sepolia') {
    throw new Error('Run with: npx hardhat run scripts/deploy-sepolia.ts --network sepolia')
  }

  const [deployer] = await ethers.getSigners()
  if (!deployer) throw new Error('No deployer. Set PRIVATE_KEY in contracts/.env')

  const cusdc = process.env.CUSDC_ADDRESS?.trim() || DEFAULT_CUSDC
  const houseRaw = process.env.HOUSE_ADDRESS?.trim()
  const house = houseRaw && ADDRESS.test(houseRaw) ? houseRaw : deployer.address
  const roundDuration = Number(process.env.ROUND_DURATION_SECONDS ?? '300')

  if (!ADDRESS.test(cusdc)) throw new Error('CUSDC_ADDRESS must be a valid address')
  if (!Number.isSafeInteger(roundDuration) || roundDuration <= 0) {
    throw new Error('ROUND_DURATION_SECONDS must be a positive integer')
  }
  if ((await ethers.provider.getCode(cusdc)) === '0x') {
    throw new Error(`No contract at cUSDC ${cusdc} on Sepolia`)
  }

  console.log(`Deploying Randall from ${deployer.address}`)
  console.log(`cUSDC: ${cusdc}`)
  console.log(`House: ${house}`)
  console.log(`Ticket price: 1 cUSDC per tile`)
  console.log(`Round duration: ${roundDuration}s (${Math.round(roundDuration / 60)} min)`)

  const randall = await ethers.deployContract('Randall', [cusdc, house, roundDuration], deployer)
  await randall.waitForDeployment()
  const address = await randall.getAddress()
  const receipt = await randall.deploymentTransaction()?.wait()

  const deployment = {
    chainId: 11155111,
    network: 'sepolia',
    contract: 'Randall',
    currency: 'cUSDC',
    ticketPrice: '1',
    deployer: deployer.address,
    randall: address,
    cusdc,
    house,
    roundDuration,
    deployBlock: receipt?.blockNumber ?? null,
    deployedAt: new Date().toISOString(),
    transactionHash: receipt?.hash ?? null,
  }

  const outputDir = resolve(__dirname, '..', 'deployments')
  mkdirSync(outputDir, { recursive: true })
  const outputPath = resolve(outputDir, 'sepolia.json')
  writeFileSync(outputPath, `${JSON.stringify(deployment, null, 2)}\n`, 'utf8')

  console.log('')
  console.log(`Randall deployed: ${address} (block ${deployment.deployBlock})`)
  console.log(`Saved: ${outputPath}`)
  console.log('')
  console.log(`VITE_CONTRACT_ADDRESS=${address}`)
  console.log(`VITE_HOUSE_ADDRESS=${house}`)
  console.log(`POOL_ADDRESS=${address}`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
