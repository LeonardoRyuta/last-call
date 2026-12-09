import type { Wallet } from "@wallet-standard/base";
import { useState } from "react";

/** One button; a short menu when the browser has more than one Solana wallet. */
export function WalletPicker(props: { wallets: readonly Wallet[]; onConnect: (w: Wallet) => void; label?: string; primary?: boolean; small?: boolean }) {
  const { wallets, onConnect, label = "Connect wallet", primary = true, small = false } = props;
  const [open, setOpen] = useState(false);
  const cls = `btn ${primary ? "primary" : ""} ${small ? "small" : ""}`;
  if (wallets.length === 0) return null;
  if (wallets.length === 1)
    return (
      <button className={cls} onClick={() => onConnect(wallets[0])}>
        <img src={wallets[0].icon} alt="" width={18} height={18} style={{ verticalAlign: -3, marginRight: 8, borderRadius: 4 }} />
        {label}
      </button>
    );
  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      <button className={cls} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {label} ▾
      </button>
      {open ? (
        <span role="menu" className="menu">
          {wallets.map((w) => (
            <button key={w.name} role="menuitem" onClick={() => (setOpen(false), onConnect(w))}>
              <img src={w.icon} alt="" width={20} height={20} /> {w.name}
            </button>
          ))}
        </span>
      ) : null}
    </span>
  );
}
