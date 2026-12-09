import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { useCallback, useEffect, useState } from "react";
import { scanWallet, type ScanResult } from "../lib/scan";
import { connect, disconnect, useSolanaWallets } from "../lib/wallet";
import { Countdown } from "./Countdown";
import { isAddress, shortAddr } from "./format";
import { Method } from "./Method";
import { Results } from "./Results";

/** A public wallet used for the read-only example: a memecoin trader with 2026 losses. */
export const EXAMPLE_WALLET = "J5sjfjiCugFTDaZJK49vGXjpMFhrmTYhMm79Bzt7ebCn";

type View = { kind: "home" } | { kind: "scanning"; address: string } | { kind: "results"; scan: ScanResult } | { kind: "error"; address: string; message: string };

function routeFromHash(): { method: boolean; address: string | null } {
  const h = window.location.hash.replace(/^#\/?/, "");
  if (h === "method") return { method: true, address: null };
  const m = /^w\/([1-9A-HJ-NP-Za-km-z]{32,44})$/.exec(h);
  return { method: false, address: m ? m[1] : null };
}

export function App() {
  const wallets = useSolanaWallets();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [account, setAccount] = useState<WalletAccount | null>(null);
  const [view, setView] = useState<View>({ kind: "home" });
  const [method, setMethod] = useState(routeFromHash().method);
  const [progress, setProgress] = useState({ msg: "", done: 0, total: 1 });
  const [paste, setPaste] = useState("");
  const [connectErr, setConnectErr] = useState("");

  const scan = useCallback(async (address: string) => {
    setView({ kind: "scanning", address });
    setProgress({ msg: "Starting", done: 0, total: 1 });
    window.scrollTo({ top: 0 });
    try {
      const s = await scanWallet(address, (msg, done, total) => setProgress({ msg, done, total }));
      setView({ kind: "results", scan: s });
    } catch (e) {
      setView({ kind: "error", address, message: (e as Error).message });
    }
  }, []);

  useEffect(() => {
    const go = () => {
      const r = routeFromHash();
      setMethod(r.method);
      if (r.address) scan(r.address);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [scan]);

  const open = (address: string) => {
    const target = `#/w/${address}`;
    if (window.location.hash === target) scan(address);
    else window.location.hash = target;
  };

  async function doConnect(w: Wallet) {
    setConnectErr("");
    try {
      const a = await connect(w);
      if (!a) throw new Error("That wallet has no Solana account");
      setWallet(w);
      setAccount(a);
      open(a.address);
    } catch (e) {
      setConnectErr((e as Error).message);
    }
  }

  async function doDisconnect() {
    if (wallet) await disconnect(wallet).catch(() => {});
    setWallet(null);
    setAccount(null);
  }

  return (
    <>
      <div className="wrap">
        <header className="top">
          <a className="brand" href="#/" onClick={() => setView({ kind: "home" })}>
            <span className="dot" aria-hidden /> Last Call
          </a>
          <nav>
            <a className="btn ghost small" href="#/method">How it works</a>
            {account ? (
              <button className="btn small" onClick={doDisconnect} title="Disconnect">
                {shortAddr(account.address)} ✕
              </button>
            ) : null}
          </nav>
        </header>

        {method ? (
          <Method />
        ) : view.kind === "home" ? (
          <Home wallets={wallets} onConnect={doConnect} paste={paste} setPaste={setPaste} onOpen={open} connectErr={connectErr} />
        ) : view.kind === "scanning" ? (
          <section className="scan" aria-live="polite">
            <div className="kicker">Reading {shortAddr(view.address)}</div>
            <h2>Going through your year, swap by swap</h2>
            <div className="bar" role="progressbar" aria-valuenow={progress.done} aria-valuemax={progress.total}>
              <i style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }} />
            </div>
            <p className="fine">{progress.msg}</p>
            <p className="cg">Data by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a></p>
          </section>
        ) : view.kind === "error" ? (
          <section className="scan">
            <h2>That didn't work</h2>
            <p className="err">{view.message}</p>
            <button className="btn primary" onClick={() => scan(view.address)}>Try again</button>
          </section>
        ) : (
          <Results
            key={view.scan.wallet + view.scan.at}
            scan={view.scan}
            wallet={wallet && account?.address === view.scan.wallet ? wallet : null}
            account={account?.address === view.scan.wallet ? account : null}
            wallets={wallets}
            onConnect={doConnect}
            onRescan={() => scan(view.scan.wallet)}
          />
        )}

        <footer>
          <span>
            Estimates only, not tax advice. Check with a tax professional. Last Call never holds your funds and charges no fee.
          </span>
          <span className="cg">
            Data by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a> ·{" "}
            <a href="https://github.com/LeonardoRyuta/last-call" target="_blank" rel="noreferrer">Source</a>
          </span>
        </footer>
      </div>
    </>
  );
}

function Home(props: {
  wallets: readonly Wallet[];
  onConnect: (w: Wallet) => void;
  paste: string;
  setPaste: (s: string) => void;
  onOpen: (a: string) => void;
  connectErr: string;
}) {
  const { wallets, onConnect, paste, setPaste, onOpen, connectErr } = props;
  const valid = isAddress(paste);
  return (
    <>
      <section className="hero">
        <div>
          <div className="kicker">Closing time for 2026</div>
          <h1>
            Your losing coins can still <span className="neon">pay you back.</span>
          </h1>
          <p className="lede">
            Coins you sell for less than you paid lower your tax bill, but only if you sell them by 31 December. Last Call finds
            them in your Solana wallet, shows how much you could save, and sells them in one approval. Dead coins get cleared
            out and you get the SOL they were holding back.
          </p>
          <div className="cta">
            {wallets.length === 0 ? (
              <span className="fine">No Solana wallet found in this browser. Install Phantom, Solflare or Backpack, or look up any address below.</span>
            ) : (
              wallets.map((w) => (
                <button key={w.name} className="btn primary" onClick={() => onConnect(w)}>
                  <img src={w.icon} alt="" width={18} height={18} style={{ verticalAlign: -3, marginRight: 8, borderRadius: 4 }} />
                  Connect {w.name}
                </button>
              ))
            )}
            <button className="btn" onClick={() => onOpen(EXAMPLE_WALLET)}>See an example</button>
          </div>
          {connectErr ? <p className="err">{connectErr}</p> : null}
          <form
            className="or"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) onOpen(paste.trim());
            }}
          >
            <label className="sr" htmlFor="addr">Solana address</label>
            <input id="addr" placeholder="…or paste any Solana address to look it up" value={paste} onChange={(e) => setPaste(e.target.value)} spellCheck={false} />
            <button className="btn" disabled={!valid}>Look up</button>
          </form>
          <p className="fine">Looking up is read only. You only connect a wallet to sell.</p>
        </div>
        <Countdown />
      </section>
      <section className="steps3">
        <div>
          <b><i>01</i>Find the losers</b>
          <p>Every swap since January 2025 is matched buy to sale, wallet by wallet, the way the IRS now expects.</p>
        </div>
        <div>
          <b><i>02</i>See the saving</b>
          <p>Your gains so far this year, the losses you can still use, and what that means at your tax rate.</p>
        </div>
        <div>
          <b><i>03</i>Sell, clear out, keep the record</b>
          <p>One approval sells them through Jupiter, closes empty accounts for their rent, and gives you a Form 8949-ready file.</p>
        </div>
      </section>
    </>
  );
}
