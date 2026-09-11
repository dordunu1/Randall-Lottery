import '@nomicfoundation/hardhat-ethers'
import type { HardhatUserConfig } from 'hardhat/config'
import 'dotenv/config'

const PRIVATE_KEY = process.env.PRIVATE_KEY?.trim() ?? ''
const RPC_URL = process.env.RPC_URL?.trim() ?? 'https://polygon-amoy-bor-rpc.publicnode.com'

const config: HardhatUserConfig = {
  defaultNetwork: 'hardhat',
  networks: {
    hardhat: {
      chainId: 31337,
    },
    polygonAmoy: {
      accounts: PRIVATE_KEY ? [PRIVATE_KEY] : [],
      chainId: 80002,
      timeout: 180_000,
      url: RPC_URL,
    },
  },
  paths: {
    artifacts: './artifacts',
    cache: './cache',
    sources: './contracts',
    tests: './test',
  },
  solidity: {
    version: '0.8.28',
    settings: {
      evmVersion: 'cancun',
      metadata: { bytecodeHash: 'none' },
      optimizer: { enabled: true, runs: 800 },
      viaIR: true,
    },
  },
}

export default config
