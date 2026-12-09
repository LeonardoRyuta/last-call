import { CASH_MINTS, DEAD_RESERVE_USD, MAX_PRICE_IMPACT, YEAR_END, YEAR_START } from "./constants";
import { isSol, key, reconcile, termOf, type Ledger, type Lot, type Realization } from "./lots";

/** One SPL token account owned by the wallet, read from Solana RPC. */
export interface TokenAccount {
  wallet: string;
  address: string;
  mint: string;
  program: string;
  /** Raw base-unit amount as a decimal string (u64 does not fit a JS number). */
  amountRaw: string;
  decimals: number;
  amount: number;
  lamports: number;
  frozen: boolean;
  /** Token-2022 extensions that stop the account from being closed (withheld fees, confidential balance…). */
  closeBlocked?: string;
}

export interface Market {
  symbol: string;
  name: string;
  priceUsd: number | null;
  /** Total liquidity in the token's pools, from CoinGecko. */
  reserveUsd: number | null;
  image?: string | null;
}

/** What a Jupiter quote for selling the whole balance into USDC said. */
export interface SellCheck {
  routable: boolean;
  outUsd: number;
  /** 1 - quoted / CoinGecko value. */
  impact: number;
}

/** CoinGecko's per-token wallet PnL figures, used where the swap history has gaps. */
export interface AvgBuy {
  averageBuyUsd: number;
  buyCount: number;
}

export type Status = "harvest" | "winner" | "unknown" | "dead" | "spam" | "empty";
export type Action = "sell" | "bury" | "close" | "none";

export interface Position {
  wallet: string;
  mint: string;
  symbol: string;
  name: string;
  image?: string | null;
  accounts: TokenAccount[];
  balance: number;
  priceUsd: number | null;
  reserveUsd: number | null;
  valueUsd: number;
  lots: Lot[];
  knownAmount: number;
  knownCostUsd: number;
  /** Market value of the lots whose cost is known. */
  knownValueUsd: number;
  unknownAmount: number;
  /** Amount whose cost comes from CoinGecko's average buy price instead of a matched swap. */
  estimatedAmount: number;
  /** Gain (positive) or loss (negative) if sold now, on the known-basis lots, by holding period. */
  unrealized: { short: number; long: number };
  sellable: boolean | null;
  sell?: SellCheck;
  status: Status;
  action: Action;
  /** Lamports that come back when the token account(s) close. */
  rentLamports: number;
  notes: string[];
}

export interface Analysis {
  positions: Position[];
  realized: { short: number; long: number; unknownProceeds: number; rows: Realization[] };
  totals: {
    harvestLoss: { short: number; long: number };
    buryLoss: { short: number; long: number };
    rentLamports: number;
    accountsToClose: number;
    coverage: number | null;
  };
}

export function analyze(
  ledger: Ledger,
  accounts: TokenAccount[],
  markets: Map<string, Market>,
  now: number,
  sellChecks: Map<string, SellCheck> = new Map(),
  avgBuy: Map<string, AvgBuy> = new Map(),
): Analysis {
  const byMint = new Map<string, TokenAccount[]>();
  for (const a of accounts) {
    if (CASH_MINTS.has(a.mint) || isSol(a.mint)) continue;
    const k = key(a.wallet, a.mint);
    const g = byMint.get(k);
    if (g) g.push(a);
    else byMint.set(k, [a]);
  }
  const positions: Position[] = [];
  for (const [k, accs] of byMint) {
    const { wallet, mint } = accs[0];
    const balance = accs.reduce((s, a) => s + a.amount, 0);
    const m = markets.get(mint);
    const lots = balance > 0 ? fillGaps(reconcile(ledger.open.get(k) ?? [], balance, wallet, mint), avgBuy.get(mint)) : [];
    positions.push(position(wallet, mint, accs, balance, lots, m, now, sellChecks.get(mint)));
  }
  positions.sort((a, b) => order(a) - order(b) || lossOf(a) - lossOf(b) || b.valueUsd - a.valueUsd);

  const rows = ledger.realizations.filter((r) => r.soldTs >= YEAR_START && r.soldTs < YEAR_END);
  const realized = { short: 0, long: 0, unknownProceeds: 0, rows };
  for (const r of rows) {
    if (r.costUsd === null) realized.unknownProceeds += r.proceedsUsd;
    else if (r.term === "long") realized.long += r.proceedsUsd - r.costUsd;
    else realized.short += r.proceedsUsd - r.costUsd;
  }

  const totals = {
    harvestLoss: { short: 0, long: 0 },
    buryLoss: { short: 0, long: 0 },
    rentLamports: 0,
    accountsToClose: 0,
    coverage: null as number | null,
  };
  let held = 0;
  let known = 0;
  for (const p of positions) {
    const target = p.action === "sell" ? totals.harvestLoss : p.action === "bury" ? totals.buryLoss : null;
    if (target) {
      target.short += Math.min(0, p.unrealized.short);
      target.long += Math.min(0, p.unrealized.long);
    }
    if (p.action !== "none") {
      totals.rentLamports += p.rentLamports;
      totals.accountsToClose += p.accounts.filter((a) => !a.closeBlocked).length;
    }
    held += p.valueUsd;
    known += p.knownValueUsd;
  }
  totals.coverage = held > 0 ? known / held : null;
  return { positions, realized, totals };
}

