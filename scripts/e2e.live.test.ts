/**
 * Live end-to-end check against mainnet and the real CoinGecko API (needs .env).
 *   LIVE=1 WALLETS=addr1,addr2 pnpm vitest run
 * Scans each wallet, analyzes it, builds the cleanup transactions and simulates them on mainnet
 * (no signature, nothing sent), and asks Jupiter for a sell order on the biggest loser.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { handleCg, handleRpc } from "../api/_proxy";
import { analyze } from "../src/core/analyze";
import { estimate, ratesFor } from "../src/core/tax";
import { scanWallet } from "../src/lib/scan";
import { buildCleanupTxs, latestBlockhash, sellOrder, simulate } from "../src/lib/txs";

const env = Object.fromEntries(
  readFileSync(".env", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  if (url.startsWith("/api/")) {
    const req = new Request("http://local" + url, init);
    return url.startsWith("/api/cg") ? handleCg(req, env) : handleRpc(req, env);
  }
  return realFetch(input, init);
}) as typeof fetch;

const log = (...a: unknown[]) => appendFileSync("scratch-e2e.txt", a.map(String).join(" ") + String.fromCharCode(10));
const wallets = (process.env.WALLETS ?? "").split(",").filter(Boolean);

describe.each(wallets)("wallet %s", (wallet) => {
  it("scans, analyzes, simulates cleanup and quotes a sale", { timeout: 300_000 }, async () => {
    const t0 = Date.now();
    const scan = await scanWallet(wallet);
    const a = analyze(scan.ledger, scan.accounts, scan.markets, scan.at, new Map(), scan.avgBuy);
    const rates = ratesFor("single", 90_000);
    const e = estimate({ short: a.realized.short, long: a.realized.long }, a.totals.harvestLoss, rates, 3000);
    const by = (s: string) => a.positions.filter((p) => p.status === s).length;
    log(JSON.stringify({
      wallet, secs: (Date.now() - t0) / 1000, calls: scan.calls, trades: scan.trades.length, transfers: scan.transfers.length,
      accounts: scan.accounts.length, truncatedMonths: scan.truncatedMonths, realized: a.realized.short + a.realized.long,
      realizedRows: a.realized.rows.length, unknownProceeds: a.realized.unknownProceeds,
      harvest: by("harvest"), dead: by("dead"), winner: by("winner"), unknown: by("unknown"), spam: by("spam"), empty: by("empty"),
      harvestLoss: a.totals.harvestLoss, rentSol: a.totals.rentLamports / 1e9, coverage: a.totals.coverage, saving: e.saving,
    }));
    for (const p of a.positions.filter((p) => p.status === "harvest").slice(0, 5))
      log("  harvest", p.symbol, "value", p.valueUsd.toFixed(2), "cost", p.knownCostUsd.toFixed(2), "est", p.estimatedAmount > 0, "unrealized", (p.unrealized.short + p.unrealized.long).toFixed(2));

    const cleanups = a.positions
      .filter((p) => p.action === "close" || p.action === "bury")
      .flatMap((p) => p.accounts.filter((x) => !x.closeBlocked && !x.frozen).map((account) => ({ account, burn: p.action === "bury" })))
      .slice(0, 16);
    if (cleanups.length) {
      const bh = await latestBlockhash();
      const txs = buildCleanupTxs(wallet, cleanups, bh, "lastcall:v1|live-check");
      for (const tx of txs) {
        const s = await simulate(tx);
        log("  simulate", tx.length, "bytes", s.ok ? "OK" : JSON.stringify(s.err), "units", s.units);
        if (!s.ok) log(s.logs.slice(-6).join("\n"));
        expect(s.ok).toBe(true);
      }
    }
    const loser = a.positions.find((p) => p.status === "harvest");
    if (loser) {
      const raw = loser.accounts.reduce((s, x) => s + BigInt(x.amountRaw), 0n).toString();
      const o = await sellOrder(loser.mint, raw, wallet);
      log("  jupiter", loser.symbol, "out", Number(o.outAmount) / 1e6, "USDC; coingecko value", loser.valueUsd.toFixed(2), "fee", o.feeBps, "tx", Boolean(o.transaction), o.errorMessage ?? "");
    }
  });
});
