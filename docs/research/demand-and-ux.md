# Last Call: demand, competitor and UX research

Researched 9 Dec 2026. Market numbers come from the CoinGecko public API, pulled 2026-12-09 11:41 UTC. Some sources could not be fetched (CoinTracker pages returned 403, and Reddit blocks the research tools). Those gaps are noted where they matter.

## 1. Demand evidence

**Market drawdown (CoinGecko `/coins/markets` and `/coins/categories`, 9 Dec 2026)**
- SOL is at $60.88, which is 79.2% below its $293.31 all-time high (19 Jan 2025). It is down 54.3% over 1 year. On 1 Jan 2026 it was $124.52 (CoinGecko `/coins/solana/history`), so it is down about 51% year to date.
- BTC is at $48,677, which is 61.4% below its $126,080 ATH (6 Oct 2025). It is down 46.1% over 1 year.
- Solana memecoins from their ATHs: TRUMP -99.0%, WIF -97.6%, BONK -96.8%.
- The "Solana Meme" category market cap is now $1.66B. The Motley Fool reported the Solana memecoin market at about $25B in Dec 2024, so that is roughly a 93% drop: https://www.fool.com/investing/2026/05/09/down-48-in-6-months-is-there-any-hope-for-solana/
- In Dec 2025, Bloomberg reported that advisers saw "more tax-loss harvesting in digital assets than in previous years". BTC was down only 30% at that point: https://www.accountingtoday.com/articles/bitcoins-slide-sets-up-an-unusual-tax-harvesting-opportunity

**Dead tokens**
- Solidus Labs (May 2025) found that 98.6% of Pump.fun tokens collapsed into pump-and-dumps. More than 7M tokens were deployed and only about 97k kept over $1k of liquidity: https://www.soliduslabs.com/reports/solana-rug-pulls-pump-dumps-crypto-compliance
- A 2026 arXiv paper detected 76,469 rug-pull tokens in H1 2025: https://arxiv.org/html/2603.24625v1

**Tax-awareness gap (Coinbase × CoinTracker 2026 Crypto Tax Readiness Report, n=3,000 US users, Sep–Oct 2025)**
- Only 49% correctly know when crypto is taxable.
- 83% use self-custody.
- Only 8% use crypto-specific tax tools. 78% use general tax software.
- Sources: https://cointelegraph.com/news/half-crypto-users-misunderstand-tax-rules-survey and https://www.cointracker.io/2026-crypto-tax-report (the report page itself returned 403).
- The same report found 76% see cost-basis tracking as a problem, but only 35% have ever adjusted their basis: https://tax.thomsonreuters.com/news/crypto-users-want-to-comply-but-knowledge-gaps-persist-survey-finds/

**Harvestable-loss data.** I found no credible published average. KoinX states that "no authoritative aggregate figure exists": https://www.koinx.com/stats/crypto-tax-loss-harvesting-statistics. The only number I found is "$1,200 average reduction". It comes from a CoinLaw page with no method (https://coinlaw.io/coinledger-statistics/), so do not quote it. I also found no Google Trends data. Instead, show the user's own number in the demo.

**Rent locked in empty accounts.** There is no network-wide figure. Dune's `solana_utils.latest_balances` table could produce one: https://docs.dune.com/data-catalog/curated/balances/solana-latest-balances
- Per account, the rent is about 0.00204 SOL.
- Solana Compass says accounts opened after Sep 2026 hold 0.00149 SOL. I have not verified this: https://solanacompass.com/tools/solana-token-account-rent-reclaim
- Claim Your Sol says it has closed more than 58M accounts: https://solanacompass.com/projects/claim-your-sol
- I found no aggregate totals for Sol Incinerator.

