# Last Call: US crypto tax-loss harvesting rules (research as of 9 Dec 2026)

Not tax advice. Primary sources (IRS.gov, statute/CFR, govinfo, House Ways & Means bill text) were opened and quoted; secondary sources are marked.

## 1. Per-wallet basis and lot relief (TD 10000, Rev. Proc. 2024-28)

- **Per wallet from 1 Jan 2025.** Treas. Reg. §1.1012-1(j), added by TD 10000, applies "to all acquisitions and dispositions of digital assets on or after January 1, 2025" ((j)(6)). It covers assets held "in a single unhosted wallet or in a hosted wallet provided by a person other than a broker" ((j)(1)). Rev. Proc. 2024-28 says these rules "apply the specific identification or FIFO rules to units held within a single wallet or account". The old "universal or multi-wallet approach" is gone.
- **Default for self-custody is FIFO within the wallet.** Units leave "in order of time from the earliest date" of acquisition ((j)(1)). A transfer into the wallet does not reset the acquisition date.
- **Specific ID in a self-custodied wallet.** The taxpayer must record which units are sold on their own books "no later than the date and time of the sale" ((j)(2)), by purchase date/time or price, and keep records. The rule needs a record made at the time of sale; it cannot be chosen afterwards.
- **Transition.** Rev. Proc. 2024-28 let taxpayers allocate unused basis to each wallet "as of January 1, 2025". A specific-unit allocation had to be done before the earlier of the first 2025 sale of that asset or the 2025 return due date. A global allocation had to be described "before January 1, 2025". The allocation is "irrevocable". Notice 2025-07's relief for broker-custodied units covered only 1 Jan–31 Dec 2025.
- **What the app should do.** Use per-wallet FIFO by default. Offer specific ID only if the app records the user's chosen lots with a timestamp before the swap is signed, so the record is contemporaneous. Let the user export that record.

## 2. Short-term vs long-term, netting, and the $3,000 limit

- An asset held "more than one year" gives a long-term result. A short-term capital loss comes from an asset "held for not more than 1 year" (IRC §1222).
- **Netting (IRC §1222).** First, short-term gains and losses are netted against each other, and long-term gains and losses against each other. Then the two nets offset each other. "Net capital gain" means "the excess of the net long-term capital gain … over the net short-term capital loss".
- **Limit.** A net loss reduces ordinary income by up to "the lesser of $3,000 ($1,500 if married filing separately)" (Topic 409). The rest carries forward with no time limit and keeps its character: §1212(b)(1)(A)/(B) carries "the excess of the net short-term capital loss over the net long-term capital gain" forward as short-term, and the long-term equivalent forward as long-term.

## 3. 2026 rates (Rev. Proc. 2025-32, OBBBA-amended)

The seven rates are unchanged (OBBBA made the TCJA rates permanent). Taxable-income thresholds for 2026:

| Rate | Single | MFJ |
|---|---|---|
| 10% | ≤ $12,400 | ≤ $24,800 |
| 12% | > $12,400 | > $24,800 |
| 22% | > $50,400 | > $100,800 |
| 24% | > $105,700 | > $211,400 |
| 32% | > $201,775 | > $403,550 |
| 35% | > $256,225 | > $512,450 |
| 37% | > $640,600 | > $768,700 |

2026 standard deduction: $16,100 single, $32,200 MFJ.

**Long-term capital gains** (Rev. Proc. 2025-32 §4.03, "Maximum Zero Rate Amount" / "Maximum 15% Rate Amount"):

| Status | 0% up to | 15% up to | 20% above |
|---|---|---|---|
| MFJ | $98,900 | $613,700 | $613,700 |
| Single | $49,450 | $545,500 | $545,500 |
| HoH | $66,200 | $579,600 | $579,600 |
| MFS | $49,450 | $306,850 | $306,850 |

**NIIT.** A "3.8 percent" tax applies above MAGI of $200,000 (single/HoH), $250,000 (MFJ) and $125,000 (MFS). These are statutory amounts and are not indexed for inflation.

## 4. Wash sales and digital assets (status 9 Dec 2026)

