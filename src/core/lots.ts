import { CASH_MINTS, LONG_TERM_SECONDS, QUOTE_MINTS, SOL_MINT, NATIVE_SOL } from "./constants";
import type { Trade } from "./trades";

/**
 * Cost-basis engine.
 *
 * Since 1 Jan 2025 US basis is tracked wallet by wallet (Rev. Proc. 2024-28), and a self-custodied
 * wallet without contemporaneous specific-identification records defaults to first-in, first-out.
 * So every (wallet, token) pair keeps its own FIFO queue of lots.
 *
 * - A swap disposes of what went out and acquires what came in, both at the swap's dollar value.
 * - A token received by plain transfer (airdrop, own wallet, gift) has an unknown basis: it is
 *   never counted as a loss or a gain, only reported.
 * - SOL and dollar stablecoins are the currency swaps are paid in; they are not tracked as lots.
 */

export type Term = "short" | "long" | "unknown";

export interface Lot {
  wallet: string;
  mint: string;
  amount: number;
  /** Dollar cost of `amount`; null when the lot arrived by transfer and its basis is unknown. */
  costUsd: number | null;
  /** Unix seconds; null for amounts found in the wallet with no history at all. */
  acquiredTs: number | null;
  tx: string | null;
  /** Cost taken from CoinGecko's average buy price because the swap itself was not in the history. */
  estimated?: boolean;
}

/** One homogeneous slice of a sale: one holding-period term, basis known or not. */
export interface Realization {
  wallet: string;
  mint: string;
  amount: number;
  proceedsUsd: number;
  costUsd: number | null;
  /** Earliest acquisition among the lots sold; `various` is true when there were several dates. */
  acquiredTs: number | null;
  various: boolean;
  soldTs: number;
  term: Term;
  tx: string;
}

export interface TokenTransfer {
  wallet: string;
  mint: string;
  amount: number;
  direction: "in" | "out";
  ts: number;
  tx: string;
}

type Ev =
  | { kind: "acquire"; wallet: string; mint: string; amount: number; costUsd: number | null; ts: number; tx: string; order: number }
  | { kind: "dispose"; wallet: string; mint: string; amount: number; proceedsUsd: number; ts: number; tx: string; order: number }
  | { kind: "moveOut"; wallet: string; mint: string; amount: number; ts: number; tx: string; order: number };

const fin = (n: number) => Number.isFinite(n);

/**
 * The dollar value of a swap. A stablecoin side is the most reliable price, then SOL, then
 * CoinGecko's own volume figure. Returns NaN when nothing is usable.
 */
export function tradeValueUsd(t: Trade): number {
  const side = (mint: string, amount: number, price: number) => (fin(amount) && fin(price) && price > 0 ? amount * price : NaN);
  if (CASH_MINTS.has(t.fromMint)) return fin(t.fromAmount) ? t.fromAmount * (fin(t.fromPriceUsd) && t.fromPriceUsd > 0 ? t.fromPriceUsd : 1) : NaN;
  if (CASH_MINTS.has(t.toMint)) return fin(t.toAmount) ? t.toAmount * (fin(t.toPriceUsd) && t.toPriceUsd > 0 ? t.toPriceUsd : 1) : NaN;
  if (isSol(t.fromMint)) return side(t.fromMint, t.fromAmount, t.fromPriceUsd);
  if (isSol(t.toMint)) return side(t.toMint, t.toAmount, t.toPriceUsd);
  if (!t.anomalous && fin(t.volumeUsd) && t.volumeUsd > 0) return t.volumeUsd;
  const a = side(t.fromMint, t.fromAmount, t.fromPriceUsd);
  return fin(a) ? a : side(t.toMint, t.toAmount, t.toPriceUsd);
}

export const isSol = (m: string) => m === SOL_MINT || m === NATIVE_SOL;
export const isTracked = (m: string) => !QUOTE_MINTS.has(m);

export interface LedgerInput {
  trades: Trade[];
  transfers: TokenTransfer[];
}

export interface Ledger {
  /** Lots still held, per `${wallet}|${mint}`, oldest first. */
  open: Map<string, Lot[]>;
  realizations: Realization[];
  /** Swaps that had no usable dollar value; their tokens are treated as unknown basis. */
  unpriced: number;
}

export const key = (wallet: string, mint: string) => `${wallet}|${mint}`;

