import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { SolanaSignTransaction, type SolanaSignTransactionFeature } from "@solana/wallet-standard-features";
import { useEffect, useState } from "react";

export const CHAIN = "solana:mainnet" as const;

/** Wallets that can connect and sign Solana transactions (Phantom, Solflare, Backpack…). */
export function useSolanaWallets(): readonly Wallet[] {
  const [list, setList] = useState<readonly Wallet[]>([]);
  useEffect(() => {
    const ws = getWallets();
    const pick = () => setList(ws.get().filter(usable));
    pick();
    const offs = [ws.on("register", pick), ws.on("unregister", pick)];
    return () => offs.forEach((off) => off());
  }, []);
  return list;
}

function usable(w: Wallet): boolean {
  return "standard:connect" in w.features && SolanaSignTransaction in w.features && w.chains.some((c) => c.startsWith("solana:"));
}

export async function connect(w: Wallet): Promise<WalletAccount | null> {
  const f = w.features["standard:connect"] as { connect: (i?: { silent?: boolean }) => Promise<{ accounts: readonly WalletAccount[] }> };
  const { accounts } = await f.connect();
  return accounts.find((a) => a.chains.some((c) => c.startsWith("solana:"))) ?? null;
}

export async function disconnect(w: Wallet): Promise<void> {
  const f = w.features["standard:disconnect"] as { disconnect?: () => Promise<void> } | undefined;
  await f?.disconnect?.();
}

/**
 * Sign several transactions in one wallet prompt. Wallet Standard has no signAll feature;
 * `solana:signTransaction` is variadic and wallets show one approval for the whole set.
 */
export async function signAll(w: Wallet, account: WalletAccount, txs: Uint8Array[]): Promise<Uint8Array[]> {
  const f = (w.features as unknown as SolanaSignTransactionFeature)[SolanaSignTransaction];
  const inputs = txs.map((transaction) => ({ account, chain: CHAIN, transaction }));
  try {
    const outs = await f.signTransaction(...inputs);
    if (outs.length === txs.length) return outs.map((o) => o.signedTransaction);
  } catch (e) {
    if (isRejection(e) || txs.length === 1) throw e;
  }
  // Some wallets only sign one transaction per call: fall back to one prompt each.
  const signed: Uint8Array[] = [];
  for (const input of inputs) signed.push((await f.signTransaction(input))[0].signedTransaction);
  return signed;
}

export function isRejection(e: unknown): boolean {
  const m = String((e as { message?: string })?.message ?? e);
  return /reject|denied|declin|cancel/i.test(m) || (e as { code?: number })?.code === 4001;
}
