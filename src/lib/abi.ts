import { parseAbi } from 'viem'

/** Randall (Sepolia) — encrypted slips, encrypted credits, public ball. */
export const RANDALL_ABI = parseAbi([
  'function currentRoundId() view returns (uint256)',
  'function getRound(uint256 roundId) view returns (uint64 endsAt, uint8 status, uint8 winningNumber, uint16 winningTickets, uint32 playerCount, uint32 cursor, bytes32 encryptedWinning, bytes32 encryptedWinningTickets)',
  'function playersOf(uint256 roundId) view returns (address[])',
  'function hasEntered(uint256 roundId, address player) view returns (bool)',
  'function slipOf(uint256 roundId, address player) view returns (bytes32[5] tiles, bytes32 multiplier, bytes32 stake, bytes32 hits)',
  'function pendingOf(address account) view returns (bytes32)',
  'function winningsOf(address account) view returns (bytes32)',
  'function volumeHandle() view returns (bytes32)',
  'function houseFeesHandle() view returns (bytes32)',
  'function lastVolumeRevealHandle() view returns (bytes32)',
  'function lastVolumeRevealRound() view returns (uint256)',
  'function house() view returns (address)',
  'function paused() view returns (bool)',
  'function roundDuration() view returns (uint64)',
  'function enter(bytes32[5] tiles, bytes32 multiplier, bytes inputProof)',
  'function soloExit()',
  'function claim()',
  'function claimHouseFees()',
  'function revealVolume() returns (bytes32)',
  'function setPaused(bool next)',
  'function setRoundDuration(uint64 next)',
  'error NotHouse()',
  'error Paused()',
  'error NotOpen()',
  'error RoundFull()',
  'error AlreadyEntered()',
  'error NothingToClaim()',
  'error NotSolo()',
  'error AlreadyRevealed()',
  'error ERC7984UnauthorizedSpender(address holder, address spender)',
])

/** ERC-7984 confidential token + ERC-20 wrapper surface used by the app. */
export const CUSDC_ABI = parseAbi([
  'function confidentialBalanceOf(address account) view returns (bytes32)',
  'function isOperator(address holder, address spender) view returns (bool)',
  'function setOperator(address operator, uint48 until)',
  'function wrap(address to, uint256 amount)',
  'function decimals() view returns (uint8)',
])

export const USDC_MOCK_ABI = parseAbi([
  'function balanceOf(address account) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function mint(address to, uint256 amount)',
])
