# Last Call

**Turn your losing Solana coins into a smaller 2026 tax bill, before 31 December.**

Last Call reads a Solana wallet's history through the CoinGecko API, finds the coins worth less than you paid, shows how much selling them before year end could save you, and does it in one approval: it sells them through Jupiter, clears out dead coins and empty token accounts (you get their SOL rent back) and writes a dated receipt onchain. You leave with a Form 8949-ready CSV.

Built for **Long Tail: a CoinGecko API Hackathon on Solana**, Consumer Apps track.

- **App:** _deploying, see [Run it](#run-it) for local use_
- **Example (read only):** open the app and press **See an example**, or go to `/#/w/<any Solana address>`
- **How it works, with sources:** the app's [How it works](src/ui/Method.tsx) page and [`docs/research`](docs/research)

| | | |
|---|---|---|
| ![Home](docs/screenshots/1-home.jpg) | ![Results](docs/screenshots/2-results.jpg) | ![Plan preview](docs/screenshots/3-preview.jpg) |

## Why this, why now

- **Most Solana wallets are sitting on losses.** SOL is down 79% from its $293 high and about 51% this year ($124.52 on 1 Jan, $60.88 on 9 Dec); TRUMP, WIF and BONK are down 96–99% from their highs (CoinGecko API, 9 Dec 2026). The Solana memecoin category shrank from about $25B to $1.66B.
- **Those losses are worth money, until 31 December.** A sale at a loss offsets your gains plus up to $3,000 of other income, and the rest carries forward. It only counts for 2026 if you sell in 2026.
- **The people holding them don't use tax tools.** Only 49% of US crypto users know when crypto is taxable, 83% use self-custody wallets and only 8% use a crypto tax tool (Coinbase × CoinTracker 2026 report). The one tax tool that executes harvests charges $199 a year (CoinTracker), and none of them sells dead memecoins for you. Rent reclaimers (Sol Incinerator, ClaimYourSol) charge 2–5% and know nothing about tax.
- **Nobody else in the hackathon is doing it.** Of ~950 public hackathon repos we checked on 9 Dec, four are tax reports and none harvests losses.

Research notes with every source: [demand and UX](docs/research/demand-and-ux.md), [US tax rules](docs/research/tax-rules.md), [Solana mechanics](docs/research/solana-mechanics.md).

## What it does

1. **Reads your year.** Every swap since 1 Jan 2025 (CoinGecko wallet trades, 30-day windows), every token transfer (wallet transfers), what you hold now (Solana RPC) and what it's worth and how liquid it is (CoinGecko onchain token data).
2. **Matches buys to sales the way the IRS now does.** Since 2025 basis is tracked wallet by wallet, first in, first out by default (Rev. Proc. 2024-28, Treas. Reg. §1.1012-1(j)). Multi-hop routes are merged into the swap you actually made. Coins that arrived by transfer have an unknown cost and are never counted.
3. **Sorts every coin:** sell for the loss, dead (no market), winner (leave it), cost unknown, empty account.
4. **Estimates the saving** with 2026 brackets (Rev. Proc. 2025-32), Schedule D netting, the $3,000 limit and carryforward, at the filing status and income band you pick. It also says when you've already used up the $3,000 this year.
5. **Shows you the plan before anything is signed:** a Jupiter quote for each sale, and a mainnet simulation of every clean-up transaction. Anyone can preview the plan for any address, no wallet needed.
6. **Does it in as few approvals as possible:** sales in groups of five per wallet prompt (Jupiter Swap API v2), then one prompt that burns dead coins, closes every emptied account (rent back to you) and adds the memo receipt.
7. **Gives you the file and the card:** a CSV in Form 8949 columns (box I short term, box L long term: self-custody swaps get no 1099-DA) and a shareable graveyard card.

### Rules it follows (and tells you about)

- **Sell, don't burn.** A sale, even for cents, makes a deductible capital loss. Burning a dead coin doesn't: abandoned or worthless crypto is a miscellaneous itemized deduction (CCA 202302011), now disallowed for good. So dead coins are buried only for their rent, and their "loss" is never counted.
- **Don't buy it back for 31 days.** The wash-sale rule doesn't cover crypto today, but H.R. 10357 would apply it to sales after 14 Sep 2026 if it passes.
- **Estimates only.** US federal, no state tax, not tax advice.

## How CoinGecko API is used

CoinGecko is where every number comes from. All calls go through an allow-listed proxy ([`api/_proxy.ts`](api/_proxy.ts)) so the key never reaches the browser.

| Endpoint | Used for |
|---|---|
| `GET /onchain/networks/solana/wallets/{address}/trades` | Every swap since 1 Jan 2025, in 30-day windows with cursor paging. Gives both sides of each swap with USD prices at the time, which become cost basis and sale proceeds. `is_anomalous` trades fall back to the stablecoin or SOL side. |
| `GET /onchain/networks/solana/wallets/{address}/transfers` | Token transfers in and out, so airdrops and moves between wallets get an unknown cost instead of a fake one, and FIFO queues stay right. |
| `GET /onchain/wallets/{address}/pnl` | CoinGecko's per-token average buy price for the wallet. Swaps signed by trading bots are missing from the trades endpoint but counted here, so for amounts with no matched swap we use it, marked **est. cost**. |
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | Current price, total pool reserve (liquidity), name, symbol and image for everything you hold. Under $500 of reserve means "dead". |

The tax engine is ours ([`src/core`](src/core)) and every computed figure is labelled as ours; the raw data is shown with "Data by CoinGecko API" wherever it appears.

## How Solana is used

- **Wallet connect and signing** through Wallet Standard (Phantom, Solflare, Backpack and others), with several transactions signed per prompt.
- **Sales** through Jupiter Swap API v2 (`/order` + `/execute`), selling each loser's full balance for USDC.
- **Clean-up transactions we build ourselves** with `@solana/kit`: `BurnChecked` and `CloseAccount` (classic SPL Token and Token-2022), at most 8 pairs per v0 transaction, rent always paid to the user's wallet. A test decodes every transaction and fails if it contains any other program or instruction ([`src/lib/txs.test.ts`](src/lib/txs.test.ts)).
- **Dry run**: every clean-up transaction is simulated on mainnet (`simulateTransaction`, no signature) before the user is asked to sign.
- **Receipt**: the last transaction carries a Memo (v4) like `lastcall:v1|year=2026|sold=7|buried=6|closed=37|loss=-800.12|csv=1a2b…`, a public, dated record that you sold before year end, fingerprinting your CSV.
- **Onchain data**: token accounts (`getTokenAccountsByOwner`, both token programs) for exact balances, rent, frozen accounts, close authorities and Token-2022 extensions.

Things it deliberately skips: accounts where another app holds the close authority (trading bots do this), frozen accounts, and Token-2022 accounts with withheld fees or confidential balances.

## Run it

Needs Node 22+ and pnpm, and a CoinGecko API key on the Analyst plan or above (the wallet endpoints need it; hackathon builders get one free).

```bash
git clone https://github.com/LeonardoRyuta/last-call && cd last-call
pnpm install
cp .env.example .env        # add COINGECKO_API_KEY
pnpm dev                    # http://localhost:5173
```

`pnpm dev` serves the app and the two API routes together. Press **See an example**, or paste any Solana address, to see a full analysis and plan preview read only. Connect a wallet to sell.

```bash
pnpm test                   # unit tests: FIFO lots, tax netting, CSV, transaction allow-list
LIVE=1 WALLETS=<addr>,<addr> pnpm vitest run   # live: scans real wallets, simulates clean-up on mainnet, quotes Jupiter
pnpm build                  # static app in dist/, functions in api/
```

### Deploy

The app is static; the only server code is two small functions in [`api/`](api) (CoinGecko proxy, RPC proxy) written against the Web Fetch API. On Vercel: import the repo, set `COINGECKO_API_KEY` (and optionally `SOLANA_RPC_URL`), deploy.

## Layout

| Path | What |
|---|---|
| `src/core/` | Pure engine: trade netting, per-wallet FIFO lots, analysis, 2026 tax estimate, Form 8949 CSV. Unit tested. |
| `src/lib/` | CoinGecko scan, Solana RPC, Jupiter, transaction building, dry run and execution, Wallet Standard. |
| `src/ui/` | React app. |
| `api/` | The proxy functions. Nothing is stored or logged. |
| `scripts/` | Live end-to-end check against mainnet. |
| `docs/research/` | The research behind the product, with sources. |

## What was built when

Everything in this repository was written from 9 Dec 2026, during the hackathon. [`src/core/trades.ts`](src/core/trades.ts) (parsing and netting CoinGecko wallet trades) is ported from [Tape](https://github.com/LeonardoRyuta/tape), our Trading-track entry, which we also built during this hackathon (from 4 Dec).

## Limits

- US federal tax only (Single or Married filing jointly). UK and German rules differ (no 30-day buyback in the UK; one-year exemption in Germany).
- SOL itself isn't harvested: native SOL deposits aren't visible to the transfers endpoint, so its basis can't be rebuilt.
- Lots bought before 2025 have no history here and show as unknown cost.
- Wallets trading more than 1,200 times a month are read up to that cap.

---

Estimates only, not tax advice. Last Call never holds your funds and charges no fee (Jupiter charges 0.1% on most sales).

Data by [CoinGecko API](https://www.coingecko.com/en/api).

MIT licensed.
