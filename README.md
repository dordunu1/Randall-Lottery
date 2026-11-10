<div align="center">

# Randall

**Randall — a sealed number game.** Pick your numbers. Nobody sees them.

Every five minutes the table plays one ball from 1–30. Your picks, your stake, the pot and the winners are FHE ciphertexts on-chain.
Only the ball is public — sampled with on-chain FHE randomness and verified with KMS signatures.

[![Sepolia][sepolia-shield]][sepolia-url]
[![Zama][zama-shield]][zama-url]
[![ERC-7984][erc7984-shield]][erc7984-url]
[![Tests][tests-shield]](#tests)

**[Play live → lottery.chriswilder.xyz](https://lottery.chriswilder.xyz/)** · [Contract](https://sepolia.etherscan.io/address/0x2237502935C319D5b73E6BdCF8dB025Aa0Da6eA4) · [Repo](https://github.com/dordunu1/Randall-Lottery)

Built for the **Zama Developer Program — Mainnet Season 5** (onchain games).

> **This project is not audited, endorsed or operated by Zama. Use at your own risk.**

</div>

---

## Table of contents

- [About](#about)
- [Screenshots](#screenshots)
- [Why it can't exist on a transparent chain](#why-it-cant-exist-on-a-transparent-chain)
- [Built with](#built-with)
- [Game rules](#game-rules)
- [How a round works](#how-a-round-works)
- [Confidentiality design](#confidentiality-design)
- [Fairness and verifiability](#fairness-and-verifiability)
- [Encrypted entry and void slips](#encrypted-entry-and-void-slips)
- [Payout math](#payout-math)
- [Player experience](#player-experience)
- [Live Sepolia](#live-sepolia)
- [Getting started](#getting-started)
- [Tests](#tests)
- [Keeper and automation](#keeper-and-automation)
- [Repository layout](#repository-layout)
- [Season 5 checklist](#season-5-checklist)
- [Roadmap](#roadmap)
- [Disclaimer](#disclaimer)

---

## About

Randall is a sealed number game played at a casino table. Every five minutes a new round opens:

- **The table** — 30 chips on the felt. Pick up to five, choose 1×, 2×, 3× or 5×, and the chips stack in front of you.
- **Sealing** — your slip is encrypted in the browser and sealed on-chain. You see your own numbers; everyone else sees a lock.
- **The board** — every seat at the table shows up as a sealed slip. You know who is playing, never what they played.
- **The draw** — when the clock hits zero the wheel spins, the contract draws an encrypted ball, and a live tracker follows it from encrypted draw → public reveal → scoring → payout.
- **The reveal** — one signature decrypts your slip. Your winning tile lights up, your share lands in your encrypted vault, and you claim it. Nobody else learns that you won.

Under the hood the contract scores every slip **under encryption**, splits the pot between the winning tickets and credits everyone an encrypted amount — losers included, so the winners stay anonymous.

**60-second loop (Sepolia)**

[lottery.chriswilder.xyz](https://lottery.chriswilder.xyz/) → **Enter the table** → connect on Sepolia → **Get cUSDC** (mint + wrap) → **Decrypt balance** → pick numbers + multiplier → **Seal slip** → watch the live draw → **Decrypt my slips** → open the vault → **Claim**.

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Screenshots

**Landing** — what the game is, why it needs FHE, and a live strip of the current round.

![Randall landing page](./docs/screenshots/landing.jpg)

**The table** — the wheel, the felt with your chips, and your decrypted slip history: past rounds with the winning tile lit up, plus the winnings vault with a claim once it holds something.

![Randall game table with decrypted slip history and winnings vault](./docs/screenshots/table.jpg)

**Analytics** — only what the chain makes public: balls drawn, winning-ticket counts, entrants and house-revealed volume. The pot and house fees stay sealed.

![Randall analytics with sealed pot and fees](./docs/screenshots/analytics.png)

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Why it can't exist on a transparent chain

Randall is pari-mutuel: the prize is shared per winning ticket. On a public chain that is broken by design.

| Public-chain problem | What happens | Randall |
|---|---|---|
| **Copycats dilute winners** | A big 5× slip on #12 is visible; others pile onto #12, so if it hits each share shrinks. Conviction is punished. | Tiles and multiplier are `euint8` ciphertexts. Nobody can copy what they can't see. |
| **Whales are targets** | Stakes and balances show who bets big. | Stake moves as an encrypted ERC-7984 transfer; the balance is a handle only the owner can decrypt. |
| **Winners get doxxed** | Payout transfers announce every winner and amount. | Every player receives an encrypted credit (losers get an encrypted zero). Claims look identical. |
| **Rigged draws** | Off-chain RNG or a server seed must be trusted. | `FHE.randEuint8` on-chain, decrypted by Zama KMS and checked with `FHE.checkSignatures`. |

If the state were public, the game would turn into "follow the whale" and stop being a game of your own picks. Confidentiality *is* the game mechanic.

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Built with

| Layer | Stack |
|---|---|
| Contract | Solidity 0.8.28, Hardhat, `@fhevm/solidity` 0.13 (`ZamaEthereumConfig`), OpenZeppelin Confidential Contracts (ERC-7984) |
| Token | Zama's official Sepolia **cUSDCMock** (ERC-7984, wraps mock USDC 1:1) |
| App | Vite, React, TypeScript, Tailwind v4, Reown AppKit, wagmi, viem, `@zama-fhe/react-sdk` (`RelayerWeb`) |
| Keeper | Node, viem, `@zama-fhe/sdk/node` (`RelayerNode`), public board / analytics API |

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Game rules

| Rule | Value |
|---|---|
| Numbers | 1–30, up to **5 picks** per slip |
| Multiplier | **1× / 2× / 3× / 5×** — extra tickets on every pick |
| Price | **1 cUSDC per ticket** → cost = picks × multiplier |
| Round length | 5 minutes (house-configurable, 60 s – 7 days) |
| Players | 2 – 32 per round, one slip per wallet |
| House | 15% when at least one ticket wins |
| No winners | Whole encrypted pot rolls into the next round |
| Solo round | No draw — the lone player is refunded (or can exit early) |

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## How a round works

```text
Open ──enter()──────────► players seal encrypted slips (cUSDC pulled under FHE)
     ──closeRound()─────► 0 players: roll pot · 1 player: encrypted refund
     ──draw()───────────► Drawing    FHE.randEuint8 → uniform 1..30, made publicly decryptable
Drawing ──revealWinning()► Scoring    KMS proof checked (FHE.checkSignatures), ball is public
Scoring ──scoreBatch(8)─► Splitting  hits per slip computed under FHE; last batch publishes H
Splitting ──finalize()──► Crediting  H = 0 → rollover · else house cut + perTicket = prize / H
Crediting ──creditBatch(8)► Settled  every player += hits × perTicket (encrypted, 0 for losers)
                              → next round opens
claim()   anyone, any time: pays the caller's encrypted pending as cUSDC
```

Every step after `enter` is **permissionless** — the keeper just calls them in order, and anyone else could.

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Confidentiality design

| Data | Onchain type | Who can decrypt |
|---|---|---|
| Picked tiles (×5), multiplier | `euint8` | That player |
| Stake | `euint64` | That player |
| Hits (winning tickets on a slip) | `euint8` | That player |
| Pending / lifetime winnings | `euint64` | That player |
| cUSDC balance | `euint64` (ERC-7984) | That player |
| Pot / rollover | `euint64` | Nobody — contract only |
| Total volume, house fees | `euint64` | House; volume becomes public on `revealVolume()` |
| **Winning number** | `euint8` → public | Everyone, after `draw()` + KMS proof |
| **Winning-ticket count H** | `euint16` → public | Everyone (needed as the plaintext divisor) |
| Entrant addresses, player count | plaintext | Everyone |

ACL: each handle is `FHE.allow`-ed only to its owner (and `allowThis` for the contract). cUSDC transfers use `allowTransient`. The frontend asks for **one** EIP-712 permit covering Randall + cUSDC, then the Zama relayer decrypts that wallet's handles for that wallet only.

**Leakage we accept (and why)**

- **H is public.** FHE division needs a plaintext divisor, so `perTicket = prize / H` requires H. It reveals how many tickets won, not who holds them.
- **A winner can infer the pot** from their prize × H / 0.85. Only winners learn it.
- **Two-player rounds:** H > 0 says one of the two won — not which.
- **Volume reveals bracket each other:** two reveals show the volume in between.
- **Who played** is visible (entry is a transaction). What they played is not.

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Fairness and verifiability

1. **On-chain randomness.** `draw()` takes four `FHE.randEuint8(64)` samples and keeps the first one below 60, mapped to `r % 30 + 1` — branch-free rejection sampling for a uniform 1–30 (fallback bias ≈ 1.5 × 10⁻⁵). No oracle, no server seed, no commit-reveal operator.
2. **Nobody sees it early.** The ball exists only as a ciphertext until the round is closed — entries are already sealed, so nobody (keeper, house, players) can react to it.
3. **Verified decryption.** The handle is marked `makePubliclyDecryptable`. The keeper fetches the clear value + KMS threshold signatures from the relayer and submits them to `revealWinning`, which calls `FHE.checkSignatures` — a wrong value or forged proof reverts.
4. **Anyone can re-check.** `getRound(id)` returns the encrypted ball handle; decrypt it publicly with the Zama SDK and compare with the `WinningRevealed` / `Settled` events. H is verified the same way in `finalize`.
5. **Scoring is deterministic** FHE arithmetic over the sealed slips — no off-chain step decides who won.

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Encrypted entry and void slips

1. Player calls `cUSDC.setOperator(Randall, until)` once (the app bundles it with the first slip).
2. The browser encrypts `[t1, t2, t3, t4, t5, multiplier]` as six `euint8` with one input proof (empty picks = 0).
3. `enter()` validates under FHE — tiles in 1..30 and distinct, multiplier ∈ {1,2,3,5} — computes `cost = tickets × 1 cUSDC`, then `allowTransient(cost, cUSDC)` + `confidentialTransferFrom(player, Randall, cost)`.
4. ERC-7984 transfers **don't revert** on insufficient balance; they move zero. Randall compares `transferred == cost` and, if not, `select`s the multiplier to 0 → a **void slip** that can never win. A failed entry is indistinguishable from a funded one, so balances never leak through reverts.

The UI avoids accidental voids by requiring a decrypted balance before sealing, and shows "void" on the player's own slip if it happens.

`confidentialTransferAndCall` isn't used for entry: inside the callback `msg.sender` is the token, so the player-bound input proof wouldn't verify.

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Payout math

```text
pot        = Σ stakes (encrypted) + rollover
houseCut   = pot × 1500 / 10000                (only if H > 0)
prize      = pot − houseCut
perTicket  = prize / H                         (FHE.div by public H)
credit[p]  = hits[p] × perTicket               (encrypted; 0 for losers)
dust       = prize − perTicket × H  → house
```

Example: three players stake 2, 5 and 10 cUSDC (pot 17). Ball = 12. Player A had #12 at 1×, player C had #12 at 5× → H = 6. House 2.55, prize 14.45, perTicket ≈ 2.408. A gets 2.41, C gets 12.04, B gets an encrypted 0. Nobody but A and C knows they won.

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Player experience

- **Landing page** explains the game, the privacy model and fairness before you enter.
- **Get cUSDC** modal: mint test USDC → approve → wrap, in one click flow.
- **One signature** decrypts balance, slip and winnings (Zama user decryption, EIP-712).
- **Sealed slip** shows your own picks once decrypted; everyone else sees lock icons.
- **Slip history** decrypts your past slips with the same permit; **Last balls** shows your picks under each ball with the winning tile lit up.
- **Encrypted vault** in the header: tap the eye to decrypt; **Claim** only appears when there is something in it.
- **Live draw panel**: the moment the clock hits zero the wheel starts rolling and a step tracker follows the chain — round sealed → encrypted draw → public decryption → scoring (n/N) → splitting (H) → crediting (n/N) → your decrypted result.
- **Analytics** shows only public facts; pot and fees render as sealed.
- Graceful errors: wrong network, rejected signature, insufficient gas, paused contract, round full, already entered, nothing to claim.
- House-only: pause, claim fees, publish volume.

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Live Sepolia

| Piece | Address |
|---|---|
| Live app | [lottery.chriswilder.xyz](https://lottery.chriswilder.xyz/) |
| Randall | [`0x2237…6eA4`](https://sepolia.etherscan.io/address/0x2237502935C319D5b73E6BdCF8dB025Aa0Da6eA4) |
| cUSDCMock (ERC-7984) | [`0x7c5B…3639`](https://sepolia.etherscan.io/address/0x7c5BF43B851c1dff1a4feE8dB225b87f2C223639) |
| USDC Mock (faucet `mint`) | [`0x9b5C…DFfF`](https://sepolia.etherscan.io/address/0x9b5Cd13b8eFbB58Dc25A05CF411D8056058aDFfF) |
| House / deployer | `0xcC25AcC8120046A3a89431558ab4E6fAE935EcF1` |

- Round: 300 s · ticket: 1 cUSDC · batch: 8 · deploy block `12099354`
- Deployment JSON: [`contracts/deployments/sepolia.json`](./contracts/deployments/sepolia.json)
- Relayer: Zama testnet preset (`relayer.testnet.zama.org`), no API key needed on Sepolia.

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Getting started

### App

```bash
cp .env.example .env
npm install
npm run dev          # http://localhost:5173  (/ landing, /play table)
```

Env: `VITE_CONTRACT_ADDRESS`, `VITE_HOUSE_ADDRESS`, `VITE_RPC_URL`, `VITE_KEEPER_API_URL`, `VITE_WALLETCONNECT_PROJECT_ID`; optional `VITE_CUSDC_ADDRESS`, `VITE_USDC_MOCK_ADDRESS`, `VITE_RELAYER_URL`. Production: `npm run build` (see [`netlify.toml`](./netlify.toml)).

### Contracts

```bash
cd contracts
cp .env.example .env   # PRIVATE_KEY, SEPOLIA_RPC_URL, CUSDC_ADDRESS, HOUSE_ADDRESS
npm install
npm test
npm run deploy:sepolia
```

### Keeper

```bash
cd keeper
cp .env.example .env   # POOL_ADDRESS, KEEPER_PRIVATE_KEY, RPC_URL, DEPLOY_BLOCK
npm install
npm start              # round driver + /api/board + /api/analytics
```

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Tests

`contracts/test/Randall.ts` runs on the FHEVM mock (`@fhevm/hardhat-plugin`) with real encrypted inputs, public decryption proofs and user decryption:

```text
Randall
  √ settles a round confidentially: one winner, losers credited zero, exact pot split
  √ keeps volume private until the house reveals it
  √ voids an underfunded slip without revealing it
  √ treats out-of-range tiles as empty and an invalid multiplier as void
  √ refunds a solo player and rolls an empty round
  √ rolls the whole pot when nobody hits
  √ pause freezes every mutating call except setPaused, house only
  √ rejects a second slip in the same round
  √ fits a full 8-player batch inside the HCU caps

9 passing
```

**HCU budget (measured)** — all under the 20M per-tx / 5M depth caps:

| Tx | HCU | Depth |
|---|---|---|
| `enter` | 3.18M | 1.42M |
| `scoreBatch(8)` | 8.66M | 1.29M |
| `finalize` | 2.8M | — |
| `creditBatch(8)` | 7.36M | — |

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Keeper and automation

Draws are automated by [`keeper/`](./keeper/README.md): every 5 s it reads the round and advances it — `closeRound` / `draw` → public-decrypt the ball → `revealWinning` → `scoreBatch` → public-decrypt H → `finalize` → `creditBatch`. It only ever decrypts values the contract made **public**; it can't see slips, stakes, pots or winners. Because every step is permissionless, anyone can run a keeper or call the functions from Etherscan.

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Repository layout

| Folder | Role |
|---|---|
| [`src/`](./src) | dApp — landing, table, live draw panel, wallet, analytics |
| [`contracts/`](./contracts) | `Randall.sol`, mock cUSDC, tests, Sepolia deploy (legacy Amoy `RandallPool` kept for reference) |
| [`keeper/`](./keeper) | Round driver (RelayerNode) + public board / analytics API |

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Season 5 checklist

| Requirement | Where |
|---|---|
| Functioning game on the Zama Protocol | `Randall.sol` + app, full round playable on Sepolia |
| Deployed on Sepolia | [`0x2237…6eA4`](https://sepolia.etherscan.io/address/0x2237502935C319D5b73E6BdCF8dB025Aa0Da6eA4) |
| Working demo | [lottery.chriswilder.xyz](https://lottery.chriswilder.xyz/) |
| Disclaimer in app + README | Landing hero and footer, game footer, How it works dialog, [Disclaimer](#disclaimer) |
| ERC-7984 confidential token | Zama cUSDCMock for stakes, refunds and claims |
| Hidden moves / entries / results / balances | Tiles, multiplier, stake, hits, winnings, pot — [Confidentiality design](#confidentiality-design) |
| Only the right players decrypt | Per-handle ACL + EIP-712 user decryption |
| On-chain, verifiable randomness | `FHE.randEuint8` + `checkSignatures` — [Fairness](#fairness-and-verifiability) |
| Couldn't exist on a transparent chain | [Why](#why-it-cant-exist-on-a-transparent-chain) |
| Contract + frontend | `contracts/`, `src/` |
| Documentation | This README + [`contracts/`](./contracts/README.md) + [`keeper/`](./keeper/README.md) |
| 3-minute video, X thread | Submitted separately |

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Roadmap

- Mainnet: swap `ZamaEthereumConfig` targets + cUSDC address, `RelayerNode` with API-key auth in the keeper.
- Hide H with a fixed-point encrypted divisor once FHE division by ciphertext is affordable.
- Multiple slips per wallet and larger rounds (batch size is already HCU-bounded and configurable).
- Jackpot tiers (exact multi-number matches) using the same encrypted scoring loop.

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

## Disclaimer

**This project is not audited, endorsed or operated by Zama. Use at your own risk.**

Randall runs on the Sepolia testnet with test tokens only. It is an independent submission to the Zama Developer Program.

<p align="right">(<a href="#table-of-contents">back to top</a>)</p>

---

[sepolia-shield]: https://img.shields.io/badge/network-Sepolia-11155111?style=for-the-badge&labelColor=111111
[sepolia-url]: https://sepolia.etherscan.io/address/0x2237502935C319D5b73E6BdCF8dB025Aa0Da6eA4
[zama-shield]: https://img.shields.io/badge/protocol-Zama%20FHEVM-FFD209?style=for-the-badge&labelColor=111111
[zama-url]: https://docs.zama.org/protocol/latest
[erc7984-shield]: https://img.shields.io/badge/token-ERC--7984-FF6C2F?style=for-the-badge&labelColor=111111
[erc7984-url]: https://eips.ethereum.org/EIPS/eip-7984
[tests-shield]: https://img.shields.io/badge/tests-9%20passing-2E7D32?style=for-the-badge&labelColor=111111
