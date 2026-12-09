import type { Wallet, WalletAccount } from "@wallet-standard/base";
import type { Position, TokenAccount } from "../core/analyze";
import { CASH_MINTS, TAX_YEAR } from "../core/constants";
import { realize, type Realization } from "../core/lots";
import { HttpError } from "./net";
import { tokenAccounts } from "./scan";
import { buildCleanupTxs, executeOrder, PAIRS_PER_TX, latestBlockhash, sellOrder, sendAndConfirm, simulate, type Cleanup, type JupOrder, type SimResult } from "./txs";
import { signAll } from "./wallet";

/** Sales signed per wallet prompt. Jupiter orders expire after about a minute, so keep groups small. */
export const SELLS_PER_PROMPT = 5;

export interface SellQuote {
  position: Position;
  account: TokenAccount;
  order: JupOrder | null;
  outUsd: number;
  error?: string;
}

export interface DryRun {
  sells: SellQuote[];
  cleanups: Cleanup[];
  sims: SimResult[];
  rentLamports: number;
  feeBpsMax: number;
}

/** The token account a Jupiter sale draws from: the one holding the most. */
export function mainAccount(p: Position): TokenAccount {
  return p.accounts.reduce((a, b) => (BigInt(b.amountRaw) > BigInt(a.amountRaw) ? b : a));
}

export function cleanupsFor(positions: Position[]): Cleanup[] {
  const out: Cleanup[] = [];
  for (const p of positions) {
    if (p.action !== "bury" && p.action !== "close") continue;
    for (const account of p.accounts) if (!account.closeBlocked && !account.frozen) out.push({ account, burn: p.action === "bury" });
  }
  return out;
}

/**
 * Everything that would happen, without signing anything: a Jupiter quote for each sale and a
 * mainnet simulation of every burn/close transaction.
 */
export async function dryRun(owner: string, sells: Position[], cleanupPositions: Position[], onProgress: (msg: string) => void): Promise<DryRun> {
  const quotes: SellQuote[] = [];
  let i = 0;
  for (const p of sells) {
    onProgress(`Asking Jupiter for a price: ${p.symbol} (${++i} of ${sells.length})`);
    const account = mainAccount(p);
    try {
      const order = await sellOrder(p.mint, account.amountRaw);
      const outUsd = Number(order.outAmount) / 1e6;
      quotes.push({ position: p, account, order, outUsd, error: order.errorMessage });
    } catch (e) {
      quotes.push({ position: p, account, order: null, outUsd: 0, error: String((e as Error).message ?? e) });
    }
  }
  const cleanups = cleanupsFor(cleanupPositions);
  onProgress("Simulating the clean-up on Solana mainnet");
  const sims: SimResult[] = [];
  if (cleanups.length) {
    const bh = await latestBlockhash();
    for (const tx of buildCleanupTxs(owner, cleanups, bh)) sims.push(await simulate(tx));
  }
  return {
    sells: quotes,
    cleanups,
    sims,
    rentLamports: cleanups.reduce((s, c) => s + c.account.lamports, 0),
    feeBpsMax: Math.max(0, ...quotes.map((q) => q.order?.feeBps ?? 0)),
  };
}

export interface SaleDone {
  position: Position;
  signature: string;
  proceedsUsd: number;
  rows: Realization[];
}

export interface Outcome {
  sales: SaleDone[];
  failedSales: { position: Position; error: string }[];
  cleanupSignatures: string[];
  closed: number;
  burned: number;
  buriedMints: string[];
  rentLamports: number;
  errors: string[];
}

export type Step = (msg: string) => void;

/**
 * Do it: sell in groups (one wallet prompt per group), then re-read the wallet and close every
 * selected account that is now empty, burning dead coins first, with the receipt memo last.
 */