- **Current law.** §1091 applies only to a loss on "shares of stock or securities". Nothing has been enacted to extend it to crypto, so today you can sell at a loss and buy straight back.
- **Bills:**
  - **H.R. 9172, Applying Existing Tax Anti-Abuse Rules to Digital Assets Act** (Arrington, introduced 8 Jun 2026). Replaces "stock or securities" with "specified assets". Applies "to dispositions after the date of the introduction of this Act". Referred to Ways & Means.
  - **Digital Asset PARITY Act** (Miller/Horsford, released 19 May 2026; secondary sources give it as H.R. 8899). Wash sale rule in §5. Applies to "sales, dispositions, and terminations after the date of enactment". Referred to committee.
  - **H.R. 10357, Digital Asset Tax Certainty Act** (J. Smith et al., introduced 14 Sep 2026). §301 makes "specified asset" include "any traded digital asset other than a qualified U.S. dollar stablecoin". Two other provisions matter:
    - The introduced text applies "to dispositions after the date of the introduction of this Act". Chairman Smith's substitute amendment (AINS) states "dispositions after September 14, 2026", which is retroactive.
    - §101 adds a de minimis exclusion for network fees.

    Ways & Means approved it **38–5 on 16 Sep 2026** (EY). As of the latest reports (20 Nov 2026) it **has not had a House floor vote** and has not passed the Senate. A floor vote before the session ends has been floated.
  - **S. 5616, ADAPT Act** (Daines, Lummis and others, introduced 30 Sep 2026; Finance Committee). §7 applies "after the date of enactment". It also says the amendments "shall be deemed to not apply" to digital assets acquired before enactment.
- **Nothing is enacted.** The risk is that H.R. 10357 passes in its current form, which would reach back to losses realized after 14 Sep 2026 where a substantially identical token was bought within 30 days before or after the sale.
- **Economic substance doctrine.** A sale-and-buyback that changes nothing can be challenged under §7701(o). A transaction counts only if it "changes in a meaningful way (apart from Federal income tax effects) the taxpayer's economic position" and the taxpayer had "a substantial purpose (apart from Federal income tax effects)". The safest framing is a real exit: no buyback of the same token within 30 days. Moving into USDC or a different asset is fine.

## 5. Worthless, abandoned and burned tokens

- **CCA 202302011.** A token that is down more than 99% but "continued to be traded on at least one cryptocurrency exchange" is not worthless. Holding it is not abandonment. Abandonment needs intent plus "an affirmative act". Mere decline gives no loss without "some affirmative step that fixes the amount of the loss, such as abandonment, sale, or exchange". §165(g) worthless-security capital treatment does not apply because crypto is not a §165(g)(2) security.
- **2026 status.** The CCA said that even a valid loss of this kind is a §67(b) miscellaneous itemized deduction, which TCJA suspended. OBBBA (P.L. 119-21 §70110) "struck out ', and before January 1, 2026'". New §67(h) now reads: "no miscellaneous itemized deduction shall be allowed for any taxable year beginning after December 31, 2017". **The disallowance is permanent.** An abandonment or worthlessness loss on investment tokens therefore gives an individual nothing in 2026.
- **Is burning a disposition?** There is no IRS guidance on burning. "Generally, abandonment is not treated as a sale or exchange" (Pub. 544). A burn most likely counts as abandonment, which is an ordinary §165 loss and is disallowed. Treat it as giving **no deductible loss**.
- **Safest framing.** Get the loss from a **sale or exchange** of any token that still has a market, even for a nominal amount (a Jupiter swap to USDC/SOL), so it is a capital loss on Form 8949. The sale should be to an unrelated party; §267 disallows losses on sales to related parties. Only burn and close accounts that are truly unsellable, and present that as rent recovery (about 0.002 SOL per account), **not** as a tax deduction. If the user burns a token that still had a market, they give up the capital loss.

## 6. Form 1099-DA and Form 8949

