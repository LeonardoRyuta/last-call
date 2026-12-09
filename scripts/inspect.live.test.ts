import { appendFileSync, readFileSync } from "node:fs";
import { it } from "vitest";
import { handleCg, handleRpc } from "../api/_proxy";
import { scanWallet } from "../src/lib/scan";
const env = Object.fromEntries(readFileSync(".env", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const rf = globalThis.fetch;
globalThis.fetch = (async (i: any, init?: any) => { const u = typeof i === "string" ? i : i instanceof URL ? i.toString() : i.url; if (u.startsWith("/api/")) { const r = new Request("http://l" + u, init); return u.startsWith("/api/cg") ? handleCg(r, env) : handleRpc(r, env); } return rf(i, init); }) as any;
const out = (s: string) => appendFileSync("scratch-inspect.txt", s + "\n");
it("inspect", { timeout: 300000 }, async () => {
  const scan = await scanWallet(process.env.W!);
  const unk = scan.ledger.realizations.filter((x) => x.costUsd === null);
  const mints = [...new Set(unk.map((x) => x.mint))];
  out(`unknown mints ${mints.length}, rows ${unk.length}`);
  for (const m of mints.slice(0, 4)) {
    out("MINT " + m);
    for (const t of scan.transfers.filter((t) => t.mint === m).slice(0, 4)) out(`  transfer ${t.direction} ${t.amount} ${t.ts} ${t.tx.slice(0, 12)}`);
    for (const t of scan.trades.filter((t) => t.fromMint === m || t.toMint === m).slice(0, 4)) out(`  trade ${t.fromMint === m ? "sell" : "buy"} ${t.fromMint.slice(0,4)}->${t.toMint.slice(0,4)} ${t.fromAmount} ${t.toAmount} ${t.ts} ${t.tx.slice(0, 12)} ${t.dex}`);
  }
});
