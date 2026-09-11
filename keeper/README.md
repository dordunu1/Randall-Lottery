# Randall keeper — Polygon Amoy

Runs the post-round pipeline when nobody calls the contract manually:

1. **`draw()`** — after `endsAt`, samples encrypted winning number 1–30
2. **`decryptPublicValues([handle])`** — via `@zama-fhe/sdk` RelayerNode
3. **`settle(winningNumber, abiEncoded, proof)`** — on-chain KMS verification

Also serves the board / analytics HTTP API used by the frontend.

## Setup (local)

```bash
cd keeper
npm install
cp .env.example .env
# edit .env — POOL_ADDRESS + KEEPER_PRIVATE_KEY (Amoy POL for gas)
```

```bash
npm start          # poll loop + API
npm run once       # single tick (CI / manual)
```

The keeper wallet does **not** need to be the house address — any funded Amoy account works.

## Deploy on Railway

1. New service → deploy from this GitHub repo.
2. Set **Root Directory** to `keeper` (this folder).
3. Railway reads `railway.toml` / `nixpacks.toml` here — install = `npm ci`, start = `npm start` (no second install in build).
4. Add variables (Variables tab):

| Variable | Required | Notes |
| --- | --- | --- |
| `POOL_ADDRESS` | yes | Deployed `RandallPool` on Amoy |
| `KEEPER_PRIVATE_KEY` | yes | `0x` hex key with Amoy POL for gas. **Do not** also set `PRIVATE_KEY` (Nixpacks bakes env into the image and warns). |
| `RPC_URL` | recommended | Stable RPC (Alchemy / PublicNode). Avoid flaky public endpoints. |
| `CORS_ORIGIN` | recommended | Frontend origin, e.g. `https://your-app.netlify.app` (or `*` for test) |
| `POLL_INTERVAL_MS` | no | Default `5000` |
| `PORT` | no | **Injected by Railway** — do not set `API_PORT` unless you override |

5. After deploy, copy the public URL into the frontend:

```env
VITE_KEEPER_API_URL=https://<your-service>.up.railway.app
```

Health check: `GET /health` (also `/api/health`).

| Route | What |
| --- | --- |
| `GET /api/board` | Live board + recent balls / entries |
| `GET /api/house` | House fees all-time, fee pending, withdrawn (from `getHouseStats()`) |
| `GET /api/analytics` | Full analytics snapshot for the UI |

`getHouseStats()` is a single eth_call. Ball history loads every settled round once at keeper boot (no 12-round cap). Analytics/house endpoints cache ~2s so clicking the UI does not spam RPC.

## Env (local)

| Variable | Required | Description |
| --- | --- | --- |
| `POOL_ADDRESS` | yes | Deployed `RandallPool` on Amoy |
| `KEEPER_PRIVATE_KEY` | yes | `0x` hex key for gas |
| `RPC_URL` | no | Default PublicNode Amoy |
| `API_PORT` / `PORT` | no | Default `8787`; Railway uses `PORT` |
| `POLL_INTERVAL_MS` | no | Default `5000` |
| `CORS_ORIGIN` | no | Default `*` |

Amoy testnet relayer needs **no API key** (`relayer.testnet.zama.org`).
