import type { Realization, Term } from "./lots";

/**
 * Form 8949-style rows. Self-custodied DEX swaps get no Form 1099-DA, so they belong in the
 * "not reported to you on a 1099" boxes of the digital-asset section (see FORM_BOX).
 */
export interface Row8949 {
  description: string;
  dateAcquired: string; // MM/DD/YYYY, or VARIOUS / UNKNOWN
  dateSold: string;
  proceeds: number;
  costBasis: number | null;
  gainLoss: number | null;
  term: Term;
  box: string;
  tx: string;
  wallet: string;
  note: string;
}

/**
 * Box letters for digital assets with no Form 1099-DA, from the 2025 Form 8949 instructions:
 * Part I (short term) box I and Part II (long term) box L. If the IRS changes them, this is the one
 * place to update.
 */
export const FORM_BOX: Record<Exclude<Term, "unknown">, string> = { short: "I", long: "L" };

export function usDate(ts: number | null): string {
  if (ts === null) return "UNKNOWN";
  const d = new Date(ts * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())}/${d.getUTCFullYear()}`;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function rowFromRealization(r: Realization, symbol: string, note = ""): Row8949 {
  const cost = r.costUsd === null ? null : r2(r.costUsd);
  const proceeds = r2(r.proceedsUsd);
  return {
    description: `${fmtQty(r.amount)} ${symbol}`,
    dateAcquired: r.various ? "VARIOUS" : usDate(r.acquiredTs),
    dateSold: usDate(r.soldTs),
    proceeds,
    costBasis: cost,
    gainLoss: cost === null ? null : r2(proceeds - cost),
    term: r.term,
    box: r.term === "unknown" ? "" : FORM_BOX[r.term],
    tx: r.tx,
    wallet: r.wallet,
    note: note || (r.costUsd === null ? "Cost unknown: arrived by transfer. Add your cost before filing." : ""),
  };
}

export function fmtQty(n: number): string {
  if (n >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return n.toPrecision(4);
}

const HEAD = ["Description", "Date acquired", "Date sold", "Proceeds", "Cost basis", "Gain or (loss)", "Term", "Form 8949 box", "Wallet", "Transaction", "Note"];

function cell(v: string | number | null): string {
  if (v === null) return "";
  const s = typeof v === "number" ? v.toFixed(2) : v;
  // Quote anything with a delimiter, and neutralise spreadsheet formula prefixes.
  const safe = /^[=+\-@\t\r]/.test(s) && typeof v !== "number" ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows: Row8949[]): string {
  const lines = [HEAD.join(",")];
  for (const r of rows) {
    lines.push(
      [r.description, r.dateAcquired, r.dateSold, r.proceeds, r.costBasis, r.gainLoss, r.term, r.box, r.wallet, r.tx, r.note].map(cell).join(","),
    );
  }
  return lines.join("\n") + "\n";
}
