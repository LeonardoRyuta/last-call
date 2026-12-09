/**
 * A deliberately simple US federal estimate: marginal rates, no state tax, no AMT.
 * It answers one question, "how much smaller does my 2026 bill get if I sell these losers now?",
 * by computing the tax on the year's net capital gain twice, without and with the harvest.
 *
 * Netting follows Schedule D: short-term and long-term are netted inside each bucket, then
 * against each other; a net loss offsets up to $3,000 of ordinary income and the rest carries forward with no expiry (IRC §1211(b), §1212(b)).
 */

/** Only the two statuses whose 2026 tables are checked against Rev. Proc. 2025-32 in docs/research/tax-rules.md. */
export type FilingStatus = "single" | "mfj";

export interface Rates {
  /** Marginal rate on ordinary income, which is also the short-term capital gains rate. */
  ordinary: number;
  /** Long-term capital gains rate: 0, 15 or 20 percent. */
  longTerm: number;
  /** 3.8% net investment income tax, when modified AGI is above the threshold. */
  niit: number;
}

export interface Brackets {
  ordinary: [upTo: number, rate: number][];
  longTerm: [upTo: number, rate: number][];
  niitThreshold: number;
  lossLimit: number;
}

/**
 * 2026 thresholds from IRS Rev. Proc. 2025-32 (taxable income). NIIT thresholds are fixed in
 * statute (IRC §1411) and not indexed.
 */
export const BRACKETS_2026: Record<FilingStatus, Brackets> = {
  single: {
    ordinary: [[12_400, 0.1], [50_400, 0.12], [105_700, 0.22], [201_775, 0.24], [256_225, 0.32], [640_600, 0.35], [Infinity, 0.37]],
    longTerm: [[49_450, 0], [545_500, 0.15], [Infinity, 0.2]],
    niitThreshold: 200_000,
    lossLimit: 3_000,
  },
  mfj: {
    ordinary: [[24_800, 0.1], [100_800, 0.12], [211_400, 0.22], [403_550, 0.24], [512_450, 0.32], [768_700, 0.35], [Infinity, 0.37]],
    longTerm: [[98_900, 0], [613_700, 0.15], [Infinity, 0.2]],
    niitThreshold: 250_000,
    lossLimit: 3_000,
  },
};

export function ratesFor(status: FilingStatus, taxableIncome: number, brackets = BRACKETS_2026): Rates {
  const b = brackets[status];
  const pick = (table: [number, number][]) => table.find(([upTo]) => taxableIncome <= upTo)?.[1] ?? table[table.length - 1][1];
  return { ordinary: pick(b.ordinary), longTerm: pick(b.longTerm), niit: taxableIncome > b.niitThreshold ? 0.038 : 0 };
}

export interface NetResult {
  /** Federal tax attributable to the year's capital gains (negative: a loss lowers tax on other income). */
  tax: number;
  netShort: number;
  netLong: number;
  /** Net capital loss used against ordinary income this year. */
  ordinaryOffset: number;
  /** Net capital loss left over for future years. */
  carryforward: number;
}

export function taxOnNet(st: number, lt: number, r: Rates, lossLimit: number): NetResult {
  const net = st + lt;
  let tax = 0;
  let ordinaryOffset = 0;
  let carryforward = 0;
  if (net < 0) {
    ordinaryOffset = Math.min(lossLimit, -net);
    carryforward = -net - ordinaryOffset;
    tax = -ordinaryOffset * r.ordinary;
  } else if (st >= 0 && lt >= 0) {
    tax = st * (r.ordinary + r.niit) + lt * (r.longTerm + r.niit);
  } else if (st > 0) {
    // Long-term loss absorbs part of the short-term gain; what is left is short-term.
    tax = net * (r.ordinary + r.niit);
  } else {
    tax = net * (r.longTerm + r.niit);
  }
  return { tax, netShort: st, netLong: lt, ordinaryOffset, carryforward };
}

export interface Estimate {
  before: NetResult;
  after: NetResult;
  /** Tax saved for 2026 by harvesting: before minus after. Never negative for pure losses. */
  saving: number;
}

export function estimate(
  realized: { short: number; long: number },
  harvest: { short: number; long: number },
  r: Rates,
  lossLimit: number,
): Estimate {
  const before = taxOnNet(realized.short, realized.long, r, lossLimit);
  const after = taxOnNet(realized.short + harvest.short, realized.long + harvest.long, r, lossLimit);
  return { before, after, saving: before.tax - after.tax };
}
