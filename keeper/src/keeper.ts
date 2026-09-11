import type { ZamaSDK } from '@zama-fhe/sdk'
import {
  createPublicClient,
  createWalletClient,
  http,
  parseAbi,
  type Hex,
  type PublicClient,
} from 'viem'
import { polygonAmoy } from 'viem/chains'
import { startBoardApi } from './api.js'
import {
  recordSettledBall,
  syncBoardFromChain,
  type BoardSyncState,
} from './board-sync.js'
import { BoardStore } from './board-store.js'
import { loadKeeperAccount, loadKeeperConfig, type KeeperConfig } from './env.js'
import { getSdk, publicDecryptWinningHandle } from './relayer.js'

/**
 * Randall keeper — draw + settle only on Polygon Amoy.
 *
 *   1. Open + past endsAt → `draw()` (or `closeRound()` if <2 players)
 *   2. Drawing → public decrypt → `settle()`
 *
 * `settle()` credits every winner's `pending` balance on-chain.
 * Winners pay their own gas when they call `claim()` — not the keeper.
 */

const POOL_ABI = parseAbi([
  'function currentRoundId() view returns (uint256)',
  'function getRound(uint256 roundId) view returns (uint64 endsAt, uint8 status, uint8 winningNumber, uint256 pot, uint256 deposited, uint256 prize, uint32 ticketCount, bytes32 encryptedWinning, uint32 playerCount, address soloPlayer, uint256 houseCut, uint32 winnerCount)',
  'function encryptedWinningHandle(uint256 roundId) view returns (bytes32)',
  'function seatsOn(uint256 roundId, uint8 number) view returns (address[])',
  'function getVolume() view returns (uint256 lifetime, uint256 currentDeposited, uint256 currentPot)',
  'function getHouseStats() view returns (uint256 feesAllTime, uint256 feePending, uint256 withdrawn)',
  'function house() view returns (address)',
  'function pending(address account) view returns (uint256)',
  'function closeRound()',
  'function draw()',
  'function settle(uint8 winningNumber, bytes abiEncodedClearValue, bytes decryptionProof)',
  'event Drawn(uint256 indexed roundId, bytes32 encryptedWinning)',
  'event Settled(uint256 indexed roundId, uint8 winningNumber, uint256 prize, uint256 houseCut)',
  'event SoloExited(uint256 indexed roundId, address indexed player, uint256 refund)',
])

const Status = {
  Open: 0,
  Drawing: 1,
  Settled: 2,
} as const

const ONCE = process.argv.includes('--once')

type Wallet = ReturnType<typeof createWalletClient>

async function main() {
  const config = loadKeeperConfig()
  const account = loadKeeperAccount(config)
  const transport = http(config.rpcUrl)
  const publicClient: PublicClient = createPublicClient({
    chain: polygonAmoy,
    transport,
  })
  const walletClient = createWalletClient({
    account,
    chain: polygonAmoy,
    transport,
  })
  const sdk = await getSdk({ rpcUrl: config.rpcUrl, account })

  const boardStore = new BoardStore()
  const boardSyncState: BoardSyncState = { lastSyncedBlock: 0n, historySynced: false }
  startBoardApi({
    port: config.apiPort,
    store: boardStore,
    corsOrigin: config.corsOrigin,
    getLiveStats: async () => {
      const [volume, houseStats] = await Promise.all([
        publicClient.readContract({
          address: config.poolAddress,
          abi: POOL_ABI,
          functionName: 'getVolume',
        }),
        publicClient.readContract({
          address: config.poolAddress,
          abi: POOL_ABI,
          functionName: 'getHouseStats',
        }),
      ])
      return {
        lifetimeVolume: Number(volume[0]) / 1e6,
        currentDeposited: Number(volume[1]) / 1e6,
        housePending: Number(houseStats[1]) / 1e6,
        houseFeesAllTime: Number(houseStats[0]) / 1e6,
        houseWithdrawn: Number(houseStats[2]) / 1e6,
      }
    },
  })

  log(`keeper ready · pool ${config.poolAddress} · signer ${account.address}`)
  log(`rpc ${config.rpcUrl}`)
  log(`RelayerNode on Polygon Amoy · poll every ${config.pollIntervalMs}ms`)

  if (ONCE) {
    await tick(config, publicClient, walletClient, sdk, account, boardStore, boardSyncState)
    return
  }

  for (;;) {
    try {
      await tick(config, publicClient, walletClient, sdk, account, boardStore, boardSyncState)
    } catch (error) {
      log(`tick failed: ${describe(error)}`)
    }
    await sleep(config.pollIntervalMs)
  }
}