**User pain (verbatim).** Reddit was unreachable, so these quotes come from the public Koinly forum.
- "I purchases a few tokens on the Solana chain in 2022 that have gone away… the website for both projects are gone." The user then asked whether to leave them or mark them "LOST". Bryan, Feb 2023: https://discuss.koinly.io/t/what-to-do-with-a-few-coins-that-go-to-zero/16761
- "I have several coins that no longer have a value and cannot be swapped (no liquidity)." Rie_Kumar, Feb 2024: https://discuss.koinly.io/t/how-to-report-coins-that-lost-all-value-and-means-of-exchange/19660
- "tokens that have become literally valueless and can no longer be traded on exchanges." Alvo, Mar 2024: https://discuss.koinly.io/t/how-to-report-losses-from-tokens-that-went-to-0/20118
- "I have a dead token affecting my Crypto Tax Summary by 1M$." The suggested workaround was to sell it to a family member for $1: https://discuss.koinly.io/t/how-to-sell-a-dead-token-blocking-the-tax-summary-cannot-sell-a-dead-coin/13902
- Koinly feedback board: Pump.fun trades are left with "Missing market price" errors: https://feedback.koinly.io/bug-reports-public/p/solana-api-some-trades-with-fee-refunds-other-fees-are-not-merged-memecoins

**Critical product insight: sell first, burn last**
- Under US rules a price drop alone is not deductible. A sale is what realizes the capital loss.
- The IRS (CCA 202302011) treats abandonment or worthlessness as a miscellaneous itemized deduction: https://gordonlaw.com/learn/claiming-tax-losses-for-worthless-cryptocurrency/
- The One Big Beautiful Bill Act (2025) made the suspension of that deduction permanent: https://tax.thomsonreuters.com/news/what-obbb-means-for-your-clients-itemized-deductions-2/
- So **burning likely gives no tax deduction**, while **selling for any amount, even dust, via Jupiter does**. Last Call should always try a Jupiter sale first. It should burn only tokens with no route, and label that step "reclaims rent; tax benefit unlikely".
- The wash-sale rule still does not apply to spot crypto. H.R. 10357 would change that, and it passed Ways and Means 38-5 on 16 Sep 2026: https://www.dextools.io/tutorials/does-the-wash-sale-rule-apply-to-crypto-guide-2026 and https://tokentax.co/blog/wash-sale-trading-in-crypto
- The deduction limit is a $3,000 offset against ordinary income per year, with the rest carried forward: https://www.betterment.com/tax-loss-harvesting

## 2. Competitor teardown

