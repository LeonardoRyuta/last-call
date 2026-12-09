import { describe, expect, it } from "vitest";
import { analyze, type Market, type TokenAccount } from "./analyze";
import { DAY, SOL_MINT, USDC_MINT, YEAR_START } from "./constants";
import { buildLedger, key, reconcile, takeFifo, tradeValueUsd, type TokenTransfer } from "./lots";
import { rowFromRealization, toCsv } from "./report";
import { estimate, ratesFor, taxOnNet } from "./tax";
import type { Trade } from "./trades";

const W = "Wallet1111111111111111111111111111111111111";
const A = "MintA111111111111111111111111111111111111111";
const B = "MintB111111111111111111111111111111111111111";
let n = 0;
function trade(ts: number, from: string, fromAmount: number, fromPrice: number, to: string, toAmount: number, toPrice: number, extra: Partial<Trade> = {}): Trade {
  n++;
  return {
    id: `t${n}`, wallet: W, ts, tx: `tx${n}`, pool: "p", dex: "d",
    fromMint: from, toMint: to, fromAmount, toAmount, fromPriceUsd: fromPrice, toPriceUsd: toPrice,
    volumeUsd: fromAmount * fromPrice, anomalous: false, ...extra,
  };
}
const T0 = YEAR_START + 10 * DAY;

describe("trade value", () => {
  it("prefers the stablecoin side, then SOL, then volume", () => {
    expect(tradeValueUsd(trade(T0, USDC_MINT, 100, 1, A, 5, 30))).toBe(100);
    expect(tradeValueUsd(trade(T0, A, 5, 30, SOL_MINT, 2, 60))).toBe(120);
    expect(tradeValueUsd(trade(T0, A, 5, 30, B, 7, 20, { volumeUsd: 140 }))).toBe(140);
  });
  it("falls back to a priced side when volume is anomalous", () => {
    expect(tradeValueUsd(trade(T0, A, 5, 30, B, 7, 20, { volumeUsd: 9e12, anomalous: true }))).toBe(150);
  });
});

describe("FIFO lots", () => {
  it("sells the oldest lot first and splits a lot pro rata", () => {
    const l = buildLedger({
      trades: [
        trade(T0, SOL_MINT, 1, 100, A, 10, 10), // $100 for 10 A
        trade(T0 + DAY, SOL_MINT, 1, 100, A, 10, 10), // another $100 for 10 A... at a different price below
        trade(T0 + 2 * DAY, A, 15, 4, SOL_MINT, 0.6, 100), // sell 15 A for $60
      ],
      transfers: [],
    });
    expect(l.realizations).toHaveLength(1);
    const r = l.realizations[0];
    expect(r.amount).toBeCloseTo(15);
    expect(r.costUsd).toBeCloseTo(150); // 100 + half of 100
    expect(r.proceedsUsd).toBeCloseTo(60);
    expect(r.various).toBe(true);
    const open = l.open.get(key(W, A))!;
    expect(open).toHaveLength(1);
    expect(open[0].amount).toBeCloseTo(5);
    expect(open[0].costUsd).toBeCloseTo(50);
  });

  it("splits a sale into short and long term rows", () => {
    const l = buildLedger({
      trades: [
        trade(T0 - 400 * DAY, USDC_MINT, 100, 1, A, 10, 10),
        trade(T0 - 10 * DAY, USDC_MINT, 100, 1, A, 10, 10),
        trade(T0, A, 20, 1, USDC_MINT, 20, 1),
      ],
      transfers: [],
    });
    const terms = Object.fromEntries(l.realizations.map((r) => [r.term, r]));
    expect(terms.long.proceedsUsd).toBeCloseTo(10);
    expect(terms.long.costUsd).toBeCloseTo(100);
    expect(terms.short.costUsd).toBeCloseTo(100);
  });

  it("gives transferred-in tokens an unknown basis and never counts them", () => {
    const tr: TokenTransfer[] = [{ wallet: W, mint: A, amount: 10, direction: "in", ts: T0, tx: "air" }];
    const l = buildLedger({ trades: [trade(T0 + DAY, A, 10, 1, USDC_MINT, 10, 1)], transfers: tr });
    expect(l.realizations).toHaveLength(1);
    expect(l.realizations[0].costUsd).toBeNull();
    expect(l.realizations[0].term).toBe("unknown");
  });

  it("ignores transfers that belong to a swap", () => {
    const t = trade(T0, USDC_MINT, 100, 1, A, 10, 10);
    const l = buildLedger({ trades: [t], transfers: [{ wallet: W, mint: A, amount: 10, direction: "in", ts: T0, tx: t.tx }] });
    expect(l.open.get(key(W, A))).toHaveLength(1);
  });

  it("a sale with no lots is unknown basis", () => {
    const q: never[] = [];
    const out = takeFifo(q, 5);
    expect(out[0].costUsd).toBeNull();
    expect(out[0].amount).toBe(5);
  });

  it("reconciles lots to the real balance", () => {
    const lots = [
      { wallet: W, mint: A, amount: 10, costUsd: 100, acquiredTs: 1, tx: "a" },
      { wallet: W, mint: A, amount: 10, costUsd: 50, acquiredTs: 2, tx: "b" },
    ];
    const less = reconcile(lots, 5, W, A);
    expect(less).toHaveLength(1);
    expect(less[0].costUsd).toBeCloseTo(25);
    const more = reconcile(lots, 25, W, A);
    expect(more).toHaveLength(3);
    expect(more[2].costUsd).toBeNull();
    expect(more[2].amount).toBeCloseTo(5);
  });
});

