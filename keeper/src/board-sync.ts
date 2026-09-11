import { parseAbi, type PublicClient } from 'viem'
import type { BoardSnapshot, EntryRecord, RecentBall } from './board-store.js'
import { aggregateWinners, BoardStore } from './board-store.js'

const POOL_EVENTS_ABI = parseAbi([
  'function currentRoundId() view returns (uint256)',
  'function getRound(uint256 roundId) view returns (uint64 endsAt, uint8 status, uint8 winningNumber, uint256 pot, uint256 deposited, uint256 prize, uint32 ticketCount, bytes32 encryptedWinning, uint32 playerCount, address soloPlayer, uint256 houseCut, uint32 winnerCount)',
  'function seatsOn(uint256 roundId, uint8 number) view returns (address[])',
  'function getHouseStats() view returns (uint256 feesAllTime, uint256 pendingBalance, uint256 withdrawn)',
  'event Entered(uint256 indexed roundId, address indexed player, uint8[] numbers, uint8 multiplier, uint256 cost)',
  'event Settled(uint256 indexed roundId, uint8 winningNumber, uint256 prize, uint256 houseCut)',
])

const Status = {
  Open: 0,
  Drawing: 1,
  Settled: 2,
} as const

/** PublicNode (and many RPCs) cap eth_getLogs to ~10k blocks. */
const LOG_CHUNK = 4_000n
const LOOKBACK = 8_000n

function statusName(status: number): BoardSnapshot['status'] {
  switch (status) {
    case Status.Open:
      return 'open'
    case Status.Drawing:
      return 'drawing'
    default:
      return 'settled'
  }
}

export type BoardSyncState = {
  lastSyncedBlock: bigint
  historySynced: boolean
}

export async function syncBoardFromChain(
  publicClient: PublicClient,
  poolAddress: `0x${string}`,
  store: BoardStore,
  syncState: BoardSyncState,
) {
  const roundId = await publicClient.readContract({
    address: poolAddress,
    abi: POOL_EVENTS_ABI,
    functionName: 'currentRoundId',
  })

  const round = await publicClient.readContract({
    address: poolAddress,
    abi: POOL_EVENTS_ABI,
    functionName: 'getRound',
    args: [roundId],
  })

  const [endsAt, status, , pot, , , ticketCount, , playerCount] = round

  if (store.roundId !== roundId) {
    store.resetRound(roundId)
    syncState.lastSyncedBlock = 0n
  }

  store.setRoundMeta({
    endsAt: Number(endsAt),
    status: statusName(status),
    pot,
    ticketCount,
    playerCount: Number(playerCount),
  })

  const head = await publicClient.getBlockNumber()
  const floor = head > LOOKBACK ? head - LOOKBACK : 0n
  const fromBlock =
    syncState.lastSyncedBlock === 0n ? floor : syncState.lastSyncedBlock + 1n

  if (fromBlock <= head) {
    for (let start = fromBlock; start <= head; start += LOG_CHUNK) {
      const end = start + LOG_CHUNK - 1n > head ? head : start + LOG_CHUNK - 1n
      const logs = await publicClient.getContractEvents({
        address: poolAddress,
        abi: POOL_EVENTS_ABI,
        eventName: 'Entered',
        args: { roundId },
        fromBlock: start,
        toBlock: end,
      })

      for (const log of logs) {
        const { player, numbers, multiplier, cost } = log.args
        if (!player || !numbers || multiplier == null || cost == null) continue
        store.mergeEntered(player, numbers, Number(multiplier), cost)
        if (syncState.historySynced) {
          store.prependEntry({
            roundId: Number(roundId),
            player: player.toLowerCase(),
            label: `${player.slice(0, 6)}…${player.slice(-4)}`,
            numbers: numbers.map((n) => Number(n)),
            multiplier: Number(multiplier),
            tickets: numbers.length * Number(multiplier),
            cost: Number(cost) / 1e6,
          })
        }
      }
    }
    syncState.lastSyncedBlock = head
  }

  if (!syncState.historySynced) {
    await syncAllSettledBalls(publicClient, poolAddress, store, roundId)
    await syncHouseFeesFromChain(publicClient, poolAddress, store)
    await syncRecentEntries(publicClient, poolAddress, store, head)
    syncState.historySynced = true
  } else {
    // Cheap refresh of on-chain house counters each tick after history is warm.
    await syncHouseFeesFromChain(publicClient, poolAddress, store)
  }
}