- **Brokers.** Custodial brokers report gross proceeds "on or after January 1, 2025". They report basis on transactions "on or after January 1, 2026" only for covered securities, meaning assets acquired from the same broker on or after 1 Jan 2026 (i1099da: "acquired in an account for which the broker provided custodial services"). There are optional de minimis thresholds of $10,000 for qualifying stablecoins and $600 for specified NFTs.
- **DeFi.** The DeFi/non-custodial broker rule (89 FR 106928) was nullified by H.J.Res. 25, **P.L. 119-5, approved 10 Apr 2025**: "such rule shall have no force or effect". IRS removed the rule from the regulations on 11 Jul 2025 (FR 2025-12967). Self-custodied Jupiter swaps produce **no 1099-DA**, but the user must still report them.
- **Form 8949 (2025 revision).** Digital assets have their own checkboxes. Short-term: G (1099-DA, basis reported), H (1099-DA, basis not reported), **I (no 1099-DA)**. Long-term: J/K/**L**. The instructions say: "Do not use box C to report digital asset transactions. Use box I" and "Do not use box F … Use box L." **Self-custodied DEX swaps go in Box I (short-term) or Box L (long-term).**
- **Columns.** (a) Description: "full name or an abbreviated symbol of the digital asset", plus units and the transaction ID if available. (b) Date acquired. (c) Date sold or disposed of. (d) Proceeds. (e) Cost or other basis. (f) Code. (g) Amount of adjustment. (h) Gain or (loss). Code E covers transaction costs not already reflected. For Box I/L rows the app should net fees directly into (d) and (e), so no code is needed.

## 7. Swaps and fees

- **A crypto-to-crypto swap is taxable.** The IRS FAQ (Q16) says a capital gain or loss arises when exchanging virtual currency, "including for goods or for another virtual currency". The amount is "the fair market value of the property you received" minus basis (Q17). For fair market value, the IRS "will accept … the value as determined by a cryptocurrency or blockchain explorer" (Q27). CoinGecko USD prices at the transaction time are reasonable but should be documented. The basis of the token received is its cost at that time.
- **Fees.** On a digital-asset-for-digital-asset exchange, all transaction costs are "allocable exclusively to the disposition of the transferred digital assets" (§1.1012-1(h)(2)(ii)(B)). They reduce proceeds; they are not added to the new token's basis. On a purchase for cash, fees are added to basis. A SOL network fee is itself a tiny disposition of SOL under current law. H.R. 10357 §101 would exempt it, but that is not law.

## 8. Country caveats

- **UK.** Same-day matching comes first, then the "30 day rule" (TCGA 1992 s106A). Tokens bought "within the next 30 days" are matched to the earlier disposal, so selling and buying back within 30 days does not realize the loss (HMRC CRYPTO22200).
- **Germany.** Gains are taxable only if the token is sold within one year ("nicht mehr als ein Jahr", §23 EStG). After one year a sale is tax-free, so the loss does not count either. Losses from sales within one year offset only gains from private sales ("nur bis zur Höhe des Gewinns" …). They can be carried back or forward under §10d. There is a €1,000 Freigrenze.

## Rules the app must implement

- [ ] Track lots **per wallet address**. Default to **FIFO** by acquisition time. Inbound transfers keep their original acquisition date and basis if the user's other wallet is known; otherwise flag "basis unknown".
- [ ] Specific ID is opt-in. Before signing, write a timestamped lot-selection record and let the user export it.
- [ ] Holding period: long-term if held more than one year (acquired date + 1 year < sale date). Otherwise short-term.
- [ ] Savings estimate:
  - Net short-term and long-term separately, then cross-net.
  - Apply up to $3,000 ($1,500 MFS) against ordinary income at the user's 2026 marginal rate (Rev. Proc. 2025-32 table).
  - Offset gains at the matching rate: ordinary rate for short-term; 0/15/20% LTCG for long-term; add 3.8% NIIT above $200k/$250k MAGI.
  - Show the excess as a carryforward that keeps its short-term or long-term character.
- [ ] Deadline: the sale must settle by **31 Dec 2026**. Show a countdown and advise finishing by 30 Dec, because of UTC vs local time.
- [ ] Wash-sale guard: warn if the same token, or a wrapped or equivalent version, was bought within 30 days before or after the sale (H.R. 10357 risk). Exempt qualified USD stablecoins. Say clearly that nothing is enacted as of 9 Dec 2026.
- [ ] Harvest by **selling** (Jupiter swap to USDC/SOL) to get a capital loss.
- [ ] Burn/close only tokens with no route. Label it "rent recovery, no tax deduction" (OBBBA §67(h)). Never present a burn as a loss.
- [ ] Fees: on a swap, reduce proceeds by all fees. Record the SOL network fee as a separate tiny SOL disposition, or disclose that it is ignored.
- [ ] Fair market value: CoinGecko USD price at the block time. Store the price source and timestamp.
- [ ] Form 8949 export: columns (a)–(h). Box **I** for short-term and **L** for long-term self-custody rows (no 1099-DA). Description = symbol, units and transaction signature.
- [ ] Country toggle: US only for the calculations. Show UK 30-day-rule and Germany one-year-rule caveats.
- [ ] Disclaimer: estimates only; recommend a CPA.

## Sources

- TD 10000 regs, §1.1012-1(h),(j): https://www.law.cornell.edu/cfr/text/26/1.1012-1
- Rev. Proc. 2024-28: https://www.irs.gov/pub/irs-drop/rp-24-28.pdf
- Notice 2025-07: https://www.irs.gov/pub/irs-drop/n-25-07.pdf
- IRS final broker regs news release: https://www.irs.gov/newsroom/final-regulations-and-related-IRS-guidance-for-reporting-by-brokers-on-sales-and-exchanges-of-digital-assets
- Topic 409: https://www.irs.gov/taxtopics/tc409
- IRC §1222: https://www.law.cornell.edu/uscode/text/26/1222 ; §1212: https://www.law.cornell.edu/uscode/text/26/1212
- Rev. Proc. 2025-32: https://www.irs.gov/pub/irs-drop/rp-25-32.pdf ; IR-2025-103: https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill
- NIIT: https://www.irs.gov/individuals/net-investment-income-tax
- IRC §1091: https://www.law.cornell.edu/uscode/text/26/1091 ; §7701(o): https://www.law.cornell.edu/uscode/text/26/7701
- H.R. 9172: https://www.congress.gov/119/bills/hr9172/BILLS-119hr9172ih.htm
- H.R. 10357 (introduced): https://waysandmeans.house.gov/wp-content/uploads/2026/09/BILLS-119hr10357ih.pdf ; AINS: https://waysandmeans.house.gov/wp-content/uploads/2026/09/AINS-to-HR-10357.pdf
- EY, W&M markup 16 Sep 2026: https://taxnews.ey.com/news/2026-1972-ways-and-means-approves-digital-assets-tax-bill
- KPMG TaxNewsFlash: https://kpmg.com/kpmg-us/content/dam/kpmg/taxnewsflash/pdf/2026/09/26222.pdf
- Forvis Mazars: https://www.forvismazars.us/forsights/2026/09/ways-means-approves-digital-asset-tax-certainty-act
- Floor status, 20 Nov 2026 (secondary): https://cryptonews.net/news/legal/33786216/
- PARITY Act text: https://horsford.house.gov/sites/evo-subsites/horsford-evo.house.gov/files/evo-media-document/parity-act-final-text.pdf ; press release: https://maxmiller.house.gov/posts/congressman-max-miller-introduces-bipartisan-digital-parity-act
- BDO (Jan 2026): https://www.bdo.com/insights/tax/congress-working-to-reform-tax-treatment-of-digital-assets
- S. 5616: https://www.govinfo.gov/content/pkg/BILLS-119s5616is/xhtml/BILLS-119s5616is.html
- CCA 202302011: https://www.irs.gov/pub/irs-wd/202302011.pdf
- IRC §67 (post-OBBBA): https://www.law.cornell.edu/uscode/text/26/67
- Pub. 544 (abandonment): https://www.irs.gov/publications/p544
- P.L. 119-5: https://www.govinfo.gov/content/pkg/PLAW-119publ5/html/PLAW-119publ5.htm ; DeFi rule removal (secondary): https://tax.thomsonreuters.com/news/defi-crypto-regs-officially-removed/
- Form 1099-DA instructions: https://www.irs.gov/instructions/i1099da
- Form 8949 instructions: https://www.irs.gov/instructions/i8949
- IRS virtual currency FAQ: https://www.irs.gov/individuals/international-taxpayers/frequently-asked-questions-on-virtual-currency-transactions
- HMRC CRYPTO22200: https://www.gov.uk/hmrc-internal-manuals/cryptoassets-manual/crypto22200
- §23 EStG: https://www.gesetze-im-internet.de/estg/__23.html
