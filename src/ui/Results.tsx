import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { useMemo, useState } from "react";
import { analyze, type Position } from "../core/analyze";
import { TAX_YEAR } from "../core/constants";
import { rowFromRealization, toCsv, type Row8949 } from "../core/report";
import { BRACKETS_2026, estimate, ratesFor, type FilingStatus } from "../core/tax";
import type { Outcome } from "../lib/plan";
import { marketsFor, type ScanResult } from "../lib/scan";
import { explorerToken, qty, shortAddr, sol, usd, usdSmart } from "./format";
import { Graveyard } from "./Graveyard";
import { Review } from "./Review";
import { WalletPicker } from "./WalletPicker";

const INCOMES: { label: string; single: number; mfj: number }[] = [
  { label: "Under $50k", single: 40_000, mfj: 80_000 },
  { label: "$50k – $100k", single: 80_000, mfj: 150_000 },
  { label: "$100k – $200k", single: 150_000, mfj: 300_000 },
  { label: "$200k – $500k", single: 300_000, mfj: 450_000 },
  { label: "Over $500k", single: 700_000, mfj: 800_000 },
];

export function Results(props: {
  scan: ScanResult;
  wallet: Wallet | null;
  account: WalletAccount | null;
  wallets: readonly Wallet[];
  onConnect: (w: Wallet) => void;
  onRescan: () => void;
}) {
  const { scan, wallet, account, wallets, onConnect, onRescan } = props;
  const [status, setStatus] = useState<FilingStatus>("single");
  const [band, setBand] = useState(1);
  const income = INCOMES[band][status];
  const rates = ratesFor(status, income);
  const lossLimit = BRACKETS_2026[status].lossLimit;

  const a = useMemo(() => analyze(scan.ledger, scan.accounts, scan.markets, scan.at, new Map(), scan.avgBuy), [scan]);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(a.positions.filter((p) => p.action !== "none").map((p) => p.mint)));
  const [reviewing, setReviewing] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const groups = {
    harvest: a.positions.filter((p) => p.status === "harvest"),
    dead: a.positions.filter((p) => p.status === "dead" || p.status === "spam"),
    empty: a.positions.filter((p) => p.status === "empty"),
    winner: a.positions.filter((p) => p.status === "winner"),
    unknown: a.positions.filter((p) => p.status === "unknown"),
  };
  const sells = groups.harvest.filter((p) => picked.has(p.mint) && p.action === "sell");
  const buries = groups.dead.filter((p) => picked.has(p.mint) && p.action === "bury");
  const closes = groups.empty.filter((p) => picked.has(p.mint));
  const harvest = { short: 0, long: 0 };
  for (const p of sells) {
    harvest.short += Math.min(0, p.unrealized.short);
    harvest.long += Math.min(0, p.unrealized.long);
  }
  const realized = { short: a.realized.short, long: a.realized.long };
  const est = estimate(realized, harvest, rates, lossLimit);
  const harvestTotal = harvest.short + harvest.long;
  const realizedNet = realized.short + realized.long;
  const rent = [...buries, ...closes].reduce((s, p) => s + p.rentLamports, 0) + sells.reduce((s, p) => s + p.rentLamports, 0);
  const sellValue = sells.reduce((s, p) => s + p.valueUsd, 0);

  const toggle = (mint: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(mint)) n.delete(mint);
      else n.add(mint);
      return n;
    });
  const setAll = (ps: Position[], on: boolean) =>
    setPicked((s) => {
      const n = new Set(s);
      for (const p of ps) on ? n.add(p.mint) : n.delete(p.mint);
      return n;
    });

  async function downloadCsv(extra: Row8949[] = []) {
    const names = new Map([...scan.markets].map(([m, v]) => [m, v.symbol]));
    const missing = [...new Set(a.realized.rows.map((r) => r.mint))].filter((m) => !names.has(m)).slice(0, 300);
    if (missing.length) {
      const more = await marketsFor(missing).catch(() => new Map());
      for (const [m, v] of more) names.set(m, v.symbol);
    }
    const rows = [...a.realized.rows.map((r) => rowFromRealization(r, names.get(r.mint) ?? shortAddr(r.mint))), ...extra];
    const blob = new Blob([toCsv(rows)], { type: "text/csv" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `last-call-${TAX_YEAR}-${shortAddr(scan.wallet).replace("…", "-")}.csv`;
    link.click();
  }

  if (outcome) {
    return <Graveyard outcome={outcome} scan={scan} analysis={a} onCsv={downloadCsv} onRescan={onRescan} />;
  }

  const lossesExceed = realizedNet < -lossLimit;
  return (
    <section>
      <div className="who">
        <span>
          Wallet <code>{shortAddr(scan.wallet)}</code> · {scan.trades.length.toLocaleString()} swaps since Jan 2025 · {a.positions.filter((p) => p.balance > 0).length} coins held
        </span>
        <button className="linkish" onClick={onRescan}>Scan again</button>
      </div>

      <div className="headline">
        <div className="card big">
          <div className="eyebrow">Selling the coins below before 31 December could cut your {TAX_YEAR} federal tax by about</div>
          <div className="num">{usd(Math.max(0, est.saving))}</div>
          {harvestTotal < 0 ? (
            <p>
              That's {usd(-harvestTotal)} of losses you can claim, at {Math.round(rates.ordinary * 100)}% on short-term and{" "}
              {Math.round(rates.longTerm * 100)}% on long-term gains.
              {est.after.carryforward > est.before.carryforward ? ` ${usd(est.after.carryforward - est.before.carryforward)} more carries into future years.` : ""}
            </p>
          ) : (
            <p>No coins in this wallet are at a loss right now. You can still clear out dead coins and empty accounts for their rent.</p>
          )}
          <div className="taxin">
            <label>
              Filing
              <select value={status} onChange={(e) => setStatus(e.target.value as FilingStatus)}>
                <option value="single">Single</option>
                <option value="mfj">Married, filing jointly</option>
              </select>
            </label>
            <label>
              Taxable income, roughly
              <select value={band} onChange={(e) => setBand(Number(e.target.value))}>
                {INCOMES.map((x, i) => (
                  <option key={x.label} value={i}>{x.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div className="stats">
          <div className="stat">
            <b className={realizedNet < 0 ? "loss" : "gain"} style={{ color: realizedNet < 0 ? "var(--loss)" : "var(--gain)" }}>{usd(realizedNet)}</b>
            <span>Gains you already took this year (net)</span>
          </div>
          <div className="stat">
            <b style={{ color: "var(--loss)" }}>{usd(harvestTotal)}</b>
            <span>Losses you'd add by selling {sells.length} coin{sells.length === 1 ? "" : "s"}</span>
          </div>
          <div className="stat">
            <b>{sol(rent)}</b>
            <span>Rent you get back from {buries.length + closes.length + sells.length} closed accounts</span>
          </div>
          <div className="stat">
            <b>{a.totals.coverage === null ? "–" : `${Math.round(a.totals.coverage * 100)}%`}</b>
            <span>Of what you hold has a known cost</span>
          </div>
        </div>
      </div>

      {lossesExceed ? (
        <p className="note info">
          You already have {usd(-realizedNet)} of net losses this year, more than the {usd(lossLimit)} that can come off your other income.
          Selling more won't lower your {TAX_YEAR} bill, but the extra loss carries forward to next year's gains.
        </p>
      ) : null}
      <p className="note warn">
        Don't buy the same coin straight back. Crypto isn't covered by the wash-sale rule today, but a bill in Congress (H.R. 10357) would apply it to sales after 14
        September 2026 if it passes. Waiting 31 days keeps you safe either way.
      </p>
      {a.realized.unknownProceeds > 1 ? (
        <p className="note info">
          {usd(a.realized.unknownProceeds)} of this year's sales were coins that arrived by transfer, so their cost is unknown and they're left out above. Add their cost in your tax software.
        </p>
      ) : null}
      {scan.truncatedMonths > 0 ? (
        <p className="note info">This wallet trades more than 1,200 times a month in {scan.truncatedMonths} month(s); Last Call read the first 1,200 of each.</p>
      ) : null}

      <Group
        title="Sell for the loss"
        sub={`${groups.harvest.length} coin${groups.harvest.length === 1 ? "" : "s"} worth less than you paid`}
        blurb="Selling turns the drop into a loss you can claim. Each one is sold for USDC through Jupiter at the market price."
        items={groups.harvest}
        picked={picked}
        toggle={toggle}
        setAll={setAll}
        cols={["Worth now", "You paid", "Loss"]}
        cells={(p) => [usdSmart(p.valueUsd), usdSmart(p.knownCostUsd), <span className="loss">{usdSmart(p.unrealized.short + p.unrealized.long)}</span>]}
      />
      <Group
        title="Dead coins"
        sub={`${groups.dead.length} with no market left`}
        blurb="Nobody is buying these, so they can't be sold. Burning them and closing their accounts gets the rent back. It isn't a tax loss: the IRS doesn't allow deductions for worthless or abandoned coins."
        items={groups.dead}
        picked={picked}
        toggle={toggle}
        setAll={setAll}
        cols={["Holding", "You paid", "Rent back"]}
        cells={(p) => [qty(p.balance), p.knownCostUsd ? usdSmart(p.knownCostUsd) : "–", sol(p.rentLamports)]}
      />
      {groups.empty.length ? (
        <div className="group">
          <h3>
            Empty accounts <small>{groups.empty.length} holding {sol(groups.empty.reduce((s, p) => s + p.rentLamports, 0))}</small>
          </h3>
          <p>Every coin you ever held keeps a small account open with SOL locked inside, even after it's gone. Closing them sends that SOL back to you.</p>
          <label className="rows" style={{ display: "flex", gap: 10, padding: 14, alignItems: "center", background: "var(--bg2)" }}>
            <input type="checkbox" checked={closes.length === groups.empty.length} onChange={(e) => setAll(groups.empty, e.target.checked)} />
            Close all {groups.empty.length} empty accounts
          </label>
        </div>
      ) : null}
      <Group
        title="Winners"
        sub="worth more than you paid: leave these alone"
        items={groups.winner}
        cols={["Worth now", "You paid", "Gain"]}
        cells={(p) => [usdSmart(p.valueUsd), usdSmart(p.knownCostUsd), <span className="gain">{usdSmart(p.unrealized.short + p.unrealized.long)}</span>]}
      />
      <Group
        title="Cost unknown"
        sub="arrived by transfer or airdrop"
        blurb="These came into the wallet without a swap, so Last Call can't tell what you paid and doesn't count them."
        items={groups.unknown}
        cols={["Holding", "Worth now", ""]}
        cells={(p) => [qty(p.balance), usdSmart(p.valueUsd), ""]}
      />

      <div className="group">
        <h3>
          Already sold this year <small>{a.realized.rows.length} sales</small>
        </h3>
        <p>
          Short term {usd(a.realized.short)} · long term {usd(a.realized.long)}. Download them as Form 8949 rows (box I short term, box L long term: self-custody swaps get no 1099-DA).
        </p>
        <button className="btn small" onClick={() => downloadCsv()}>Download {TAX_YEAR} sales (CSV)</button>
      </div>

      <div className="actionbar">
        <div className="sum">
          {sells.length || buries.length || closes.length ? (
            <>
              Sell <b>{sells.length}</b> for about <b>{usdSmart(sellValue)}</b>, clear <b>{buries.length + closes.length}</b> account{buries.length + closes.length === 1 ? "" : "s"}, get{" "}
              <b>{sol(rent)}</b> back
            </>
          ) : (
            "Pick what to sell or clear out"
          )}
        </div>
        {account && wallet ? (
          <button className="btn primary" disabled={!(sells.length || buries.length || closes.length)} onClick={() => setReviewing(true)}>
            Review and sign
          </button>
        ) : (
          <div className="cta">
            <button className="btn" disabled={!(sells.length || buries.length || closes.length)} onClick={() => setReviewing(true)}>
              Preview the plan
            </button>
            {wallets.length ? <WalletPicker wallets={wallets} onConnect={onConnect} label="Connect this wallet to act" /> : <span className="fine">Install a Solana wallet to act.</span>}
          </div>
        )}
      </div>
      <p className="cg center">
        Prices, pools, swaps and buy prices: data by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a>.
      </p>

      {reviewing ? (
        <Review
          wallet={wallet && account ? wallet : null}
          account={wallet && account ? account : null}
          owner={scan.wallet}
          sells={sells}
          cleanups={[...buries, ...closes]}
          harvestLoss={harvestTotal}
          onClose={() => setReviewing(false)}
          onDone={(o) => {
            setReviewing(false);
            setOutcome(o);
            window.scrollTo({ top: 0 });
          }}
        />
      ) : null}
    </section>
  );
}

function Group(props: {
  title: string;
  sub: string;
  blurb?: string;
  items: Position[];
  picked?: Set<string>;
  toggle?: (m: string) => void;
  setAll?: (ps: Position[], on: boolean) => void;
  cols: string[];
  cells: (p: Position) => React.ReactNode[];
}) {
  const { title, sub, blurb, items, picked, toggle, setAll, cols, cells } = props;
  const [all, setShowAll] = useState(false);
  if (!items.length) return null;
  const shown = all ? items : items.slice(0, 12);
  const selectable = Boolean(picked && toggle);
  const allOn = selectable && items.every((p) => p.action === "none" || picked!.has(p.mint));
  return (
    <div className="group">
      <h3>
        {title} <small>{sub}</small>
      </h3>
      {blurb ? <p>{blurb}</p> : null}
      <div className="rows">
        <div className="row head">
          <span>{selectable ? <input type="checkbox" aria-label={`Select all: ${title}`} checked={allOn} onChange={(e) => setAll?.(items, e.target.checked)} /> : null}</span>
          <span />
          <span>Coin</span>
          {cols.map((c, i) => (
            <span key={c + i} className={`r ${i === 1 ? "hide-sm" : ""}`}>{c}</span>
          ))}
        </div>
        {shown.map((p) => {
          const c = cells(p);
          return (
            <div className="row" key={p.mint}>
              <span>
                {selectable && p.action !== "none" ? (
                  <input type="checkbox" aria-label={`Include ${p.symbol}`} checked={picked!.has(p.mint)} onChange={() => toggle!(p.mint)} />
                ) : null}
              </span>
              {p.image ? <img className="ico" src={p.image} alt="" loading="lazy" /> : <span className="ico">{p.symbol.slice(0, 2)}</span>}
              <span className="tok">
                <b>
                  <a href={explorerToken(p.mint)} target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "none" }}>{p.symbol}</a>
                  {p.unrealized.long !== 0 ? <span className="tag lt">held 1y+</span> : null}
                  {p.estimatedAmount > 0 ? <span className="tag est" title="Part of the cost is CoinGecko's average buy price">est. cost</span> : null}
                </b>
                <span>{p.name}</span>
              </span>
              {c.map((x, i) => (
                <span key={i} className={`r ${i === 1 ? "hide-sm" : ""}`}>{x}</span>
              ))}
              {p.notes.length && (p.status !== "harvest" || p.estimatedAmount > 0 || p.unknownAmount > 0) ? <span className="why">{p.notes.join(" ")}</span> : null}
            </div>
          );
        })}
        {items.length > 12 ? (
          <button className="more" onClick={() => setShowAll(!all)}>{all ? "Show fewer" : `Show all ${items.length}`}</button>
        ) : null}
      </div>
    </div>
  );
}
