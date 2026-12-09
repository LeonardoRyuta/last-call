import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { useEffect, useState } from "react";
import type { Position } from "../core/analyze";
import { rowFromRealization, toCsv } from "../core/report";
import { dryRun, execute, memoText, sha256Hex, type DryRun, type Outcome } from "../lib/plan";
import { sol, usd, usdSmart } from "./format";

/**
 * The dry run, then the real thing. Nothing is signed until the user has seen every sale's
 * Jupiter quote and every clean-up transaction has passed a mainnet simulation.
 */
export function Review(props: {
  /** Null in read-only mode: the dry run still runs, signing is disabled. */
  wallet: Wallet | null;
  account: WalletAccount | null;
  owner: string;
  sells: Position[];
  cleanups: Position[];
  harvestLoss: number;
  onClose: () => void;
  onDone: (o: Outcome) => void;
}) {
  const { wallet, account, owner, sells, cleanups, harvestLoss, onClose, onDone } = props;
  const [dry, setDry] = useState<DryRun | null>(null);
  const [msg, setMsg] = useState("Preparing");
  const [err, setErr] = useState("");
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState<string[]>([]);

  useEffect(() => {
    let live = true;
    dryRun(owner, sells, cleanups, (m) => live && setMsg(m))
      .then((d) => live && setDry(d))
      .catch((e) => live && setErr((e as Error).message));
    return () => {
      live = false;
    };
    // Run once when the sheet opens; the plan is fixed while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sellable = dry ? dry.sells.filter((s) => s.order && !s.error && s.outUsd > 0) : [];
  const unsellable = dry ? dry.sells.filter((s) => !(s.order && !s.error && s.outUsd > 0)) : [];
  const simsOk = dry ? dry.sims.every((s) => s.ok) : false;

  async function go() {
    if (!dry || !wallet || !account) return;
    setRunning(true);
    setErr("");
    const step = (m: string) => setLog((l) => [...l, m]);
    try {
      const o = await execute(
        wallet,
        account,
        sellable.map((s) => s.position),
        cleanups,
        async (sales, cl) => {
          const rows = sales.flatMap((s) => s.rows.map((r) => rowFromRealization(r, s.position.symbol)));
          const loss = rows.reduce((t, r) => t + (r.gainLoss ?? 0), 0);
          return memoText({
            sold: sales.length,
            buried: cl.filter((c) => c.burn).length,
            closed: cl.length,
            lossUsd: loss,
            csvHash: await sha256Hex(toCsv(rows)),
          });
        },
        step,
      );
      step("Done");
      onDone(o);
    } catch (e) {
      const m = (e as Error).message || String(e);
      setErr(/reject|denied|cancel/i.test(m) ? "You declined in your wallet. Nothing was sent." : m);
      setRunning(false);
    }
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="review-title">
      <div className="sheet">
        <h2 id="review-title">{wallet ? "Check before you sign" : "Preview the plan"}</h2>
        <p className="fine">
          Everything below was quoted by Jupiter and simulated on Solana mainnet. Nothing has been signed yet.
        </p>
        {!dry && !err ? <p className="log">{msg}…</p> : null}
        {dry ? (
          <>
            {dry.sells.length ? (
              <>
                <h3>Sell {sellable.length} for USDC</h3>
                <ul className="plan">
                  {dry.sells.map((s) => (
                    <li key={s.position.mint}>
                      <span>
                        {s.position.symbol} <span className="fine">({usdSmart(s.position.unrealized.short + s.position.unrealized.long)} loss)</span>
                      </span>
                      {s.order && !s.error && s.outUsd > 0 ? (
                        <span className="ok">≈ {usdSmart(s.outUsd)} USDC</span>
                      ) : (
                        <span className="bad">{s.error ? "No route right now" : "Can't be sold"}: skipped</span>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="fine">
                  Jupiter charges {dry.feeBpsMax / 100}% on each sale, included in the amounts above. Last Call charges nothing.
                  {unsellable.length ? ` ${unsellable.length} coin(s) couldn't be sold; you can bury them after a rescan.` : ""}
                </p>
              </>
            ) : null}
            {dry.cleanups.length ? (
              <>
                <h3>Clear out {dry.cleanups.length} account{dry.cleanups.length === 1 ? "" : "s"}</h3>
                <ul className="plan">
                  <li>
                    <span>Burn {dry.cleanups.filter((c) => c.burn).length} dead coin(s), close {dry.cleanups.length} account(s)</span>
                    <span className="ok">+{sol(dry.rentLamports)}{dry.sells.length ? " + rent from sold coins" : ""}</span>
                  </li>
                  {dry.sims.map((s, i) => (
                    <li key={i}>
                      <span className="mono">Clean-up transaction {i + 1}: simulated</span>
                      {s.ok ? <span className="ok">OK</span> : <span className="bad">would fail: {JSON.stringify(s.err)}</span>}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <p className="fine">
              Accounts emptied by the sales are closed too, so their rent comes back. The last transaction carries a memo with a fingerprint of
              your sales file, a dated record onchain that you sold before year end. Every clean-up instruction is Burn, Close or Memo; rent
              always goes to your own wallet.
            </p>
            {harvestLoss < 0 ? <p className="fine">Losses claimed: {usd(-harvestLoss)} (estimate before fees and price moves).</p> : null}
          </>
        ) : null}
        {log.length ? (
          <div className="log" aria-live="polite">
            {log.map((l, i) => (
              <div key={i}>› {l}</div>
            ))}
          </div>
        ) : null}
        {err ? <p className="err">{err}</p> : null}
        <div className="foot">
          <button className="btn ghost" onClick={onClose} disabled={running}>Cancel</button>
          {wallet ? (
            <button className="btn primary" onClick={go} disabled={!dry || running || (!sellable.length && !dry.cleanups.length) || (dry.sims.length > 0 && !simsOk)}>
              {running ? "Working…" : `Sign in ${wallet.name}`}
            </button>
          ) : (
            <span className="fine">Read only: connect this wallet to sign.</span>
          )}
        </div>
      </div>
    </div>
  );
}
