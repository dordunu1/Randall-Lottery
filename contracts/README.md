# RandallPool — Polygon Amoy

Confidential **draw**, plain **USDC** pot.

Zama fhEVM is used only for the winning number. Entry and payouts are ordinary ERC-20 transfers of Circle **test USDC** on Polygon Amoy (`0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582`, 6 decimals). That keeps balances, approvals, and claims simple.

## Imports

```solidity
import {FHE, euint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaPolygonConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
```

Install from this folder:

```bash
cd contracts && npm install
```

`@fhevm/solidity` is the Zama coprocessor library (`ZamaPolygonConfig` sets Amoy addresses). `@openzeppelin/contracts` is SafeERC20 + reentrancy — USDC stays a normal ERC-20.

## Why claim, not push

Instant `transfer` to every winner in `settle` fails if one recipient reverts, and the gas grows with the winner list. The contract instead:

1. Verifies the Zama public-decrypt proof (`FHE.checkSignatures`). Status moves off `Drawing` so the same proof cannot settle twice.
2. Takes 15% for `house` (only when the number has at least one seat).
3. Credits `pending[winner]` in batches via `distribute`. The payout cursor only moves forward, so a seat cannot be credited twice.
4. `claim()` zeros `pending[msg.sender]` **before** `safeTransfer` (`nonReentrant`). A second call reverts `NothingToClaim`.

Empty hits roll the **full** pot to the next round. No house cut on a rollover.

`totalPending + unallocated()` is never allowed to exceed the USDC sitting in the contract.

## Volume accounting

Every successful `enter` records the USDC that actually moved in. Rollover is **not** counted again.

| Storage | Meaning |
| --- | --- |
| `totalVolume` | Lifetime deposits. Only increases. |
| `rounds[id].deposited` | Fresh USDC taken in that round. |
| `rounds[id].pot` | That round's deposits plus any rollover. |
| `depositedOf[account]` | Lifetime deposits by that wallet. |
| `roundDepositedOf[round][account]` | That wallet's deposits in one round. |

`getVolume()` returns `(lifetime, currentDeposited, currentPot)`.

## Multiplier (proportional payout)

`enter(numbers, multiplier)` charges `numbers.length × multiplier × 1 USDC` and pushes the player’s address onto each chosen seat **once per multiplier unit**. Example: one number at 5× adds five entries on that seat.

On `settle`, `share = prize / winnerCount` where `winnerCount` is the length of the seat list for the winning number — not “one wallet, one share”. Two players on #12 at 1× and 5× split **1 : 5** of the prize after house. The contract credits `share` per list entry in `distribute`, so the 5× player accumulates five shares.

This matches the demo frontend, which mints one ticket per multiplier unit per number.

## Flow

```
enter(uint8[] numbers, uint8 multiplier)
  max 5 distinct numbers, multiplier 1–5
  effects, then USDC safeTransferFrom → pot, deposited, totalVolume

draw()                         // after endsAt, once (handlePublished)
  winning = _drawUniformWinning()          // uniform 1–30 (rejection on [0,63])
  FHE.allowThis(winning)
  FHE.makePubliclyDecryptable(winning)

publicDecrypt([handle])        // @zama-fhe/sdk RelayerNode (keeper) or RelayerWeb (browser)
  → cleartext + abiEncodedClearValues + decryptionProof

settle(uint8 winning, bytes abiEncoded, bytes proof)
  FHE.checkSignatures(...)
  if no seats on that number → open next round with rollover
  else house 15%, prize = pot − house, status = Settling

distribute(uint256 limit)
  pending[winner] += prize / winnerCount   // cursor only increases
  when finished → open next round

claim()
  pending[msg.sender] = 0
  totalPending -= amount
  USDC safeTransfer
```

Docs followed:

- Random: https://docs.zama.org/protocol/solidity-guides/smart-contract/operations/random
- Public decrypt: https://docs.zama.org/protocol/solidity-guides/smart-contract/oracle
- Pattern: https://docs.zama.org/protocol/examples/basic/decryption/heads-or-tails
- Inherit `ZamaPolygonConfig` (chain id 80002)

## Deploy

Use a Zama fhEVM Hardhat workspace (`@fhevm/hardhat-plugin`, `@fhevm/solidity`).

```bash
# example constructor (ROUND_DURATION_SECONDS defaults to 300 = 5 min)
USDC=0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582
HOUSE=<your-treasury>
ROUND_DURATION_SECONDS=300

npm run deploy:amoy
```

## Admin controls

House wallet (`onlyHouse`) can:

- `setRoundDuration(seconds)` — 60s … 7 days; applies to the **next** opened round
- `setPaused(true|false)` — **full emergency freeze**: blocks enter, draw, settle, claim, soloExit, closeRound, fees, and admin setters. Only `setPaused` itself still works (so house can unpause). Views stay readable.

Frontend: open the wallet icon while connected as house → **Pause contract** / **Resume contract**.

Then set on the frontend:

```
VITE_CONTRACT_ADDRESS=0x...
VITE_HOUSE_ADDRESS=0x...
VITE_WALLETCONNECT_PROJECT_ID=...
```

## Keeper bot

After deploy, run the permissionless keeper in [`keeper/`](../keeper/) so rounds auto-progress:

```
draw → publicDecrypt → settle → distribute
```

See [`keeper/README.md`](../keeper/README.md).
