# Randall

A timed number raffle. Thirty seats. Up to five numbers per player. One encrypted draw.

The floor is playable now with a demo wallet. The Polygon Amoy contract uses **plain Circle test USDC** in the pot and **Zama FHE.rand** for the winning number, then a **public decryption** so the wheel can land in the UI. Winners **claim** USDC from the contract — we do not push payouts in the settle transaction.

## Play

```bash
npm install
npm run dev
```

- Pick **up to five** numbers (1–30), or Lucky 1 / 3 / 5, Hot 5, Cold 5.
- Each seat is **1 USDC**. Multiplier 1×–5× stacks extra tickets on those seats.
- Ambient table sound while entries are open. A different reel loop while the wheel spins. Unmute in the header and tap once if the browser blocked audio.
- When the clock hits zero (~**5 minutes** per round; house can change duration on-chain), the wheel draws. Matching seats split **85%** of the pot (15% house). Empty hit → full rollover, no house cut.
- Winnings sit as **claimable** until you tap Claim.

## Wallet (Family ConnectKit)

ConnectKit is on by default (Polygon Amoy). For WalletConnect / mobile wallets, add a project id from [Reown Cloud](https://cloud.reown.com):

```
VITE_WALLETCONNECT_PROJECT_ID=your-id
```

Injected wallets (MetaMask, Rabby, etc.) work without it. **Demo wallet · 500 USDC** still seats you at the table.

## Draw (on-chain, Polygon Amoy)

See [`contracts/README.md`](contracts/README.md). Short version:

1. `enter(numbers, multiplier)` — `transferFrom` plain test USDC (`0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582`).
2. `draw()` — uniform encrypted 1–30 (`_drawUniformWinning`), then `FHE.allowThis` + `FHE.makePubliclyDecryptable`.
3. Keeper or client `@zama-fhe/sdk` `decryptPublicValues([handle])`.
4. `settle(winning, abiEncode, proof)` then `distribute` credits `pending[winner]`.
5. `claim()` zeros `pending` then pays plain USDC (no double withdraw).

## Keeper

[`keeper/`](keeper/) — Node bot that runs `draw → publicDecrypt → settle → distribute` on Polygon Amoy when a round ends. See [`keeper/README.md`](keeper/README.md).

## Stack

Vite · React · TypeScript · Tailwind v4 · ConnectKit · wagmi · viem · `@zama-fhe/sdk` · Zama FHEVM (Solidity)
