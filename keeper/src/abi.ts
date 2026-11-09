import { parseAbi } from 'viem'

export const RANDALL_ABI = parseAbi([
  'function currentRoundId() view returns (uint256)',
  'function getRound(uint256 roundId) view returns (uint64 endsAt, uint8 status, uint8 winningNumber, uint16 winningTickets, uint32 playerCount, uint32 cursor, bytes32 encryptedWinning, bytes32 encryptedWinningTickets)',
  'function playersOf(uint256 roundId) view returns (address[])',
  'function lastVolumeRevealHandle() view returns (bytes32)',
  'function lastVolumeRevealRound() view returns (uint256)',
  'function paused() view returns (bool)',
  'function MAX_BATCH() view returns (uint32)',
  'function closeRound()',
  'function draw()',
  'function revealWinning(bytes abiEncodedClearValues, bytes decryptionProof)',
  'function scoreBatch(uint32 count)',
  'function finalize(bytes abiEncodedClearValues, bytes decryptionProof)',
  'function creditBatch(uint32 count)',
  'event Entered(uint256 indexed roundId, address indexed player, uint32 playerCount)',
])

export const Status = {
  Open: 0,
  Drawing: 1,
  Scoring: 2,
  Splitting: 3,
  Crediting: 4,
  Settled: 5,
} as const

export type StatusName = 'open' | 'drawing' | 'scoring' | 'splitting' | 'crediting' | 'settled'

export function statusName(status: number): StatusName {
  switch (status) {
    case Status.Open:
      return 'open'
    case Status.Drawing:
      return 'drawing'
    case Status.Scoring:
      return 'scoring'
    case Status.Splitting:
      return 'splitting'
    case Status.Crediting:
      return 'crediting'
    default:
      return 'settled'
  }
}