describe("tax netting", () => {
  const r = { ordinary: 0.24, longTerm: 0.15, niit: 0 };
  it("caps the loss against ordinary income and carries the rest forward", () => {
    const x = taxOnNet(-10_000, 0, r, 3000);
    expect(x.ordinaryOffset).toBe(3000);
    expect(x.carryforward).toBe(7000);
    expect(x.tax).toBeCloseTo(-720);
  });
  it("nets long-term losses against short-term gains", () => {
    expect(taxOnNet(5000, -2000, r, 3000).tax).toBeCloseTo(720);
    expect(taxOnNet(-2000, 5000, r, 3000).tax).toBeCloseTo(450);
  });
  it("saving from harvesting a $4,000 loss against a $5,000 short-term gain", () => {
    const e = estimate({ short: 5000, long: 0 }, { short: -4000, long: 0 }, r, 3000);
    expect(e.saving).toBeCloseTo(960);
  });
  it("saving is limited by the $3,000 cap with no gains", () => {
    const e = estimate({ short: 0, long: 0 }, { short: -50_000, long: 0 }, r, 3000);
    expect(e.saving).toBeCloseTo(720);
    expect(e.after.carryforward).toBe(47_000);
  });
  it("picks 2026 rates from taxable income", () => {
    expect(ratesFor("single", 80_000)).toEqual({ ordinary: 0.22, longTerm: 0.15, niit: 0 });
    expect(ratesFor("mfj", 60_000).longTerm).toBe(0);
    expect(ratesFor("single", 300_000).niit).toBe(0.038);
  });
});

describe("analysis", () => {
  const acc = (mint: string, amount: number, lamports = 2_039_280): TokenAccount => ({
    wallet: W, address: `acc-${mint}`, mint, program: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    amountRaw: String(amount * 1e6), decimals: 6, amount, lamports, frozen: false,
  });
  const now = T0 + 30 * DAY;
  const ledger = buildLedger({
    trades: [trade(T0, SOL_MINT, 2, 100, A, 100, 2), trade(T0, SOL_MINT, 1, 100, B, 100, 1)],
    transfers: [],
  });
  const markets = new Map<string, Market>([
    [A, { symbol: "AAA", name: "A", priceUsd: 0.5, reserveUsd: 100_000 }],
    [B, { symbol: "BBB", name: "B", priceUsd: 0.9, reserveUsd: 10 }],
  ]);
  const out = analyze(ledger, [acc(A, 100), acc(B, 100), acc("Empty1111", 0)], markets, now);
  const p = Object.fromEntries(out.positions.map((x) => [x.mint, x]));

  it("marks a liquid loser for sale with its loss", () => {
    expect(p[A].status).toBe("harvest");
    expect(p[A].action).toBe("sell");
    expect(p[A].unrealized.short).toBeCloseTo(50 - 200);
  });
  it("marks an illiquid loser dead, worth zero, to bury", () => {
    expect(p[B].status).toBe("dead");
    expect(p[B].action).toBe("bury");
    expect(p[B].unrealized.short).toBeCloseTo(-100);
  });
  it("closes empty accounts for their rent", () => {
    expect(p["Empty1111"].action).toBe("close");
    expect(out.totals.rentLamports).toBe(3 * 2_039_280);
  });
  it("separates sale losses from buried losses", () => {
    expect(out.totals.harvestLoss.short).toBeCloseTo(-150);
    expect(out.totals.buryLoss.short).toBeCloseTo(-100);
  });
  it("a failed Jupiter route turns a harvest into dead", () => {
    const o = analyze(ledger, [acc(A, 100)], markets, now, new Map([[A, { routable: false, outUsd: 0, impact: 1 }]]));
    expect(o.positions[0].status).toBe("dead");
  });
});

describe("csv", () => {
  it("writes 8949 rows and neutralises formula injection", () => {
    const row = rowFromRealization(
      { wallet: W, mint: A, amount: 15, proceedsUsd: 60, costUsd: 150, acquiredTs: T0, various: false, soldTs: T0 + DAY, term: "short", tx: "x" },
      "=HYPERLINK()",
    );
    expect(row.gainLoss).toBe(-90);
    expect(row.box).toBe("I");
    const csv = toCsv([row]);
    expect(csv).toContain("'15 =HYPERLINK()".slice(1));
    expect(csv.split("\n")[1].startsWith("=")).toBe(false);
  });
});
