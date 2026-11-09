# Randall keeper — Sepolia

Drives the confidential round pipeline when nobody calls the contract manually. Every call is permissionless; the keeper just pays gas.

| Status | Keeper action |
| --- | --- |
| Open, clock over, < 2 players | `closeRound()` (roll empty pot / refund solo player) |
| Open, clock over, ≥ 2 players | `draw()` |
| Drawing | public-decrypt the winning tile → `revealWinning(abi, proof)` |
| Scoring | `scoreBatch(BATCH_SIZE)` |
| Splitting | public-decrypt H → `finalize(abi, proof)` |
| Crediting | `creditBatch(BATCH_SIZE)` |

Public decryption uses `@zama-fhe/sdk/node` (`RelayerNode`, Sepolia preset, `sdk.decryption.decryptPublicValues`). The keeper never sees slips, stakes, pots or winners — only values the contract made publicly decryptable.

Also serves a **public-only** board/analytics API for the frontend.

## Setup

```bash
cd keeper
npm install
cp .env.example .env    # POOL_ADDRESS + KEEPER_PRIVATE_KEY (Sepolia ETH for gas)
npm start               # poll loop + API
npm run once            # single tick, prints the board snapshot and exits
```

## Env

| Variable | Required | Notes |
| --- | --- | --- |
| `POOL_ADDRESS` | yes | Randall on Sepolia |
| `KEEPER_PRIVATE_KEY` | yes | `0x` + 64 hex; `PRIVATE_KEY` accepted as alias. ~5 txs per round. |
| `RPC_URL` | recommended | Default PublicNode Sepolia |
| `DEPLOY_BLOCK` | recommended | Start block for `Entered` log scans |
| `BATCH_SIZE` | no | 1–8, default 8 (HCU-bounded) |
| `CORS_ORIGIN` | no | Default `*` |
| `POLL_INTERVAL_MS` | no | Default `5000` |
| `API_PORT` / `PORT` | no | Default `8787`; Railway injects `PORT` |

## API

| Route | What |
| --- | --- |
| `GET /health` | Liveness |
| `GET /api/board` | Round, status, entrants (addresses only), recent balls (number, H, rollover), entry txs, last revealed volume |
| `GET /api/analytics` | Public aggregates: draws, rollovers, winning tickets, ball frequency, active wallets |

## Railway

Root directory `keeper`, start `npm start`, set the variables above, then point the frontend at it with `VITE_KEEPER_API_URL`.
