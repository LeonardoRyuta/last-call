import { useEffect, useRef } from "react";
import type { Analysis } from "../core/analyze";
import { TAX_YEAR } from "../core/constants";
import { rowFromRealization, type Row8949 } from "../core/report";
import type { Outcome } from "../lib/plan";
import type { ScanResult } from "../lib/scan";
import { explorerTx, sol, usd } from "./format";

export interface CardData {
  sold: string[];
  buried: string[];
  lossUsd: number;
  rentLamports: number;
}

/** The shareable 1200×630 card: a row of tombstones, one per coin let go. */
export function drawCard(c: HTMLCanvasElement, d: CardData) {
  const W = 1200;
  const H = 630;
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1f0f12");
  bg.addColorStop(1, "#0d0607");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // moon
  const moon = g.createRadialGradient(1010, 120, 10, 1010, 120, 160);
  moon.addColorStop(0, "rgba(255,181,71,0.55)");
  moon.addColorStop(1, "rgba(255,181,71,0)");
  g.fillStyle = moon;
  g.fillRect(820, 0, 380, 320);
  g.fillStyle = "#ffd28a";
  g.beginPath();
  g.arc(1010, 120, 44, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = "#ffb547";
  g.font = "600 22px 'JetBrains Mono', monospace";
  g.fillText(`LAST CALL · ${TAX_YEAR}`, 60, 80);
  g.fillStyle = "#f6ead8";
  g.font = "800 64px 'Bricolage Grotesque', sans-serif";
  const n = d.sold.length + d.buried.length;
  g.fillText(`I let go of ${n} coin${n === 1 ? "" : "s"}.`, 60, 160);
  g.font = "500 30px 'Instrument Sans', sans-serif";
  g.fillStyle = "#b9a493";
  const parts = [];
  if (d.lossUsd < 0) parts.push(`${usd(-d.lossUsd)} of losses claimed for ${TAX_YEAR}`);
  if (d.rentLamports > 0) parts.push(`${sol(d.rentLamports)} back`);
  g.fillText(parts.join(" · ") || "Wallet cleaned up before year end", 60, 210);

  // ground
  g.fillStyle = "#170b0d";
  g.fillRect(0, 520, W, 110);
  const names = [...d.sold, ...d.buried].slice(0, 8);
  const w = 118;
  const gap = Math.min(28, (W - 120 - names.length * w) / Math.max(1, names.length - 1));
  names.forEach((name, i) => {
    const x = 60 + i * (w + gap);
    const h = 170 + ((i * 37) % 50);
    const y = 525 - h;
    g.fillStyle = "#3a2427";
    g.beginPath();
    g.moveTo(x, 525);
    g.lineTo(x, y + w / 2);
    g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
    g.lineTo(x + w, 525);
    g.closePath();
    g.fill();
    g.strokeStyle = "#5a3a3d";
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = "#f6ead8";
    g.textAlign = "center";
    g.font = "700 15px 'JetBrains Mono', monospace";
    g.fillText("RIP", x + w / 2, y + 52);
    g.font = "800 20px 'Bricolage Grotesque', sans-serif";
    const label = name.length > 9 ? name.slice(0, 8) + "…" : name;
    g.fillText(label, x + w / 2, y + 86);
    g.textAlign = "left";
  });
  g.fillStyle = "#7d6a5f";
  g.font = "500 20px 'Instrument Sans', sans-serif";
  g.fillText("Data by CoinGecko API · sold on Solana via Jupiter", 60, 590);
}

export function Graveyard(props: { outcome: Outcome; scan: ScanResult; analysis: Analysis; onCsv: (extra: Row8949[]) => void; onRescan: () => void }) {
  const { outcome, scan, onCsv, onRescan } = props;
  const ref = useRef<HTMLCanvasElement>(null);
  const saleRows = outcome.sales.flatMap((s) => s.rows.map((r) => rowFromRealization(r, s.position.symbol, "Sold with Last Call")));
  const loss = saleRows.reduce((t, r) => t + (r.gainLoss ?? 0), 0);
  const data: CardData = {
    sold: outcome.sales.map((s) => s.position.symbol),
    buried: outcome.buriedMints.map((m) => scan.markets.get(m)?.symbol ?? m.slice(0, 4)),
    lossUsd: loss,
    rentLamports: outcome.rentLamports,
  };
  useEffect(() => {
    if (!ref.current) return;
    document.fonts.ready.then(() => ref.current && drawCard(ref.current, data));
  });

  const share = `I sold ${data.sold.length} losing coins before year end with Last Call: ${loss < 0 ? usd(-loss) + " of losses for my 2026 taxes" : "wallet cleaned up"}${data.rentLamports ? ` and ${sol(data.rentLamports)} back` : ""}. Data by @coingecko_api, built for @superteam`;
  const memoSig = outcome.cleanupSignatures[outcome.cleanupSignatures.length - 1];

  return (
    <section style={{ padding: "30px 0" }}>
      <div className="kicker">Done</div>
      <h1 style={{ fontSize: "clamp(36px,5vw,60px)" }}>
        {loss < 0 ? <>You locked in <span className="neon">{usd(-loss)}</span> of losses.</> : <>Wallet cleaned up.</>}
      </h1>
      <p className="lede">
        {outcome.sales.length} sold · {outcome.closed} account{outcome.closed === 1 ? "" : "s"} closed · {sol(outcome.rentLamports)} back in your wallet.
        {memoSig ? (
          <>
            {" "}Your receipt is onchain: <a href={explorerTx(memoSig)} target="_blank" rel="noreferrer">view the memo</a>.
          </>
        ) : null}
      </p>
      {outcome.failedSales.length ? (
        <p className="note warn">
          Not sold: {outcome.failedSales.map((f) => `${f.position.symbol} (${f.error})`).join("; ")}. Scan again to retry or bury them.
        </p>
      ) : null}
      {outcome.errors.length ? <p className="note warn">{outcome.errors.join(" ")}</p> : null}
      <div className="graveyard">
        <canvas ref={ref} aria-label="Your Last Call graveyard card" />
        <div className="cta">
          <button className="btn primary" onClick={() => onCsv(saleRows)}>Download {TAX_YEAR} sales (CSV)</button>
          <button
            className="btn"
            onClick={() => {
              const a = document.createElement("a");
              a.href = ref.current!.toDataURL("image/png");
              a.download = "last-call-graveyard.png";
              a.click();
            }}
          >
            Save the card
          </button>
          <a className="btn" href={`https://x.com/intent/post?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer">Share on X</a>
          <button className="btn ghost" onClick={onRescan}>Scan again</button>
        </div>
      </div>
      <div className="group">
        <h3>Your sales</h3>
        <ul className="plan">
          {outcome.sales.map((s) => (
            <li key={s.signature}>
              <span>{s.position.symbol} → {usd(s.proceedsUsd, 2)} USDC</span>
              <a className="mono" href={explorerTx(s.signature)} target="_blank" rel="noreferrer">view</a>
            </li>
          ))}
        </ul>
        <p className="fine">Don't buy these back for at least 31 days. Estimates only, not tax advice.</p>
      </div>
    </section>
  );
}