| Product | Price | Executes trades? | Solana memecoins | Weaknesses |
|---|---|---|---|---|
| CoinTracker | Prime $199/yr; Ultra $599/yr. TLH is only on these tiers. | Yes: swaps from self-custody wallets inside the app ([support](https://support.cointracker.io/hc/en-us/articles/25293168185105-Tax-loss-harvesting), [plans](https://sanity.cointracker.io/plans)) | Partial. Users report missing SPL entries ([feedback](https://feedback.cointracker.io/product-feedback/p/missing-nft-spl-entries-in-trade-transaction-on-solana-blockchain)) | TLH costs $199. Reviewers report decimal and price errors ([SourceForge](https://sourceforge.net/software/product/CoinTracker)) |
| Koinly | TLH dashboard is free; paid plans cover the report | No: it only simulates sales ([blog](https://koinly.io/blog/best-free-crypto-tax-loss-harvesting-tool/)) | Yes, but Pump.fun trades show "missing market price" | Fixing errors by hand "exceeds tax prep benefit" ([feedback](https://feedback.koinly.io/feature-requests/p/koinly-significant-data-inaccuracies-time-spent-fixing-exceeds-tax-prep-benefit)) |
| CoinLedger | Hobbyist $49 / Investor $99 / Pro $199 (by transaction count) ([toolradar](https://toolradar.com/tools/coinledger/pricing)) | No. It ran a free "NFT Loss Harvestooor" for NFTs | Yes | Reports only. Pricing is gated by transaction count, which hurts memecoin traders |
| TokenTax | $49–65 Basic up to $3,499 VIP ([comparedge](https://comparedge.com/tools/tokentax/pricing)) | No | Generic | No free tier. Aimed at CPA-assisted users |
| Awaken Tax | Free up to 100 tx; $99 for 300; $199–399 for 1k–5k; Whale $599+ ([pricing](https://awaken.tax/pricing)) | No | Best in class: built for Solana, with Pump.fun guides ([guide](https://awaken.tax/media/article/pump-fun-taxes)) | Weak on non-Solana chains. Reports only ([MadeOnSol](https://madeonsol.com/tools/awaken)) |
| Summ | About $49 to $499/yr. TLH needs the Investor tier or higher ([CryptoSlate](https://cryptoslate.com/crypto-tax-software/summ-review/)) | No. It flags losses for manual harvesting | Yes, but escrowed NFT sales need fixing by hand | No dedicated TLH dashboard |
| Sol Incinerator | About 1.93% of reclaimed rent ([comparison](https://sol-incinerator.com/blog/sol-incinerator-vs-claimyoursol-vs-unclaimedsol)) | Burns and closes accounts only | Yes | No tax awareness. Burns that destroy assets are tucked into "Pro Mode". ClaimYourSol charges 5% |
| Junk.fun | Transaction fees not disclosed | Swaps dead memecoins and NFTs to SOL ([Alchemy](https://www.alchemy.com/dapps/junk-fun)) | Yes | **Closest overlap with Last Call.** No cost basis, no tax framing, no CSV |

**"Sell for a penny" services**
- Unsellable buys NFTs at about a penny each, plus a 0.002 ETH fee per NFT (capped at 0.08 ETH). It says it has helped users realize $4.2M of losses ([BeInCrypto](https://beincrypto.com/unsellable-nfts-app-launched-help-tax-write-offs), [Decrypt](https://decrypt.co/211186/got-worthless-nfts-startup-buys-jpegs-penny-harvest-tax-losses)). It is Ethereum only.
- harvest.art buys NFTs and ERC-20s for 1 gwei and issues receipts. It covers 9 EVM chains, **but not Solana** ([harvest.art](https://harvest.art/)).
- Solana has no tax-framed buyer of last resort. This is the gap Last Call fills, using Jupiter dust sales plus a receipt CSV.

## 3. UX patterns for explaining tax to beginners

- **Wealthfront** reframes a loss as a gain: "Tax-Loss Harvesting helps turn a dip in the market into a tax deduction." It explains the idea with pie slices, and the disclaimer is "Tax-Loss Harvesting benefits will vary. Wealthfront doesn't provide tax advice." https://www.wealthfront.com/tax-loss-harvesting
- **Betterment** uses the headline "Keep more of what you earn." Its explanation is "We turn a market dip into a potential tax benefit." It states the limit plainly: "Losses can offset unlimited capital gains and up to $3,000 of regular income per year." Disclaimers: "Betterment does not provide tax advice. TLH is not suitable for all investors." and "Information is educational only and not investment or tax advice." https://www.betterment.com/tax-loss-harvesting and https://www.betterment.com/resources/tax-loss-harvesting-methodology
- **Robinhood** uses a named person in its example ("Layla decides to sell Stock A…") and the framing "like finding a silver lining." Disclaimer: "This article is only for informational purposes. Robinhood does not provide tax advice. Please consult a tax professional." https://robinhood.com/us/en/learn/articles/4Lu7dxvBnQZT8tO5M7u5QL/what-is-tax-loss-harvesting

**Patterns to borrow**
- Give one number in large type: "You could save about $X".
- Use the word "potential".
- Explain with one analogy and one named example.
- State the $3,000 limit in plain words.
- Make the disclaimer short, in the first person, and right next to the call to action. Suggested wording: "Estimates only. Last Call doesn't provide tax advice. Check with a tax professional."
- Do not tell users that burning a token creates a deduction.

## 4. What wins

- **Colosseum:** the demo should run under 3 minutes and use Loom rather than slides. Build toward the user's "aha" moment, and include traction or user feedback: https://blog.colosseum.com/how-to-win-a-colosseum-hackathon/
- **Colosseum mistakes to avoid:** buzzwords, flashy visuals with little substance, being vague, and "failing to explain Solana integration clearly". "A clear and well-structured narrative is more valuable than professional video editing.": https://blog.colosseum.com/perfecting-your-hackathon-submission/
- **CoinGecko MCP Hackathon 2025:** most winners were consumer products with low-friction interfaces, and they presented data through metaphors (weather, maps). "Most Useful" went to a trading simulator: https://www.coingecko.com/learn/mcp-hackathon-winners-2025
- **Cypherpunk 2025:** the Consumer track went to Capitola, a meta-aggregator of prediction markets. It won by simplifying something messy behind one interface: https://blog.colosseum.com/announcing-the-winners-of-the-solana-cypherpunk-hackathon/
- **Long Tail rule:** every screen that shows CoinGecko data must say "Data by CoinGecko API". Submissions are due 15 Dec: https://solanacompass.com/news/solana-perps-and-prediction-markets-hackathon-offers-51k-as-superteam-and-coingecko-open-the-long-tail-hackathon

**3-minute demo structure**
1. 0:00–0:20: Hook. "SOL is down 79% from its high, and 22 days are left in the tax year."
2. 0:20–1:40: Live run on a real wallet. Connect, see the losses, see "you could save $X", tap one button to sell through Jupiter, then reclaim the rent.
3. 1:40–2:20: The CSV and the graveyard card.
4. 2:20–2:50: How the CoinGecko endpoints and Solana work, shown with on-screen labels.
5. 2:50–3:00: Ask and vision.

## 5. Names

| Name | Conflicts found |
|---|---|
| **Last Call** (recommended) | No crypto app or GitHub repo uses it. One collision: a Pump.fun memecoin "LASTCALL / Trump Last Call" (https://dexrabbit.bitquery.io/solana/token/JBiuzzHEuWMs2xPdPyksoQPe1yZvoWJmR7WJWkRnpump). Unrelated non-crypto repos also use it (Last Call BBS, a webpack plugin). Low risk; if it shows up in token search, add a note such as "not affiliated with the $LASTCALL token". |
| Bag Burial | No hits on the web or GitHub. Memorable, but jargon-heavy for beginners. |
| Write-Off | Generic and hard to trademark. A writing-contest app on GitHub already uses it. |
| Grave / Graveyard | Avoid. The GitHub repo `gravefun` has the same pitch ("bury dead bags, get sol back"), and Solana's "Graveyard Hack" also uses the name. |
| Harvest | Avoid. harvest.art is a direct tax-loss service. |

**Recommended tagline:** "Sell your losers before the year ends. Keep the tax break and the SOL."

## Pitch facts we can quote in README/demo

| Fact | Source |
|---|---|
| SOL is down 79% from its $293 ATH and 54% over the past year (9 Dec 2026) | CoinGecko API `/coins/markets` |
| SOL is down about 51% year to date ($124.52 → $60.88) | CoinGecko API `/coins/solana/history` |
| BTC is down 61% from its $126k ATH | CoinGecko API |
| TRUMP -99%, WIF -97.6%, BONK -96.8% from their ATHs | CoinGecko API |
| The Solana memecoin category fell from about $25B (Dec 2024) to $1.66B | Motley Fool; CoinGecko `/coins/categories` |
| 98.6% of Pump.fun tokens collapsed into pump-and-dumps | Solidus Labs, May 2025 |
| Only 49% of US crypto users know when crypto is taxable | Coinbase × CoinTracker 2026 report |
| 83% of US crypto users use self-custody; only 8% use crypto tax tools | Same report (via Cointelegraph) |
| CoinTracker charges $199/yr for tax-loss harvesting | CoinTracker plans |
| No Solana service buys dead tokens for a tax receipt; harvest.art covers 9 EVM chains only | harvest.art |
| Losses offset unlimited gains plus $3,000 of income per year, with the rest carried forward | Betterment / IRS |
| Wash-sale rules don't apply to spot crypto (as of Nov 2026) | TokenTax; DEXTools |
| An empty token account locks about 0.002 SOL of rent | Sol Incinerator; CoinGecko Learn (https://www.coingecko.com/learn/what-are-solana-token-accounts) |
| Claim Your Sol says it has closed more than 58M accounts | Solana Compass |
| Unsellable says it has helped realize $4.2M in NFT losses | BeInCrypto / Rarity Sniper |
