# klear — Plain-English Solana Token Safety Shield, Wallet Scanner & Blink

[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Solana Mainnet](https://img.shields.io/badge/Solana-Mainnet-14F195?style=flat-square&logo=solana&logoColor=black)](https://solana.com)
[![CoinGecko API](https://img.shields.io/badge/Data-CoinGecko%20API-8DC63F?style=flat-square)](https://www.coingecko.com/en/api)
[![MIT License](https://img.shields.io/badge/License-MIT-222222?style=flat-square)](LICENSE)

**Check any Solana token or scan your wallet in 2 seconds before you trade — with a live Round-Trip Exit Test, Onchain Wallet Vulnerability & Post-Quantum Audit, Privy Solana wallets, Jupiter Safe Swap, and shareable Solana Blinks.**

- **Live App:** [https://klear.fun](https://klear.fun)
- **Live Solana Blink Preview (`JUP`):** [https://klear.fun/blink?token=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN](https://klear.fun/blink?token=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN)

Built for the **Superteam × CoinGecko Long Tail Hackathon** (*Consumer Apps with CoinGecko Data* track).

> **Data provided by [CoinGecko](https://www.coingecko.com?utm_source=klear&utm_medium=referral)**

---

## Architecture

```mermaid
flowchart LR
  U[User / Solana Blink Client] --> UI[Next.js App Router UI + Privy Solana]
  UI --> API[Server API Routes]
  API --> CG[CoinGecko Onchain & Simple Price API]
  API --> RPC[Solana Mainnet RPC / Helius]
  API --> JUP[Jupiter Quote & Swap v1]
  API --> BLINK[Solana Actions / Blinks spec]
```

---

## Why klear?

Most people new to Solana get burned by the same traps: buying a token with thin liquidity they can't exit, a brand-new pool created hours ago, an active Freeze/Mint authority, heavy insider sell pressure, or holding unverified dust/scam tokens in their wallet. Existing analytics tools bury those answers inside 10-tab pro trading terminals full of jargon.

**klear** turns live CoinGecko Onchain DEX data, direct Solana RPC security checks, and live Jupiter round-trip simulations into a clean, beginner-friendly consumer experience:

1. **5 Plain-English Token Safety Checks** — Green / Yellow / Red verdict answering 5 human questions (Mint/Freeze control, Liquidity & Exit, Pool Age, Buy/Sell Pressure, Whale Concentration).
2. **Live Round-Trip Exit Reality Test (`$100 → $99.78`)** — Simulates buying with SOL and immediately selling back via Jupiter to prove the token is actually sellable (honeypot detection) and shows exact round-trip spread in plain USD / EUR / GBP.
3. **1-Click Wallet Safety Scanner & Vulnerability Audit** — Connect via **Privy** or paste any Solana address to price every SPL token via CoinGecko batch endpoints, flag risky/illiquid holdings, detect **active third-party token approvals (delegates)**, **frozen token accounts**, **reclaimable SOL rent**, and evaluate **Ed25519 Post-Quantum readiness** directly from Solana RPC.
4. **Safe Swap + Shareable Solana Blinks** — Execute live swaps right from your wallet with a high-risk safety confirmation guard, or share any verdict as a spec-compliant Solana Blink for X, Phantom, and `dial.to`.

---

## Screenshots

### Home — Search, 1-Click Chips & Live Trending Solana Pools
![klear Home](docs/screenshots/home.png)

### Token Verdict + Live Round-Trip Exit Test (`JUP` — 100/100 Looks Safe to Swap)
![klear Safe Report](docs/screenshots/safe-report.png)

### Long-Tail Trending Token Verdict (`BEAT` — 61/100 Proceed with Caution)
![klear Caution Report](docs/screenshots/caution-report.png)

### 1-Click Wallet Safety Scanner (`toly.sol`)
![klear Wallet Scanner](docs/screenshots/wallet-scan.png)

---

## How Coingecko API is used

CoinGecko's API is the core data engine behind every token safety report, wallet scan, fiat conversion, search result, trending feed, and Solana Blink:

- **Token Market & Top Pools** — `GET /onchain/networks/solana/tokens/{address}?include=top_pools`
  Retrieves live USD price, market cap / FDV, 24h volume, total liquidity reserves, top DEX pools (Raydium, Orca, Meteora, PumpSwap), pool creation timestamp (pool age), and 24h buy/sell transaction counts.
- **Token Security & Metadata** — `GET /onchain/networks/solana/tokens/{address}/info`
  Fetches token metadata, verified CoinGecko catalog ID, GT score, holder distribution (`top_10` share), and official links.
- **Recent Pool Trades (Sell Pressure)** — `GET /onchain/networks/solana/pools/{pool_address}/trades`
  Analyzes recent swaps on the primary DEX pool to compute real-time buy vs. sell volume pressure.
- **24h Price Trend Sparkline** — `GET /onchain/networks/solana/pools/{pool_address}/ohlcv/hour?aggregate=1&limit=24`
  Powers the minimal 24-hour price sparkline on each verdict card.
- **Batch Wallet Valuation & Liquidity Check** — `GET /onchain/networks/solana/tokens/multi/{addresses}`
  Batch-prices up to 60 SPL tokens held in a user's Solana wallet and inspects their pool liquidity to classify holdings as Safe, Caution, or Risky/Dust.
- **Live Fiat Rates (`USD` / `EUR` / `GBP`)** — `GET /simple/price?ids=solana&vs_currencies=usd,eur,gbp`
  Translates SOL swap amounts, token prices, round-trip exit checks, and wallet totals into everyday fiat currencies.
- **Solana Token Search & Trending Discovery** — `GET /onchain/search/pools?query={q}&network=solana` and `GET /onchain/networks/solana/trending_pools?include=base_token`
  Lets beginners search by name/symbol without needing a contract address and inspect live trending Solana pools in 1 click.

**Automatic API Tier Support (`src/lib/coingecko.ts`):**
- `COINGECKO_API_KEY` set → **CoinGecko Pro / Analyst API** (`https://pro-api.coingecko.com/api/v3/onchain`, `x-cg-pro-api-key`).
- `COINGECKO_DEMO_API_KEY` set → **CoinGecko Demo API** (`https://api.coingecko.com/api/v3/onchain`, `x-cg-demo-api-key`).
- Neither key set → seamless fallback to CoinGecko's public GeckoTerminal Onchain API (`https://api.geckoterminal.com/api/v2`) so judges can run locally with zero setup friction.

CoinGecko attribution (*"Data provided by CoinGecko"*) is displayed on every report card, in the wallet scanner, inside the Solana Blink description, and in the footer.

---

## How Solana is used

Solana powers verification, wallet onboarding, live swap execution, and shareable Blinks end-to-end:

1. **Direct Solana Mainnet RPC Verification (`src/lib/solana.ts`, `/api/wallet/[address]`)**
   Queries Solana Mainnet RPC (`getParsedAccountInfo`, `getTokenLargestAccounts`, `getTokenSupply`, `getBalance`, `getParsedTokenAccountsByOwner`) to verify Mint Authority, Freeze Authority, Token-2022 status, top-10 holder concentration, and live SPL wallet holdings.
2. **Privy Solana Wallets (`src/components/SolanaProvider.tsx`)**
   Integrates `@privy-io/react-auth` + `@privy-io/react-auth/solana` so users can connect Phantom/Solflare or automatically get an embedded Solana wallet on login.
3. **Live Round-Trip Exit Simulation & Jupiter Safe Swap (`src/lib/jupiter.ts`, `src/components/SafeSwapCard.tsx`)**
   Simulates a live SOL → Token → SOL round-trip quote via Jupiter to detect unsellable tokens/excessive exit spread, and builds/signs real Solana Mainnet swap transactions with a high-risk confirmation guard.
4. **Solana Actions & Blinks (`public/actions.json`, `src/app/api/actions/check/route.ts`)**
   Every token check exposes a spec-compliant Solana Action URL (`/api/actions/check?token=<mint>`) and `dial.to` preview link so anyone on X or Phantom sees the live CoinGecko safety verdict and can swap in 1 click.

---

## Quick Start (Run Locally)

### Prerequisites
- Node.js 20+
- npm 10+

### 1. Clone & install
```bash
git clone <your-repo-url>
cd klear
npm install --legacy-peer-deps
```

### 2. Configure environment variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

```env
COINGECKO_API_KEY=your_coingecko_analyst_or_pro_key
NEXT_PUBLIC_PRIVY_APP_ID=your_privy_app_id
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> **Security note:** Never commit `.env.local` or real API keys. `.env*` is gitignored by default.

### 3. Run the app
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Production build
```bash
npm run build
npm run start
```

---

## License

MIT
