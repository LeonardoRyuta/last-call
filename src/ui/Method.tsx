import { TAX_YEAR } from "../core/constants";

/** Plain-language method page. Every rule links to where it comes from. */
export function Method() {
  return (
    <article className="method">
      <div className="kicker">How it works</div>
      <h2>What Last Call does, and what it doesn't</h2>
      <p>
        Last Call is a free, open-source tool. It reads a Solana wallet's history, works out which coins are worth less than you paid,
        estimates what selling them before 31 December {TAX_YEAR} would do to your US federal tax, and lets you do it in one approval.
        Your history is worked out in your browser; the server only forwards requests to CoinGecko and Solana and keeps nothing.
      </p>

      <h3>1. Reading your history</h3>
      <ul>
        <li>
          <b>Swaps</b> come from CoinGecko's wallet trades endpoint, month by month since 1 January 2025. Multi-hop routes in one transaction are
          merged into the swap you actually made.
        </li>
        <li>
          <b>Transfers</b> come from CoinGecko's wallet transfers endpoint. A coin that arrives by transfer or airdrop has no known cost and is never counted.
        </li>
        <li>
          <b>Trading bots</b> sign swaps on your behalf, so some buys never appear in the swap history. For those, Last Call uses CoinGecko's own average
          buy price for your wallet (from the wallet PnL endpoint) and marks the row <span className="tag est">est. cost</span>.
        </li>
        <li>
          <b>What you hold now</b> comes straight from Solana (your token accounts); <b>prices and liquidity</b> from CoinGecko's onchain token data.
        </li>
      </ul>

      <h3>2. Matching buys to sales</h3>
      <ul>
        <li>
          Since 1 January 2025 the IRS tracks cost <b>wallet by wallet</b>, and a self-custody wallet without your own records of which coins you sold uses
          <b> first in, first out</b> (<a href="https://www.irs.gov/pub/irs-drop/rp-24-28.pdf" target="_blank" rel="noreferrer">Rev. Proc. 2024-28</a>,
          Treas. Reg. §1.1012-1(j)). Last Call does exactly that.
        </li>
        <li>
          A swap is a sale of what you gave up at the dollar value of the swap. Coins held <b>more than a year</b> are long term.
        </li>
        <li>SOL and dollar stablecoins are treated as cash. Native SOL deposits can't be traced, so SOL itself isn't harvested here.</li>
      </ul>

      <h3>3. The tax estimate</h3>
      <ul>
        <li>
          Short-term and long-term results are netted the way Schedule D does it. A net loss comes off up to <b>$3,000</b> of other income; the rest
          carries forward with no expiry (<a href="https://www.irs.gov/taxtopics/tc409" target="_blank" rel="noreferrer">IRS Topic 409</a>).
        </li>
        <li>
          Rates use the 2026 brackets in <a href="https://www.irs.gov/pub/irs-drop/rp-25-32.pdf" target="_blank" rel="noreferrer">Rev. Proc. 2025-32</a>,
          plus the 3.8% net investment income tax above $200k (single) or $250k (joint). No state tax, no AMT. It's an estimate, not advice.
        </li>
      </ul>

      <h3>4. Sell, don't burn</h3>
      <ul>
        <li>
          A <b>sale</b>, even for a few cents, is what makes a loss count. A coin is only called dead when CoinGecko shows under $500 of liquidity or
          Jupiter can't sell it within 15% of CoinGecko's price.
        </li>
        <li>
          <b>Burning</b> a dead coin is not a tax loss: the IRS treats worthless or abandoned crypto as a miscellaneous itemized deduction
          (<a href="https://www.irs.gov/pub/irs-wd/202302011.pdf" target="_blank" rel="noreferrer">CCA 202302011</a>), and those are now
          disallowed permanently. Last Call buries dead coins only to give you back the rent their accounts hold.
        </li>
        <li>
          <b>Don't buy back</b> what you sold for 31 days. Today the wash-sale rule doesn't cover crypto, but H.R. 10357 would apply it to sales after
          14 September 2026 if it passes.
        </li>
      </ul>

      <h3>5. What gets signed</h3>
      <ul>
        <li>
          <b>Sales</b> are Jupiter orders (Swap API v2) for USDC. Jupiter takes 0.1% on most pairs; Last Call takes nothing.
        </li>
        <li>
          <b>Clean-up transactions</b> contain only Burn, Close Account and Memo instructions, with rent always paid to your wallet. No transfers, no
          authority changes. Each one is simulated on mainnet before you're asked to sign.
        </li>
        <li>
          Accounts where another app holds the close authority (common with trading bots), frozen accounts and Token-2022 accounts with withheld fees are skipped.
        </li>
        <li>
          The last transaction carries a memo, <span className="mono">lastcall:v1|year={TAX_YEAR}|sold=…|csv=…</span>, with a fingerprint of your sales file:
          a dated, public record that you sold before year end.
        </li>
      </ul>

      <h3>6. Your file</h3>
      <p>
        The CSV has one row per sale and holding period, in Form 8949 columns. Self-custody swaps get no Form 1099-DA, so they go in box <b>I</b> (short term)
        or <b>L</b> (long term) of the {TAX_YEAR} digital asset section. Rows with an unknown cost say so; add the cost before you file.
      </p>
      <p className="cg">Data by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a>.</p>
    </article>
  );
}