export async function execute(
  wallet: Wallet,
  account: WalletAccount,
  sells: Position[],
  cleanupPositions: Position[],
  memo: (sales: SaleDone[], cleanups: Cleanup[]) => Promise<string>,
  step: Step,
): Promise<Outcome> {
  const owner = account.address;
  const out: Outcome = { sales: [], failedSales: [], cleanupSignatures: [], closed: 0, burned: 0, buriedMints: [], rentLamports: 0, errors: [] };
  for (let g = 0; g < sells.length; g += SELLS_PER_PROMPT) {
    const group = sells.slice(g, g + SELLS_PER_PROMPT);
    const orders: { p: Position; o: JupOrder }[] = [];
    for (const p of group) {
      step(`Getting a fresh order for ${p.symbol}`);
      try {
        const o = await sellOrder(p.mint, mainAccount(p).amountRaw, owner);
        if (!o.transaction) throw new Error(o.errorMessage || "Jupiter could not build this sale");
        orders.push({ p, o });
      } catch (e) {
        out.failedSales.push({ position: p, error: (e as Error).message });
      }
    }
    if (!orders.length) continue;
    step(`Approve ${orders.length} sale${orders.length > 1 ? "s" : ""} in your wallet`);
    const signed = await signAll(wallet, account, orders.map(({ o }) => Uint8Array.from(atob(o.transaction!), (c) => c.charCodeAt(0))));
    for (let k = 0; k < orders.length; k++) {
      const { p, o } = orders[k];
      step(`Selling ${p.symbol}`);
      try {
        let r: Awaited<ReturnType<typeof executeOrder>>;
        try {
          r = await executeOrder(signed[k], o.requestId);
        } catch (e) {
          // Jupiter refuses a transaction the wallet changed (some wallets add guard instructions).
          // It is still a valid signed swap, so land it through our own RPC instead.
          if (!(e instanceof HttpError) || e.status >= 500 || !o.lastValidBlockHeight) throw e;
          step(`Sending ${p.symbol} through Solana directly`);
          const sig = await sendAndConfirm(signed[k], BigInt(o.lastValidBlockHeight));
          r = { status: "Success", signature: sig, totalOutputAmount: o.outAmount };
        }
        if (r.status !== "Success" || !r.signature) throw new Error(r.error || `Jupiter: ${r.status} (${r.code})`);
        const proceedsUsd = Number(r.totalOutputAmount ?? o.outAmount) / 1e6;
        const soldTs = Math.floor(Date.now() / 1000);
        const rows = realize(owner, p.mint, p.lots, p.balance, proceedsUsd, soldTs, r.signature);
        out.sales.push({ position: p, signature: r.signature, proceedsUsd, rows });
      } catch (e) {
        out.failedSales.push({ position: p, error: (e as Error).message });
      }
    }
  }

  // Re-read the wallet: sold accounts are now empty and can close too.
  step("Checking which accounts are now empty");
  const wanted = new Set(cleanupsFor(cleanupPositions).map((c) => c.account.address));
  const burnSet = new Set(cleanupPositions.filter((p) => p.action === "bury").flatMap((p) => p.accounts.map((a) => a.address)));
  const soldMints = new Set(out.sales.map((s) => s.position.mint));
  const fresh = await tokenAccounts(owner);
  const cleanups: Cleanup[] = [];
  for (const a of fresh) {
    if (a.closeBlocked || a.frozen || CASH_MINTS.has(a.mint)) continue;
    const empty = BigInt(a.amountRaw) === 0n;
    if (wanted.has(a.address) && (empty || burnSet.has(a.address))) cleanups.push({ account: a, burn: burnSet.has(a.address) });
    else if (soldMints.has(a.mint) && empty) cleanups.push({ account: a, burn: false });
  }
  const receipt = await memo(out.sales, cleanups);
  const bh = await latestBlockhash();
  const txs = buildCleanupTxs(owner, cleanups, bh, receipt);
  if (txs.length) {
    step(`Approve the clean-up${txs.length > 1 ? ` (${txs.length} transactions)` : ""} in your wallet`);
    const signed = await signAll(wallet, account, txs);
    for (let k = 0; k < signed.length; k++) {
      step(`Closing accounts (${k + 1} of ${signed.length})`);
      try {
        const sig = await sendAndConfirm(signed[k], bh.lastValidBlockHeight);
        out.cleanupSignatures.push(sig);
        const batch = cleanups.slice(k * PAIRS_PER_TX, (k + 1) * PAIRS_PER_TX);
        out.closed += batch.length;
        const burnt = batch.filter((c) => c.burn && BigInt(c.account.amountRaw) > 0n);
        out.burned += burnt.length;
        out.buriedMints.push(...burnt.map((c) => c.account.mint));
        out.rentLamports += batch.reduce((s, c) => s + c.account.lamports, 0);
      } catch (e) {
        out.errors.push((e as Error).message);
      }
    }
  }
  return out;
}

export async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function memoText(o: { sold: number; buried: number; closed: number; lossUsd: number; csvHash: string }): string {
  return `lastcall:v1|year=${TAX_YEAR}|sold=${o.sold}|buried=${o.buried}|closed=${o.closed}|loss=${o.lossUsd.toFixed(2)}|csv=${o.csvHash.slice(0, 16)}`;
}
