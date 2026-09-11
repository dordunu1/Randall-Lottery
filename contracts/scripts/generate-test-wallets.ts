import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Wallet } from 'ethers'

/**
 * Generate N Amoy test wallets and write private keys to JSON.
 *
 * Usage:
 *   npx hardhat run scripts/generate-test-wallets.ts
 *   WALLET_COUNT=8 npx hardhat run scripts/generate-test-wallets.ts
 *
 * Output: contracts/test-wallets/amoy-bots.json
 * Keep this file private — it contains raw private keys for testnet only.
 */

async function main() {
  const count = Number(process.env.WALLET_COUNT ?? '8')
  if (!Number.isSafeInteger(count) || count < 1 || count > 64) {
    throw new Error('WALLET_COUNT must be an integer between 1 and 64')
  }

  const wallets = Array.from({ length: count }, (_, i) => {
    const wallet = Wallet.createRandom()
    return {
      index: i + 1,
      address: wallet.address,
      privateKey: wallet.privateKey,
    }
  })

  const payload = {
    network: 'polygonAmoy',
    chainId: 80002,
    createdAt: new Date().toISOString(),
    count: wallets.length,
    note: 'Testnet-only bot wallets. Fund with Amoy POL via fund-test-wallets.ts. Do not reuse on mainnet.',
    wallets,
  }

  const outDir = resolve(__dirname, '..', 'test-wallets')
  mkdirSync(outDir, { recursive: true })
  const outPath = resolve(outDir, 'amoy-bots.json')
  writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')

  console.log(`Generated ${wallets.length} wallets → ${outPath}`)
  for (const w of wallets) {
    console.log(`  #${w.index} ${w.address}`)
  }
  console.log('')
  console.log('Next: fund them with Amoy POL:')
  console.log('  npm run fund:bots')
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