export function buildLedger(input: LedgerInput): Ledger {
  const evs: Ev[] = [];
  let order = 0;
  let unpriced = 0;
  const swapTxs = new Set(input.trades.map((t) => `${t.wallet}|${t.tx}`));
  for (const t of input.trades) {
    const v = tradeValueUsd(t);
    if (!fin(v)) unpriced++;
    if (isTracked(t.fromMint) && fin(t.fromAmount) && t.fromAmount > 0) {
      if (fin(v)) evs.push({ kind: "dispose", wallet: t.wallet, mint: t.fromMint, amount: t.fromAmount, proceedsUsd: v, ts: t.ts, tx: t.tx, order: order++ });
      else evs.push({ kind: "moveOut", wallet: t.wallet, mint: t.fromMint, amount: t.fromAmount, ts: t.ts, tx: t.tx, order: order++ });
    }
    if (isTracked(t.toMint) && fin(t.toAmount) && t.toAmount > 0) {
      evs.push({ kind: "acquire", wallet: t.wallet, mint: t.toMint, amount: t.toAmount, costUsd: fin(v) ? v : null, ts: t.ts, tx: t.tx, order: order++ });
    }
  }
  for (const tr of input.transfers) {
    if (!isTracked(tr.mint) || !(tr.amount > 0)) continue;
    // Token legs of a swap also show up as transfers; the swap already accounts for them.
    if (swapTxs.has(`${tr.wallet}|${tr.tx}`)) continue;
    if (tr.direction === "in") evs.push({ kind: "acquire", wallet: tr.wallet, mint: tr.mint, amount: tr.amount, costUsd: null, ts: tr.ts, tx: tr.tx, order: order++ });
    else evs.push({ kind: "moveOut", wallet: tr.wallet, mint: tr.mint, amount: tr.amount, ts: tr.ts, tx: tr.tx, order: order++ });
  }
  // Within one second, acquisitions go first so a buy-then-sell in one block finds its lot.
  const rank = (e: Ev) => (e.kind === "acquire" ? 0 : 1);
  evs.sort((a, b) => a.ts - b.ts || rank(a) - rank(b) || a.order - b.order);

  const open = new Map<string, Lot[]>();
  const realizations: Realization[] = [];
  for (const e of evs) {
    const k = key(e.wallet, e.mint);
    let q = open.get(k);
    if (!q) open.set(k, (q = []));
    if (e.kind === "acquire") {
      q.push({ wallet: e.wallet, mint: e.mint, amount: e.amount, costUsd: e.costUsd, acquiredTs: e.ts, tx: e.tx });
      continue;
    }
    const taken = takeFifo(q, e.amount);
    if (e.kind === "moveOut") continue;
    realizations.push(...realize(e.wallet, e.mint, taken, e.amount, e.proceedsUsd, e.ts, e.tx));
  }
  for (const [k, q] of open) if (q.length === 0) open.delete(k);
  return { open, realizations, unpriced };
}

/** Remove `amount` from the front of the queue. A shortfall comes back as a lot with unknown basis. */
export function takeFifo(q: Lot[], amount: number): Lot[] {
  const out: Lot[] = [];
  let need = amount;
  while (need > 0 && q.length > 0) {
    const lot = q[0];
    if (lot.amount <= need * (1 + 1e-9)) {
      out.push(lot);
      need -= lot.amount;
      q.shift();
    } else {
      const frac = need / lot.amount;
      out.push({ ...lot, amount: need, costUsd: lot.costUsd === null ? null : lot.costUsd * frac });
      lot.costUsd = lot.costUsd === null ? null : lot.costUsd * (1 - frac);
      lot.amount -= need;
      need = 0;
    }
  }
  if (need > amount * 1e-9 && need > 0) {
    const proto = out[0] ?? q[0];
    out.push({ wallet: proto?.wallet ?? "", mint: proto?.mint ?? "", amount: need, costUsd: null, acquiredTs: null, tx: null });
  }
  return out;
}

export function termOf(acquiredTs: number | null, soldTs: number): Term {
  if (acquiredTs === null) return "unknown";
  return soldTs - acquiredTs > LONG_TERM_SECONDS ? "long" : "short";
}

/**
 * Split a sale into rows that each have one term and either a known or unknown basis,
 * with proceeds shared pro rata by amount.
 */
export function realize(wallet: string, mint: string, lots: Lot[], soldAmount: number, proceedsUsd: number, soldTs: number, tx: string): Realization[] {
  const groups = new Map<string, Lot[]>();
  for (const l of lots) {
    const term = l.costUsd === null ? "unknown" : termOf(l.acquiredTs, soldTs);
    const g = groups.get(term);
    if (g) g.push(l);
    else groups.set(term, [l]);
  }
  const out: Realization[] = [];
  for (const [term, g] of groups) {
    const amount = g.reduce((s, l) => s + l.amount, 0);
    const dates = new Set(g.map((l) => l.acquiredTs));
    const known = g.every((l) => l.costUsd !== null);
    const ts = g.map((l) => l.acquiredTs).filter((x): x is number => x !== null);
    out.push({
      wallet,
      mint,
      amount,
      proceedsUsd: soldAmount > 0 ? (proceedsUsd * amount) / soldAmount : 0,
      costUsd: known ? g.reduce((s, l) => s + (l.costUsd ?? 0), 0) : null,
      acquiredTs: ts.length ? Math.min(...ts) : null,
      various: dates.size > 1,
      soldTs,
      term: term as Term,
      tx,
    });
  }
  return out;
}

/**
 * Line the remaining lots up with what the wallet actually holds now. History can miss
 * outflows (burns, untracked programs) or inflows (mints, programs CoinGecko does not index).
 * Extra lots are dropped oldest first; a missing amount becomes one lot of unknown basis.
 */
export function reconcile(lots: Lot[], balance: number, wallet: string, mint: string): Lot[] {
  const q = lots.map((l) => ({ ...l }));
  const held = q.reduce((s, l) => s + l.amount, 0);
  const tol = Math.max(balance, held) * 1e-6;
  if (held > balance + tol) takeFifo(q, held - balance);
  else if (balance > held + tol) q.push({ wallet, mint, amount: balance - held, costUsd: null, acquiredTs: null, tx: null });
  return q;
}
