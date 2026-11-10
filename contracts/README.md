# Randall — a sealed number game (contracts)

> **This project is not audited, endorsed or operated by Zama. Use at your own risk.**

`contracts/Randall.sol` · Zama FHEVM (`@fhevm/solidity` 0.13, `ZamaEthereumConfig`) · paid in Zama's Sepolia **cUSDC** (ERC-7984, `0x7c5BF43B851c1dff1a4feE8dB225b87f2C223639`).

Deployed: **`0x2237502935C319D5b73E6BdCF8dB025Aa0Da6eA4`** (Sepolia).

The legacy plain-USDC `RandallPool` on Polygon Amoy still lives in this folder (`deploy:amoy`, bot scripts) but the app now targets Randall.

## Rules

- 30 tiles, up to 5 picks, multiplier 1/2/3/5, **1 cUSDC per ticket** → cost = picks × multiplier.
- Up to 32 players per round, one slip per wallet per round.
- 15% house cut when there is at least one winning ticket; otherwise the whole encrypted pot rolls over.
- Pari-mutuel: `perTicket = (pot − houseCut) / H`, where H is the total number of winning tickets.

## Lifecycle

```
Open ──enter()────────────► players seal slips (encrypted tiles + multiplier)
     ──closeRound()───────► 0 players: roll pot · 1 player: encrypted refund
     ──soloExit()─────────► solo player leaves early with an encrypted refund
     ──draw()─────────────► Drawing   FHE.randEuint8 rejection-sampled to 1..30, made publicly decryptable
Drawing ──revealWinning()─► Scoring   KMS proof checked (FHE.checkSignatures)
Scoring ──scoreBatch(n)───► Splitting hits per slip under FHE; last batch publishes H
Splitting ──finalize()────► Crediting H = 0 → rollover; else house cut + perTicket
Crediting ──creditBatch(n)► Settled   every player gets hits × perTicket (encrypted, zero for losers)
                             → next round opens
claim()          pays the caller's encrypted pending as cUSDC
claimHouseFees() / revealVolume() / setPaused() / setRoundDuration()   house only
```

Every step after `enter` is permissionless; the [keeper](../keeper/README.md) just calls them.

## Entry and funding

1. Player calls `cUSDC.setOperator(Randall, until)` once.
2. Browser encrypts `[t1..t5, multiplier]` as six `euint8` with one input proof (empty tiles = 0).
3. `enter()` validates under FHE (tiles in 1..30, multiplier in {1,2,3,5}), computes `cost = tickets × 1 cUSDC`, `allowTransient(cost, cUSDC)` and calls `confidentialTransferFrom(player, this, cost)`.
4. If the transferred amount ≠ cost (balance too low), the multiplier is `select`-ed to 0 → a **void slip**. It doesn't revert, so a failed entry is indistinguishable from a funded one.

`confidentialTransferAndCall` isn't used for entry: inside the callback `msg.sender` is the token, so the input proof (bound to the player + Randall) wouldn't verify.

## Confidentiality

| Data | Type | Who can decrypt |
| --- | --- | --- |
| Slip tiles, multiplier, stake, hits | `euint8` / `euint64` | Player |
| Pot / rollover | `euint64` | Nobody (contract only) |
| Winning number | `euint8` → public | Everyone after `draw()` |
| Winning-ticket count H | `euint16` → public | Everyone (needed as plaintext divisor) |
| Pending / lifetime winnings | `euint64` | Player |
| Total volume, house fees | `euint64` | House; volume publicly on `revealVolume()` |

Soft leaks: a winner learns the pot from their prize × H; consecutive volume reveals bracket the volume in between; in a 2-player round H > 0 shows that one of the two won (not which).

## HCU budget (measured in the mock)

| Tx | HCU | Depth |
| --- | --- | --- |
| `enter` | 3.18M | 1.42M |
| `scoreBatch(8)` | 8.66M | 1.29M |
| `finalize` | 2.8M | — |
| `creditBatch(8)` | 7.36M | — |

All well under the 20M per-tx / 5M depth caps, hence `MAX_BATCH = 8`.

## Commands

```bash
npm install
npm test                 # 9 tests on the FHEVM mock
npm run deploy:sepolia   # needs PRIVATE_KEY with Sepolia ETH; CUSDC_ADDRESS, HOUSE_ADDRESS, ROUND_DURATION_SECONDS
```

Docs followed: [Zama Protocol](https://docs.zama.org/protocol/latest) — random, public decryption + `checkSignatures`, ACL, input proofs; OpenZeppelin Confidential Contracts ERC-7984 operators.
