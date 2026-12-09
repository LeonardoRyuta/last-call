import type { AvgBuy, Market, TokenAccount } from "../core/analyze";
import { DAY, NATIVE_SOL, QUOTE_MINTS, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from "../core/constants";
import { buildLedger, type Ledger, type TokenTransfer } from "../core/lots";
import { dedupeTrades, netTransactions, parseCgTrade, sortTrades, type CgWalletTrade, type Trade } from "../core/trades";
import { cg, rpc } from "./net";

/**
 * History starts on 1 Jan 2025, the day per-wallet basis tracking began (Treas. Reg. §1.1012-1(j)).
 * Lots bought before then would carry a "safe harbor" allocation we cannot see, so a token held
 * since 2024 shows up with an unknown basis for the part that has no history here.
 */
export const HISTORY_START = Date.UTC(2025, 0, 1) / 1000;
const WINDOW = 30 * DAY; // CoinGecko's maximum from/to span for wallet trades and transfers
const MAX_PAGES = 4; // 1,200 trades a month: past that it is a bot, not a person

export interface ScanResult {
  wallet: string;
  trades: Trade[];
  transfers: TokenTransfer[];
  accounts: TokenAccount[];
  markets: Map<string, Market>;
  avgBuy: Map<string, AvgBuy>;
  ledger: Ledger;
  /** Months where the trade list was cut at MAX_PAGES. */
  truncatedMonths: number;
  collapsedLegs: number;
  calls: number;
  at: number;
}

export type Progress = (msg: string, done: number, total: number) => void;

interface Paged<T> {
  data: T[];
  meta?: { next_cursor?: string | null };
}

interface CgTransfer {
  id: string;
  attributes: { tx_hash: string; direction: "in" | "out"; token_address: string; amount: string; block_timestamp: string };
}

export function windows(from: number, to: number): [number, number][] {
  const out: [number, number][] = [];
  for (let a = from; a < to; a += WINDOW) out.push([a, Math.min(a + WINDOW, to)]);
  return out;
}

async function pages<T>(path: string, params: Record<string, string>, count: () => void): Promise<{ items: T[]; truncated: boolean }> {
  const items: T[] = [];
  let cursor: string | null | undefined;
  for (let i = 0; i < MAX_PAGES; i++) {
    const p: Paged<T> = await cg(path, { ...params, per_page: "300", ...(cursor ? { cursor } : {}) });
    count();
    items.push(...p.data);
    cursor = p.meta?.next_cursor;
    if (!cursor) return { items, truncated: false };
  }
  return { items, truncated: true };
}

export async function scanWallet(wallet: string, onProgress: Progress = () => {}, now = Math.floor(Date.now() / 1000)): Promise<ScanResult> {
  const wins = windows(HISTORY_START, now);
  const total = wins.length * 2 + 4;
  let done = 0;
  let calls = 0;
  const tick = (msg: string) => onProgress(msg, ++done, total);
  const count = () => calls++;

  const accountsP = tokenAccounts(wallet).then((a) => (tick("Reading your token accounts"), a));
  let truncatedMonths = 0;
  const tradeLists = await Promise.all(
    wins.map(async ([a, b]) => {
      const r = await pages<CgWalletTrade>(`/onchain/networks/solana/wallets/${wallet}/trades`, { from: String(a), to: String(b - 1) }, count);
      if (r.truncated) truncatedMonths++;
      tick(`Reading your swaps: ${monthLabel(a)}`);
      return r.items;
    }),
  );
  const transferLists = await Promise.all(
    wins.map(async ([a, b]) => {
      const r = await pages<CgTransfer>(`/onchain/networks/solana/wallets/${wallet}/transfers`, { from: String(a), to: String(b - 1) }, count);
      tick(`Reading your transfers: ${monthLabel(a)}`);
      return r.items;
    }),
  );
  const accounts = await accountsP;
  const avgBuy = await walletAvgBuy(wallet, count).catch(() => new Map<string, AvgBuy>());
  tick("Reading CoinGecko's buy prices for your coins");

  const parsed = dedupeTrades(tradeLists.flat().map((t) => parseCgTrade(t, wallet)));
  const { trades, collapsed } = netTransactions(sortTrades(parsed), (m) => QUOTE_MINTS.has(m));
  const transfers: TokenTransfer[] = transferLists
    .flat()
    .filter((t) => t.attributes.token_address !== NATIVE_SOL)
    .map((t) => ({
      wallet,
      mint: t.attributes.token_address,
      amount: Number(t.attributes.amount),
      direction: t.attributes.direction,
      ts: Math.floor(Date.parse(t.attributes.block_timestamp) / 1000),
      tx: t.attributes.tx_hash,
    }));

  const held = [...new Set(accounts.filter((a) => a.amount > 0 && !QUOTE_MINTS.has(a.mint)).map((a) => a.mint))];
  const markets = await marketsFor(held, count);
  tick("Pricing what you hold");
  const ledger = buildLedger({ trades, transfers });
  tick("Matching every buy to every sale");
  return { wallet, trades, transfers, accounts, markets, avgBuy, ledger, truncatedMonths, collapsedLegs: collapsed, calls, at: now };
}

interface PnlStat {
  address: string;
  average_buy_price_usd: string | null;
  total_buy_count: number;
  unrealized_pnl_usd: string | null;
}

/** CoinGecko's per-token average buy price for this wallet, for tokens it still holds. */
export async function walletAvgBuy(wallet: string, count: () => void = () => {}): Promise<Map<string, AvgBuy>> {
  const out = new Map<string, AvgBuy>();
  for (let page = 1; page <= 3; page++) {
    const r: { data: { attributes: { token_stats: PnlStat[] } } } = await cg(`/onchain/wallets/${wallet}/pnl`, {
      networks: "solana",
      per_page: "300",
      page: String(page),
      sort: "unrealized_pnl_usd_desc",
    });
    count();
    const stats = r.data?.attributes?.token_stats ?? [];
    for (const t of stats) {
      const avg = Number(t.average_buy_price_usd);
      if (t.unrealized_pnl_usd !== null && Number.isFinite(avg) && avg > 0) out.set(t.address, { averageBuyUsd: avg, buyCount: t.total_buy_count });
    }
    if (stats.length < 300) break;
  }
  return out;
}

function monthLabel(ts: number): string {
  return new Date(ts * 1000).toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

interface MultiToken {
  attributes: { address: string; name: string; symbol: string; price_usd: string | null; total_reserve_in_usd: string | null; image_url: string | null };
}

export async function marketsFor(mints: string[], count: () => void = () => {}): Promise<Map<string, Market>> {
  const out = new Map<string, Market>();
  const chunks: string[][] = [];
  for (let i = 0; i < mints.length; i += 30) chunks.push(mints.slice(i, i + 30));
  await Promise.all(
    chunks.map(async (c) => {
      const r: { data: MultiToken[] } = await cg(`/onchain/networks/solana/tokens/multi/${c.join(",")}`);
      count();
      for (const t of r.data) {
        const a = t.attributes;
        const num = (s: string | null) => (s === null || s === undefined || s === "" ? null : Number.isFinite(Number(s)) ? Number(s) : null);
        out.set(a.address, {
          symbol: unescapeHtml(a.symbol),
          name: unescapeHtml(a.name),
          priceUsd: num(a.price_usd),
          reserveUsd: num(a.total_reserve_in_usd),
          image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
        });
      }
    }),
  );
  return out;
}

/** CoinGecko returns token names HTML-escaped ("J&amp;P"); React escapes again on render. */
export function unescapeHtml(s: string): string {
  return (s ?? "").replace(/&(amp|lt|gt|quot|#39|#x27);/g, (_, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", "#x27": "'" })[e] ?? _);
}

interface ParsedAccount {
  pubkey: string;
  account: {
    lamports: number;
    owner: string;
    data: {
      parsed: {
        info: {
          mint: string;
          owner: string;
          state: string;
          closeAuthority?: string;
          tokenAmount: { amount: string; decimals: number; uiAmountString: string };
          extensions?: { extension: string; state?: Record<string, unknown> }[];
        };
      };
    };
  };
}

export async function tokenAccounts(wallet: string): Promise<TokenAccount[]> {
  const lists = await Promise.all(
    [TOKEN_PROGRAM, TOKEN_2022_PROGRAM].map((programId) =>
      rpc<{ value: ParsedAccount[] }>("getTokenAccountsByOwner", [wallet, { programId }, { encoding: "jsonParsed", commitment: "confirmed" }]),
    ),
  );
  return lists.flatMap((l) => l.value.map((v) => toAccount(wallet, v)));
}

export function toAccount(wallet: string, v: ParsedAccount): TokenAccount {
  const info = v.account.data.parsed.info;
  let closeBlocked: string | undefined;
  // Trading bots often make themselves the close authority so they can collect the rent later.
  if (info.closeAuthority && info.closeAuthority !== wallet) closeBlocked = `another app (${info.closeAuthority.slice(0, 4)}…) holds the right to close it`;
  for (const e of info.extensions ?? []) {
    if (e.extension === "transferFeeAmount" && Number((e.state as { withheldAmount?: number | string })?.withheldAmount ?? 0) > 0) closeBlocked = "the token holds back transfer fees";
    if (e.extension === "confidentialTransferAccount") closeBlocked = "it has a confidential balance";
  }
  return {
    wallet,
    address: v.pubkey,
    mint: info.mint,
    program: v.account.owner,
    amountRaw: info.tokenAmount.amount,
    decimals: info.tokenAmount.decimals,
    amount: Number(info.tokenAmount.uiAmountString),
    lamports: v.account.lamports,
    frozen: info.state === "frozen",
    closeBlocked,
  };
}
