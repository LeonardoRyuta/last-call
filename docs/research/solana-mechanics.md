# Last Call: Solana mechanics research

Researched 9 Dec 2026. Docs were read live, and npm, mainnet RPC and the Jupiter API were probed directly. **Three findings change the brief:**

1. **Jupiter's Metis `/swap/v1` is deprecated.** It is superseded by **Swap API V2** (`/swap/v2/order` + `/execute`, or `/swap/v2/build`), and Ultra has been folded into V2.
2. **Rent is no longer 0.00203928 SOL.** SIMD-0437 step 2 is live. Mainnet `getMinimumBalanceForRentExemption(165)` now returns **1,488,440 lamports**.
3. **The new default Memo program is v4: `Memo4c2pN8afCj432Lb7RMVKi9PbQnnW7ewFFaV3oAH`.** `MemoSq4…` is now labelled "legacy v3".

---

## 1. Jupiter swap API

**Base URL:** `https://api.jup.ag`. `lite-api.jup.ag` is "progressively deprecated" ([migration](https://developers.jup.ag/docs/portal/migration.md)). An API key is **optional** and goes in the header `x-api-key`.

| Tier | Rate limit | `/swap/v2/execute` bucket |
|---|---|---|
| Keyless | 0.5 RPS (30/min) | 20 RPS |
| Free (key) | 1 RPS (60/min) | 50 RPS |

Source: [rate limits](https://developers.jup.ag/docs/api-rate-limit).

Browser CORS was verified live: `GET /swap/v2/order` keyless from `Origin: http://localhost:5173` returned 200. The preflight allows `content-type` and `x-api-key`. Never ship a key in the bundle. Put it behind the serverless proxy.

**Recommended: Swap V2 `/order` + `/execute`** ([docs](https://developers.jup.ag/docs/swap/order-and-execute.md)). This was formerly "Ultra"; the [migration](https://developers.jup.ag/docs/swap/migration/ultra-to-order.md) says "Update the base URL and you are done".

- It routes across Metis, JupiterZ, Dflow and OKX.
- Jupiter handles slippage (RTSE), priority fees and landing.
- **Jupiter platform fee:** 10 bps for most pairs, 50 bps for tokens younger than 24 h, 2 bps for SOL-stable. The live response shows `feeBps`.

```
GET https://api.jup.ag/swap/v2/order?inputMint=<MINT>&outputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=<raw u64>&taker=<WALLET>
```

Live response (BONK→USDC, trimmed; `transaction` is null because no `taker` was sent):

```json
{"inAmount":"100000000000","outAmount":"1880822","otherAmountThreshold":"1880822",
 "swapMode":"ExactIn","priceImpactPct":"-0.0029","feeBps":10,
 "platformFee":{"feeBps":10,"feeMint":"EPjF…Dt1v"},"transaction":null,"gasless":false,
 "router":"metis","requestId":"01a25aa0-4b1f-74dc-b0a6-68172a8c8159","mode":"ultra"}
```

- When `taker` is set, `transaction` holds a base64 unsigned tx (v0 by default). `""` together with `errorCode`/`errorMessage` means a quote exists but no tx could be built.
- Sign the tx with `solana:signTransaction`, not signAndSend, then:

```
POST https://api.jup.ag/swap/v2/execute   {"signedTransaction":"<base64>","requestId":"<id>"}
→ {"status":"Success"|"Failed","signature":"…","code":0,"totalInputAmount":"…","totalOutputAmount":"…"}
```

- **Batching:** there is no batch endpoint, and each `/order` returns one tx. You can still fetch N orders, sign all N in **one wallet prompt** with a variadic `signTransaction` call (§5), then POST each to `/execute`. `/execute` validates that the tx is unmodified, so **you cannot append a memo to an `/order` tx**.

**Alternative: `/swap/v2/build`** ([docs](https://developers.jup.ag/docs/swap/build/index.md)).

- It returns raw instructions, and **Jupiter charges no swap fee**.
- It is Metis-only. You land the tx yourself (or via `/submit`) and can add your own instructions, so a memo can go in the swap tx.
- Params: `inputMint, outputMint, amount, taker, slippageBps` (default 50), `maxAccounts` (64), `transactionVersion`.
- Response: `computeBudgetInstructions, setupInstructions, swapInstruction, cleanupInstruction, otherInstructions, addressesByLookupTableAddress, blockhashWithMetadata`.
- Simulate first, then set CU limit = 1.2 × units used.

**Legacy, deprecated: `/swap/v1/quote` + `/swap/v1/swap`** ([quote](https://developers.jup.ag/docs/swap-api/get-quote), [swap](https://developers.jup.ag/docs/swap-api/build-swap-transaction)).

- Quote params: `inputMint, outputMint, amount, slippageBps, restrictIntermediateTokens=true, onlyDirectRoutes, maxAccounts=64, asLegacyTransaction, platformFeeBps, feeAccount`.
- Swap body: `{quoteResponse, userPublicKey, wrapAndUnwrapSol, dynamicComputeUnitLimit:true, dynamicSlippage:true, prioritizationFeeLamports:{priorityLevelWithMaxLamports:{maxLamports:1000000, priorityLevel:"veryHigh"}}}`.
- Swap response: `{swapTransaction:"<base64 v0>", lastValidBlockHeight, prioritizationFeeLamports, computeUnitLimit, simulationError}`.
- Don't build new code on it.

**Scanning tip:** at 0.5–1 RPS, don't quote every token. Pre-filter with CoinGecko prices, then call `/order` only for candidates. A null route, or `outAmount` worth less than the fees, means "dead → burn".

## 2. Burn + close (Token vs Token-2022)

**Packages** (npm, 9 Dec 2026):

| Package | Version | Notes |
|---|---|---|
| `@solana/kit` | 8.6.0 | |
| `@solana-program/token` | 0.18.0 | peer `@solana/kit ^8.5` |
| `@solana-program/token-2022` | 0.20.2 | also peers on `@solana/zk-sdk ^0.5.4` (WASM; exports `./web` and `./bundler`), so Vite may need `vite-plugin-wasm` |
| `@solana-program/memo` | 0.16.0 | |
| `@solana-program/compute-budget` | 0.20.0 | |

All are pure ESM and browser-friendly. Note that `@solana/web3.js@latest` is now **3.2.1, a compat layer over kit**. The v1 line ends at 1.99.0, and `@solana/spl-token` is at 0.4.15.

Program IDs:

- Classic Token: `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`
- Token-2022: `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`

Burn, BurnChecked and CloseAccount have **identical layouts in both programs**. To avoid the zk-sdk WASM dependency, you can build them with `@solana-program/token` and override `programAddress`:

```ts
import { getBurnCheckedInstruction, getCloseAccountInstruction } from '@solana-program/token';
import { getHarvestWithheldTokensToMintInstruction } from '@solana-program/token-2022'; // only if needed

const programAddress = acct.owner; // Tokenkeg… or Tokenz… (the account's program owner)
const ixs = [
  getBurnCheckedInstruction({ account: acct.pubkey, mint: acct.mint, authority: walletSigner,
                              amount: acct.amount, decimals: acct.decimals }, { programAddress }),
  getCloseAccountInstruction({ account: acct.pubkey, destination: wallet, owner: walletSigner },
                             { programAddress }),
];
```

With web3.js v1 + spl-token, the equivalents are `createBurnCheckedInstruction(acct, mint, owner, amount, decimals, [], programId)` and `createCloseAccountInstruction(acct, owner, owner, [], programId)`.

**Rules**, verified in the [token-2022 `process_close_account`](https://github.com/solana-program/token-2022/blob/main/program/src/processor.rs):

**Closing:**

- A non-native account needs `amount == 0` (`NonNativeHasBalance`). Destination ≠ source.
- **Who can close:** `close_authority` if set, otherwise the owner.
- **Where rent goes:** *all* the account's lamports go to `destination`. Use the user's wallet.
- **Extensions that block closing (Token-2022):**
  - `TransferFeeAmount.withheld_amount > 0` blocks closing. Prepend the permissionless `HarvestWithheldTokensToMint({mint, sources:[acct]})`.
  - A `ConfidentialTransferAccount` with pending or available balance blocks closing, and so does `ConfidentialTransferFeeAmount`. These need ZK proofs, so **skip** them.

**Burning:**

- Burn fails if the account is **frozen** (`AccountFrozen`, e.g. from DefaultAccountState=Frozen).
- Burn fails if the mint is **paused** (`MintPaused`).
- Burn fails if the mint has **PermissionedBurnConfig** (a standard burn returns `InvalidInstruction`).
- Burn fails if the mint has been **closed**, since there is no mint account left.
- Classify all of these as "stuck" in the dry run.
- Non-transferable tokens *can* be burned and closed.

**Rent** (live mainnet `getMinimumBalanceForRentExemption`):

| Data length | Lamports |
|---|---|
| 0 bytes | 650,240 |
| **165 bytes** | **1,488,440 (≈0.00148844 SOL)** |
| 170 bytes (T22 + ImmutableOwner) | 1,513,840 |
| 300 bytes | 2,174,240 |

That is (128 + len) × 5,080. SIMD-0437 cuts `lamports_per_byte` from 6,960 toward 696 in five steps; step 2 (5,080) is live, and later steps are tied to Agave 4.4 ([upgrade page](https://solana.com/upgrades/reduced-rent)). **Close returns the account's actual lamports**, so older accounts still pay back ~0.00203928 SOL each. Show the real `lamports` per account (from `getAccountInfo`/`getTokenAccountsByOwner`) and never hard-code the figure.

Bonus: for accounts the user keeps, p-token's `WithdrawExcessLamports` (`getWithdrawExcessLamportsInstruction`) can return the over-deposit. This is unverified for this use, so test it on devnet.

## 3. Batch size

Measured by compiling real v0 txs with kit 8.6. Setup: fee payer, ComputeBudget limit+price, classic token, BurnChecked + CloseAccount, fresh account+mint per pair, no ALT.

| Pairs | 1 | 8 | 10 | 11 | 12 |
|---|---|---|---|---|---|
| bytes (no memo) | 307 | 916 | 1090 | **1177** | 1264 ✗ |
| bytes (+65-char memo) | 403 | 1012 | **1186** | 1273 ✗ | |

- **87 bytes per pair.** Adding Token-2022 to the same tx costs +32 bytes. A close-only (zero balance) entry costs ~39 bytes.
- ALTs don't help, because every account is unique.
- **CU:** classic Token is now **p-token** (SIMD-0266, live on mainnet since about May 2026) at burn_checked 136, close 125 (was 4,754 / 2,916) ([Helius](https://helius.dev/blog/solana-p-token)). Token-2022 is still ~5k + ~3k. Size, not CU, is the limit.
- **Recommendation:** **8 pairs per tx** (headroom for Token-2022, harvest, memo). Set CU limit = simulated × 1.2, or ~15k per T22 pair and ~2k per classic pair.
- **Transaction v1** (SIMD-0296/0385) has been live since 15 Sep 2026: 4,096 bytes and ≤64 inline addresses, so ~25 pairs. Wallet support is uneven (Backpack first), so check `supportedTransactionVersions.includes(1)` and fall back to v0 ([Chainstack](https://docs.chainstack.com/docs/solana-transaction-v1.md)).

## 4. Memo program

| Program | Address | Status |
|---|---|---|
| **v4 (Pinocchio)** | `Memo4c2pN8afCj432Lb7RMVKi9PbQnnW7ewFFaV3oAH` | default `MEMO_PROGRAM_ADDRESS` in `@solana-program/memo` 0.16.0; executable on mainnet, checked via RPC |
| v3 | `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` | still works, now labelled legacy ([constants.ts](https://github.com/solana-program/memo)) |

- **Signers:** none required. Any accounts you pass *must* be signers. Include the wallet as a signer so the receipt is provably "signed by" the user.
- **Length:** no hard cap; the limits are tx size and CU. v3 handled ≤566 bytes unsigned in 200k CU, and a 32-byte memo with up to 12 signers ([SPL docs](https://spl.solana.com/memo)). CU scales with length. The v4 cost is not published, so simulate.
- **Format:** data must be valid UTF-8. Keep the receipt ≤ ~100 bytes, e.g. `lastcall:v1|sold=3|burned=5|closed=8|rent=11907520|fee=0`.

```ts
import { getAddMemoInstruction } from '@solana-program/memo';
getAddMemoInstruction({ memo, signers: [walletSigner] });
```

## 5. Wallet Standard without wallet-adapter

`@wallet-standard/app` 1.1.1 and `@solana/wallet-standard-features` 1.5.0 define these features:

- `standard:connect`
- `solana:signTransaction`, which is **variadic**: `(...inputs) => outputs[]`
- `solana:signAndSendTransaction`
- **`solana:signAndSendAllTransactions`** (new, with `mode: 'parallel'|'serial'`)
- `solana:signMessage`, `solana:signIn`, `solana:signOffchainMessage`

**There is no `solana:signAllTransactions` feature.** That name exists only in the legacy adapter API. The standard equivalent is calling `signTransaction(in1, in2, …)` with several inputs, which Phantom, Solflare and Backpack present as one approval. Verify on each wallet. Each feature exposes `supportedTransactionVersions: ('legacy'|0|1)[]`.

```ts
import { getWallets } from '@wallet-standard/app';
import { getTransactionEncoder, getTransactionDecoder, compileTransaction,
         getBase64Decoder, getBase58Decoder } from '@solana/kit';

const { get, on } = getWallets();
const solWallets = () => get().filter(w => w.chains.includes('solana:mainnet')
  && 'solana:signTransaction' in w.features);
on('register', () => render(solWallets()));

const { accounts } = await wallet.features['standard:connect'].connect();
const account = accounts[0];

// kit: message -> compiled -> wire bytes (Uint8Array)
const wire = (msg) => new Uint8Array(getTransactionEncoder().encode(compileTransaction(msg)));
// web3.js v1: versionedTx.serialize()   // jupiter: Uint8Array.from(atob(b64), c => c.charCodeAt(0))

const outs = await wallet.features['solana:signTransaction'].signTransaction(
  ...msgs.map(m => ({ account, chain: 'solana:mainnet', transaction: wire(m) })));   // ONE prompt
const signed = outs.map(o => o.signedTransaction);
const b64 = getBase64Decoder().decode(signed[0]);   // for rpc.sendTransaction / Jupiter /execute
// signAndSendTransaction returns {signature: Uint8Array} -> getBase58Decoder().decode(sig)
```

In kit, the wallet is only a fee payer address. Use `createNoopSigner(address(account.address))` as the `authority`/`owner` signer when building instructions.

## 6. RPC from the browser

**`api.mainnet-beta.solana.com` returns `403 Access forbidden` to any request with a browser `Origin` header.** This was tested with `localhost:5173` and a `*.vercel.app` origin. Without an Origin it allows `getTokenAccountsByOwner` (headers: `method-limit 10`, `rps-limit 250`, `conn-limit 40`), but it is **unusable from a browser.**

Options:

- **Route RPC through the serverless proxy.** An allow-list of methods, with the key server-side, is the cleanest.
- **A provider key restricted to your domain.** Helius Free gives 1M credits/mo, 10 RPC rps, 1 `sendTransaction`/s and 2 DAS rps ([pricing](https://www.helius.dev/pricing)). Triton, QuickNode and others have similar tiers.

Calls you'll need:

- Use `getTokenAccountsByOwner` twice (once per program ID) with `jsonParsed`. Its `tokenAmount`, `extensions` (withheld fees, state frozen) and `lamports` give you everything for the dry run.

**Blockhash and confirmation:**

1. Call `rpc.getLatestBlockhash({commitment:'confirmed'})` right before prompting the wallet. A blockhash stays valid for ~150 blocks (~60–90 s). Re-fetch if the user lingers.
2. After signing, send with `rpc.sendTransaction(b64, {encoding:'base64', preflightCommitment:'confirmed', maxRetries:0n})`.
3. Poll `getSignatureStatuses` every ~1.5 s until the status is `confirmed`. Rebroadcast the same bytes every ~2 s.
4. Stop when `getBlockHeight() > lastValidBlockHeight` and mark the tx expired. This avoids needing WebSocket subscriptions through the proxy.
5. Run `simulateTransaction` (`sigVerify:false, replaceRecentBlockhash:true`) during the dry run to get CU and errors before any prompt.

## 7. Existing tools and the trust landscape

| Tool | Fee | Notes |
|---|---|---|
| **Sol Incinerator** | ≈1.93% of reclaimed rent (pays 0.002 SOL per legacy account) | Default "Fun Mode" closes empty accounts only; destructive burns are in Pro Mode ([own comparison, May 2026](https://sol-incinerator.com/blog/sol-incinerator-vs-claimyoursol-vs-unclaimedsol)) |
| **ClaimYourSol** | 5% (was 20%) | |
| **Unclaimed SOL** | greater of 2% or the amount above 0.002 SOL | |
| **Phantom** | no fee stated | Built-in burn is per token, one at a time; official doc not found |
| **Step Finance** | not verified | |
| **Jupiter `/order`** | 10–50 bps | Applies to our sells; disclose it. `/build` has no Jupiter fee |

Other fee claims floating around (0.5%, 5–10%, 15%) come from promotional or competitor pages.

**Incidents:**

- Fake reclaimers are flagged as live drainers: `solclaimer.app` (PhishDestroy) and `solburner.claims` ([MalwareTips](https://tools.malwaretips.com/url-scan/solclaimer.app)).
- Mandiant tracked **CLINKSINK** drainer campaigns stealing SOL via fake airdrop/claim pages ([Google Cloud](https://cloud.google.com/blog/topics/threat-intelligence/solana-cryptocurrency-stolen-clinksink-drainer-campaigns)).
- The common technique is owner reassignment (`SetAuthority` on token accounts) or `Assign` hidden in a "close accounts" batch ([dev.to](https://dev.to/ohmygod/anatomy-of-a-solana-wallet-drainer-owner-reassignment-durable-nonces-and-blinks-phishing-50a8)).

**Pitch hook:** "zero fee, open source, every tx simulated and decoded in a dry run, only Burn/Close/Harvest/Memo + Jupiter instructions, rent always sent to *your* wallet, no SetAuthority/Assign ever". Add a CI test that asserts the instruction allow-list.

---

## Implementation recipe

1. **Stack:** `@solana/kit@8.6`, `@solana-program/{token@0.18,memo@0.16,compute-budget@0.20}`, `@wallet-standard/app@1.1`, and `@solana-program/token-2022` only for harvest (or hand-encode it).
2. **Proxy** (serverless): `/rpc` forwards an allow-list of JSON-RPC methods to Helius or another provider. `/jup/*` forwards to `api.jup.ag/swap/v2` and adds `x-api-key`.
3. **Connect:** `getWallets()` → filter on `solana:mainnet` and `solana:signTransaction` → `standard:connect`.
4. **Scan:** call `getTokenAccountsByOwner` for both programs → join with CoinGecko prices → classify each account:
   - **sell:** a Jupiter `/order` route with `outAmount` worth more than the fees
   - **burn+close:** no route or dust
   - **close-only:** zero balance
   - **stuck:** frozen, paused, permissioned-burn, confidential, or mint closed
5. **Dry run:**
   - Fetch `/order?taker=` for each sell. Build burn/close txs, 8 pairs per v0 tx (harvest first if fees are withheld, memo in the last tx).
   - Simulate every tx.
   - Show: amounts, rent per account from real `lamports`, Jupiter `feeBps`, our fee = 0, and the decoded instruction list.
6. **Execute:**
   - Fetch a fresh blockhash and rebuild.
   - **One** `signTransaction(...all)` prompt for the Jupiter orders plus the burn/close txs.
   - Jupiter txs → `/execute` (≤50 RPS). Our txs → `sendTransaction` base64, then poll statuses against `lastValidBlockHeight`.
   - If the user waits too long, Jupiter orders may expire, so re-order on failure.
7. **Receipt:** v4 memo `lastcall:v1|…` signed by the wallet, in the final burn tx or in its own tx. Link to the explorer.
8. **Later:** use tx v1 (~25 pairs/tx) when `supportedTransactionVersions` includes `1`.
