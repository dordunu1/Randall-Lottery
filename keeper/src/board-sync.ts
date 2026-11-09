import type { ZamaSDK } from '@zama-fhe/sdk'
import type { Hex, PublicClient } from 'viem'
import { RANDALL_ABI, Status, statusName } from './abi.js'
import { shortAddr, type BoardStore, type EntryRecord } from './board-store.js'
import { publicDecrypt } from './relayer.js'

/** PublicNode (and many RPCs) cap eth_getLogs ranges; stay well under. */
const LOG_CHUNK = 4_000n
/** Used only when DEPLOY_BLOCK is unset (~1 day of Sepolia blocks). */
const FALLBACK_LOOKBACK = 8_000n
const ZERO_HASH = `0x${'0'.repeat(64)}`
const HEAD_LAG = 3n

export type BoardSyncState = {
  /** Last block whose Entered logs are already in the store. */
  lastLogBlock: bigint
}

export async function syncBoardFromChain(input: {
  publicClient: PublicClient
  address: `0x${string}`
  store: BoardStore
  state: BoardSyncState
  sdk: ZamaSDK
  deployBlock: bigint
}) {
  const { publicClient, address, store, state } = input

  const roundId = await publicClient.readContract({
    address,
    abi: RANDALL_ABI,
    functionName: 'currentRoundId',
  })
  const [round, players, paused] = await Promise.all([
    publicClient.readContract({ address, abi: RANDALL_ABI, functionName: 'getRound', args: [roundId] }),
    publicClient.readContract({ address, abi: RANDALL_ABI, functionName: 'playersOf', args: [roundId] }),
    publicClient.readContract({ address, abi: RANDALL_ABI, functionName: 'paused' }),
  ])
  const [endsAt, status, winningNumber, winningTickets, playerCount, cursor] = round

  store.setRound({
    roundId,
    endsAt: Number(endsAt),
    status: statusName(Number(status)),
    playerCount: Number(playerCount),
    cursor: Number(cursor),
    winningNumber: Number(winningNumber),
    winningTickets: Number(winningTickets),
    paused,
    players,
  })

  await syncSettledBalls(publicClient, address, store, roundId)
  await syncEntries(input)
  await syncVolumeReveal(input)
}

/** Settled rounds with a drawn ball (empty / solo rounds never draw). Incremental. */
async function syncSettledBalls(
  publicClient: PublicClient,
  address: `0x${string}`,
  store: BoardStore,
  currentRoundId: bigint,
) {
  for (let id = 1n; id < currentRoundId; id += 1n) {
    if (store.hasBall(Number(id))) continue
    const [, status, winningNumber, winningTickets, playerCount] = await publicClient.readContract({
      address,
      abi: RANDALL_ABI,
      functionName: 'getRound',
      args: [id],
    })
    if (Number(status) !== Status.Settled || Number(winningNumber) === 0) continue
    store.putBall({
      round: Number(id),
      winningNumber: Number(winningNumber),
      winningTickets: Number(winningTickets),
      players: Number(playerCount),
      rollover: Number(winningTickets) === 0,
    })
  }
}

async function syncEntries(input: {
  publicClient: PublicClient
  address: `0x${string}`
  store: BoardStore
  state: BoardSyncState
  deployBlock: bigint
}) {
  const { publicClient, address, store, state } = input
  // Load-balanced RPCs reject a toBlock that the serving node hasn't seen yet.
  const latest = await publicClient.getBlockNumber()
  const head = latest > HEAD_LAG ? latest - HEAD_LAG : latest
  const floor = input.deployBlock > 0n ? input.deployBlock : head > FALLBACK_LOOKBACK ? head - FALLBACK_LOOKBACK : 0n
  const from = state.lastLogBlock === 0n ? floor : state.lastLogBlock + 1n
  if (from > head) return

  const rows: EntryRecord[] = []
  for (let start = from; start <= head; start += LOG_CHUNK) {
    const end = start + LOG_CHUNK - 1n > head ? head : start + LOG_CHUNK - 1n
    const logs = await publicClient.getContractEvents({
      address,
      abi: RANDALL_ABI,
      eventName: 'Entered',
      fromBlock: start,
      toBlock: end,
    })
    for (const log of logs) {
      const { roundId, player } = log.args
      if (roundId == null || !player) continue
      rows.push({
        roundId: Number(roundId),
        player: player.toLowerCase(),
        label: shortAddr(player),
        txHash: log.transactionHash ?? '',
      })
    }
  }
  store.addEntries(rows)
  state.lastLogBlock = head
}

/** Decrypt the volume handle the house published with `revealVolume()`. */
async function syncVolumeReveal(input: {
  publicClient: PublicClient
  address: `0x${string}`
  store: BoardStore
  sdk: ZamaSDK
}) {
  const { publicClient, address, store, sdk } = input
  const handle = (await publicClient.readContract({
    address,
    abi: RANDALL_ABI,
    functionName: 'lastVolumeRevealHandle',
  })) as Hex
  if (!handle || handle === ZERO_HASH) return
  if (store.volume?.handle.toLowerCase() === handle.toLowerCase()) return

  const round = await publicClient.readContract({
    address,
    abi: RANDALL_ABI,
    functionName: 'lastVolumeRevealRound',
  })
  const { value } = await publicDecrypt(sdk, handle, { attempts: 4 })
  store.volume = { amount: Number(value) / 1e6, round: Number(round), handle }
}