/**
 * Swaps signed by a trading bot (the bot pays the fee, the tokens land in the user's wallet) are
 * missing from the wallet trades endpoint, but CoinGecko's wallet PnL still counts them. For
 * amounts with no matched swap, use CoinGecko's average buy price, marked as an estimate.
 */
export function fillGaps(lots: Lot[], avg: AvgBuy | undefined): Lot[] {
  if (!avg || !(avg.averageBuyUsd > 0) || !Number.isFinite(avg.averageBuyUsd) || avg.buyCount <= 0) return lots;
  return lots.map((l) => (l.costUsd === null && l.acquiredTs === null ? { ...l, costUsd: l.amount * avg.averageBuyUsd, estimated: true } : l));
}

function order(p: Position): number {
  return { harvest: 0, dead: 1, winner: 2, unknown: 3, spam: 4, empty: 5 }[p.status];
}
const lossOf = (p: Position) => p.unrealized.short + p.unrealized.long;

export function position(
  wallet: string,
  mint: string,
  accounts: TokenAccount[],
  balance: number,
  lots: Lot[],
  m: Market | undefined,
  now: number,
  sell?: SellCheck,
): Position {
  const price = m?.priceUsd ?? null;
  const reserve = m?.reserveUsd ?? null;
  const notes: string[] = [];
  let knownAmount = 0;
  let knownCost = 0;
  let unknownAmount = 0;
  let estimatedAmount = 0;
  const unrealized = { short: 0, long: 0 };
  // A token nobody can sell is worth nothing, whatever its last quoted price.
  const marketDead = balance > 0 && (price === null || reserve === null || reserve < DEAD_RESERVE_USD);
  const routeDead = sell !== undefined && (!sell.routable || sell.impact > MAX_PRICE_IMPACT);
  const dead = marketDead || routeDead;
  const unit = dead ? 0 : (price ?? 0);
  for (const l of lots) {
    if (l.costUsd === null) {
      unknownAmount += l.amount;
      continue;
    }
    knownAmount += l.amount;
    knownCost += l.costUsd;
    if (l.estimated) estimatedAmount += l.amount;
    const g = l.amount * unit - l.costUsd;
    if (termOf(l.acquiredTs, now) === "long") unrealized.long += g;
    else unrealized.short += g;
  }
  const valueUsd = balance * unit;
  const knownValueUsd = knownAmount * unit;
  const rentLamports = accounts.filter((a) => !a.closeBlocked).reduce((s, a) => s + a.lamports, 0);
  const sellable = balance === 0 ? null : dead ? false : sell ? true : null;

  let status: Status;
  let action: Action;
  const loss = unrealized.short + unrealized.long;
  if (balance === 0) {
    status = "empty";
    action = "close";
  } else if (knownAmount === 0) {
    status = dead ? "spam" : "unknown";
    action = dead ? "bury" : "none";
    if (!dead) notes.push("Arrived by transfer, so its cost is unknown. Not counted.");
  } else if (dead) {
    status = "dead";
    action = loss < 0 ? "bury" : "none";
    notes.push(marketDead ? "No market left: CoinGecko shows almost no liquidity." : "Jupiter can't sell it at a fair price.");
  } else if (loss < 0) {
    status = "harvest";
    action = "sell";
  } else {
    status = "winner";
    action = "none";
  }
  if (estimatedAmount > 0) notes.push("Part of the cost is CoinGecko's average buy price: some buys were made through a trading bot and are not in the swap history.");
  if (unknownAmount > 0 && knownAmount > 0) notes.push(`${fmtAmount(unknownAmount)} of it has no known cost and is left out.`);
  if (accounts.some((a) => a.frozen)) {
    notes.push("The token's issuer froze this account, so it can't be sold or closed.");
    action = "none";
  }
  const blocked = accounts.find((a) => a.closeBlocked);
  if (blocked) notes.push(`Account can't be closed: ${blocked.closeBlocked}.`);
  return {
    wallet,
    mint,
    symbol: m?.symbol ?? short(mint),
    name: m?.name ?? "Unknown token",
    image: m?.image,
    accounts,
    balance,
    priceUsd: price,
    reserveUsd: reserve,
    valueUsd,
    lots,
    knownAmount,
    knownCostUsd: knownCost,
    knownValueUsd,
    unknownAmount,
    estimatedAmount,
    unrealized,
    sellable,
    sell,
    status,
    action,
    rentLamports,
    notes,
  };
}

export const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;
function fmtAmount(n: number): string {
  return n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : n.toPrecision(3);
}