async function loadBall(
  publicClient: PublicClient,
  poolAddress: `0x${string}`,
  roundId: bigint,
  winningNumber: number,
  prize: bigint,
  houseCut: bigint,
): Promise<RecentBall> {
  const seats = (await publicClient.readContract({
    address: poolAddress,
    abi: POOL_EVENTS_ABI,
    functionName: 'seatsOn',
    args: [roundId, winningNumber],
  })) as readonly `0x${string}`[]

  const winners = aggregateWinners(seats)
  const prizeNum = Number(prize) / 1e6
  return {
    round: Number(roundId),
    winningNumber,
    prize: prizeNum,
    houseCut: Number(houseCut) / 1e6,
    rollover: seats.length === 0,
    winnerCount: seats.length,
    winners,
  }
}

/** Every settled round from 1 … current-1 — no artificial 12-round ceiling. */
async function syncAllSettledBalls(
  publicClient: PublicClient,
  poolAddress: `0x${string}`,
  store: BoardStore,
  currentRoundId: bigint,
) {
  const balls: RecentBall[] = []

  for (let id = 1n; id < currentRoundId; id += 1n) {
    const past = await publicClient.readContract({
      address: poolAddress,
      abi: POOL_EVENTS_ABI,
      functionName: 'getRound',
      args: [id],
    })
    const [, status, winningNumber, pot, , prize, , , , , houseCut, winnerCount] = past
    if (Number(status) !== Status.Settled || Number(winningNumber) === 0) continue

    const prizeBn = prize as bigint
    const potBn = pot as bigint
    const cutBn =
      (houseCut as bigint) > 0n
        ? (houseCut as bigint)
        : prizeBn > 0n && potBn > prizeBn
          ? potBn - prizeBn
          : 0n

    balls.push(
      await loadBall(publicClient, poolAddress, id, Number(winningNumber), prizeBn, cutBn),
    )
    // winnerCount from chain is authoritative when present
    const last = balls[balls.length - 1]!
    if (Number(winnerCount) > 0) {
      last.winnerCount = Number(winnerCount)
      last.rollover = Number(winnerCount) === 0
    }
  }

  balls.sort((a, b) => b.round - a.round)
  store.setRecentBalls(balls)
}

async function syncHouseFeesFromChain(
  publicClient: PublicClient,
  poolAddress: `0x${string}`,
  store: BoardStore,
) {
  try {
    const [feesAllTime] = await publicClient.readContract({
      address: poolAddress,
      abi: POOL_EVENTS_ABI,
      functionName: 'getHouseStats',
    })
    store.setHouseFeesAllTime(Number(feesAllTime) / 1e6)
  } catch {
    // Legacy pool without getHouseStats — derive from every ball we already loaded.
    const sum = store.snapshot().recentBalls.reduce((acc, b) => acc + (b.houseCut || 0), 0)
    store.setHouseFeesAllTime(sum)
  }
}

async function syncRecentEntries(
  publicClient: PublicClient,
  poolAddress: `0x${string}`,
  store: BoardStore,
  head: bigint,
) {
  const floor = head > LOOKBACK ? head - LOOKBACK : 0n
  const entries: EntryRecord[] = []

  for (let start = floor; start <= head; start += LOG_CHUNK) {
    const end = start + LOG_CHUNK - 1n > head ? head : start + LOG_CHUNK - 1n
    const logs = await publicClient.getContractEvents({
      address: poolAddress,
      abi: POOL_EVENTS_ABI,
      eventName: 'Entered',
      fromBlock: start,
      toBlock: end,
    })
    for (const log of logs) {
      const { roundId, player, numbers, multiplier, cost } = log.args
      if (roundId == null || !player || !numbers || multiplier == null || cost == null) continue
      entries.push({
        roundId: Number(roundId),
        player: player.toLowerCase(),
        label: `${player.slice(0, 6)}…${player.slice(-4)}`,
        numbers: [...numbers].map((n) => Number(n)).sort((a, b) => a - b),
        multiplier: Number(multiplier),
        tickets: numbers.length * Number(multiplier),
        cost: Number(cost) / 1e6,
      })
    }
  }

  entries.sort((a, b) => b.roundId - a.roundId)
  // Keep full lookback window — no arbitrary short list.
  store.setRecentEntries(entries)
}

/** Call after settle so UI history updates without waiting for a full resync. */
export async function recordSettledBall(
  publicClient: PublicClient,
  poolAddress: `0x${string}`,
  store: BoardStore,
  roundId: bigint | number,
  winningNumber: number,
  prize: bigint | number,
  houseCut: bigint | number = 0n,
) {
  const id = typeof roundId === 'bigint' ? roundId : BigInt(roundId)
  const prizeWei = typeof prize === 'bigint' ? prize : BigInt(Math.round(Number(prize) * 1e6))
  const houseWei =
    typeof houseCut === 'bigint' ? houseCut : BigInt(Math.round(Number(houseCut) * 1e6))
  const ball = await loadBall(publicClient, poolAddress, id, winningNumber, prizeWei, houseWei)
  store.prependBall(ball)
  await syncHouseFeesFromChain(publicClient, poolAddress, store)
}
