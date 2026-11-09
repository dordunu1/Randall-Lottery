import type { ZamaSDK } from '@zama-fhe/sdk'
import { createPublicClient, createWalletClient, http, type Hex, type PublicClient } from 'viem'
import { sepolia } from 'viem/chains'
import { RANDALL_ABI, Status, statusName } from './abi.js'
import { startBoardApi } from './api.js'
import { syncBoardFromChain, type BoardSyncState } from './board-sync.js'
import { BoardStore } from './board-store.js'
import { loadKeeperAccount, loadKeeperConfig, type KeeperConfig } from './env.js'
import { getSdk, publicDecrypt } from './relayer.js'

/**
 * Randall keeper (Sepolia). Every step is permissionless; the keeper just pays gas.
 *
 *   Open + clock ended → closeRound() (<2 players) or draw()
 *   Drawing   → public decrypt winning tile → revealWinning()
 *   Scoring   → scoreBatch() until every slip has encrypted hits (last batch publishes H)
 *   Splitting → public decrypt H → finalize()
 *   Crediting → creditBatch() until every player got an encrypted credit (zero for losers)
 */

const ONCE = process.argv.includes('--once')

type Wallet = ReturnType<typeof createWalletClient>

type Ctx = {
  config: KeeperConfig
  publicClient: PublicClient
  walletClient: Wallet
  account: ReturnType<typeof loadKeeperAccount>
  sdk: ZamaSDK
  store: BoardStore
  sync: BoardSyncState
}

async function main() {
  const config = loadKeeperConfig()
  const account = loadKeeperAccount(config)
  const transport = http(config.rpcUrl)
  const publicClient = createPublicClient({ chain: sepolia, transport }) as PublicClient
  const walletClient = createWalletClient({ account, chain: sepolia, transport })
  const sdk = await getSdk({ rpcUrl: config.rpcUrl, account })

  const store = new BoardStore()
  if (!ONCE) startBoardApi({ port: config.apiPort, store, corsOrigin: config.corsOrigin })

  const ctx: Ctx = {
    config,
    publicClient,
    walletClient,
    account,
    sdk,
    store,
    sync: { lastLogBlock: 0n },
  }

  log(`keeper ready · Randall ${config.poolAddress} · signer ${account.address}`)
  log(`rpc ${config.rpcUrl} · RelayerNode Sepolia · poll ${config.pollIntervalMs}ms`)

  if (ONCE) {
    await tick(ctx)
    log(JSON.stringify(store.snapshot()))
    process.exit(0)
  }

  for (;;) {
    try {
      await tick(ctx)
    } catch (error) {
      log(`tick failed: ${describe(error)}`)
    }
    await sleep(config.pollIntervalMs)
  }
}

async function tick(ctx: Ctx) {
  try {
    await syncBoardFromChain({
      publicClient: ctx.publicClient,
      address: ctx.config.poolAddress,
      store: ctx.store,
      state: ctx.sync,
      sdk: ctx.sdk,
      deployBlock: ctx.config.deployBlock,
    })
  } catch (error) {
    log(`board sync failed: ${describe(error)}`)
  }

  if (ctx.store.paused) return

  const address = ctx.config.poolAddress
  const roundId = await ctx.publicClient.readContract({ address, abi: RANDALL_ABI, functionName: 'currentRoundId' })
  const [endsAt, status, , , playerCount, cursor, encryptedWinning, encryptedWinningTickets] =
    await ctx.publicClient.readContract({ address, abi: RANDALL_ABI, functionName: 'getRound', args: [roundId] })
  const now = BigInt(Math.floor(Date.now() / 1000))

  switch (Number(status)) {
    case Status.Open: {
      if (now < endsAt) return
      if (playerCount < 2) {
        log(`round ${roundId}: ${playerCount} player(s) → closeRound()`)
        await send(ctx, 'closeRound', [])
        return
      }
      log(`round ${roundId}: ${playerCount} sealed slips → draw()`)
      await send(ctx, 'draw', [])
      return
    }
    case Status.Drawing: {
      log(`round ${roundId}: public decrypt winning tile ${encryptedWinning.slice(0, 10)}…`)
      const out = await publicDecrypt(ctx.sdk, encryptedWinning as Hex)
      log(`round ${roundId}: ball #${out.value} → revealWinning()`)
      await send(ctx, 'revealWinning', [out.abiEncodedClearValues, out.decryptionProof])
      return
    }
    case Status.Scoring: {
      log(`round ${roundId}: scoreBatch from ${cursor}/${playerCount}`)
      await send(ctx, 'scoreBatch', [ctx.config.batchSize])
      return
    }
    case Status.Splitting: {
      log(`round ${roundId}: public decrypt winning-ticket count ${encryptedWinningTickets.slice(0, 10)}…`)
      const out = await publicDecrypt(ctx.sdk, encryptedWinningTickets as Hex)
      log(`round ${roundId}: H = ${out.value} → finalize()`)
      await send(ctx, 'finalize', [out.abiEncodedClearValues, out.decryptionProof])
      return
    }
    case Status.Crediting: {
      log(`round ${roundId}: creditBatch from ${cursor}/${playerCount}`)
      await send(ctx, 'creditBatch', [ctx.config.batchSize])
      return
    }
    default:
      log(`round ${roundId}: idle (${statusName(Number(status))})`)
  }
}

type WriteName = 'closeRound' | 'draw' | 'revealWinning' | 'scoreBatch' | 'finalize' | 'creditBatch'

async function send(ctx: Ctx, functionName: WriteName, args: readonly unknown[]) {
  const hash = await ctx.walletClient.writeContract({
    account: ctx.account,
    address: ctx.config.poolAddress,
    abi: RANDALL_ABI,
    functionName,
    args,
    chain: sepolia,
  } as Parameters<Wallet['writeContract']>[0])
  const receipt = await ctx.publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`${functionName} reverted (${hash})`)
  log(`${functionName} confirmed · ${hash}`)
}

function log(message: string) {
  console.log(`[randall-keeper] ${new Date().toISOString()} ${message}`)
}

function describe(error: unknown) {
  if (error instanceof Error) return error.message.split('\n')[0] ?? error.message
  return String(error)
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

main().catch((error) => {
  console.error('[randall-keeper] fatal:', error)
  process.exit(1)
})