async function tick(
  config: KeeperConfig,
  publicClient: PublicClient,
  walletClient: Wallet,
  sdk: ZamaSDK,
  account: ReturnType<typeof loadKeeperAccount>,
  boardStore: BoardStore,
  boardSyncState: BoardSyncState,
) {
  try {
    await syncBoardFromChain(publicClient, config.poolAddress, boardStore, boardSyncState)
  } catch (error) {
    log(`board sync failed: ${describe(error)}`)
  }

  const roundId = await publicClient.readContract({
    address: config.poolAddress,
    abi: POOL_ABI,
    functionName: 'currentRoundId',
  })

  const round = await publicClient.readContract({
    address: config.poolAddress,
    abi: POOL_ABI,
    functionName: 'getRound',
    args: [roundId],
  })

  const [endsAt, status, , , , , , , playerCount] = round
  const now = BigInt(Math.floor(Date.now() / 1000))

  if (status === Status.Open && now >= endsAt) {
    if (Number(playerCount) < 2) {
      log(`round ${roundId}: ${playerCount} player(s) → closeRound() (no draw)`)
      const hash = await walletClient.writeContract({
        account,
        address: config.poolAddress,
        abi: POOL_ABI,
        functionName: 'closeRound',
        chain: polygonAmoy,
      })
      await publicClient.waitForTransactionReceipt({ hash })
      log(`round ${roundId}: closed without draw`)
      return
    }

    log(`round ${roundId}: clock ended → draw()`)
    const hash = await walletClient.writeContract({
      account,
      address: config.poolAddress,
      abi: POOL_ABI,
      functionName: 'draw',
      chain: polygonAmoy,
    })
    await publicClient.waitForTransactionReceipt({ hash })
    log(`round ${roundId}: draw confirmed`)
    return
  }

  if (status === Status.Drawing) {
    const handle = (await publicClient.readContract({
      address: config.poolAddress,
      abi: POOL_ABI,
      functionName: 'encryptedWinningHandle',
      args: [roundId],
    })) as Hex

    log(`round ${roundId}: public decrypt ${handle.slice(0, 10)}…`)
    const decrypted = await publicDecryptWinningHandle(sdk, handle)
    log(`round ${roundId}: cleartext winning number ${decrypted.winningNumber} → settle()`)

    const seats = (await publicClient.readContract({
      address: config.poolAddress,
      abi: POOL_ABI,
      functionName: 'seatsOn',
      args: [roundId, decrypted.winningNumber],
    })) as readonly `0x${string}`[]

    const hash = await walletClient.writeContract({
      account,
      address: config.poolAddress,
      abi: POOL_ABI,
      functionName: 'settle',
      args: [
        decrypted.winningNumber,
        decrypted.abiEncodedClearValue,
        decrypted.decryptionProof,
      ],
      chain: polygonAmoy,
    })
    await publicClient.waitForTransactionReceipt({ hash })

    const settled = await publicClient.readContract({
      address: config.poolAddress,
      abi: POOL_ABI,
      functionName: 'getRound',
      args: [roundId],
    })
    const pot = settled[3]
    const prize = settled[5]
    const houseCut = prize > 0n && pot >= prize ? pot - prize : 0n
    await recordSettledBall(
      publicClient,
      config.poolAddress,
      boardStore,
      roundId,
      decrypted.winningNumber,
      prize,
      houseCut,
    )

    if (seats.length === 0) {
      log(`round ${roundId}: settled on #${decrypted.winningNumber} — no seats (pot rolls over)`)
    } else {
      const unique = new Set(seats.map((a) => a.toLowerCase())).size
      log(
        `round ${roundId}: settled on #${decrypted.winningNumber} — ${seats.length} seat(s) / ${unique} wallet(s) credited to pending`,
      )
    }
    return
  }

  log(`round ${roundId}: idle (status=${statusName(status)})`)
}

function statusName(status: number) {
  switch (status) {
    case Status.Open:
      return 'Open'
    case Status.Drawing:
      return 'Drawing'
    case Status.Settled:
      return 'Settled'
    default:
      return String(status)
  }
}

function log(message: string) {
  console.log(`[randall-keeper] ${new Date().toISOString()} ${message}`)
}

function describe(error: unknown) {
  if (error instanceof Error) return error.message
  return String(error)
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

main().catch((error) => {
  console.error('[randall-keeper] fatal:', error)
  process.exit(1)
})
