import {
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  createNoopSigner,
  createTransactionMessage,
  getBase64Decoder,
  getBase64Encoder,
  getTransactionEncoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Blockhash,
  type Instruction,
} from "@solana/kit";
import { getSetComputeUnitLimitInstruction, getSetComputeUnitPriceInstruction } from "@solana-program/compute-budget";
import { getAddMemoInstruction } from "@solana-program/memo";
import { getBurnCheckedInstruction, getCloseAccountInstruction } from "@solana-program/token";
import type { TokenAccount } from "../core/analyze";
import { TOKEN_2022_PROGRAM, USDC_MINT } from "../core/constants";
import { jup, rpc } from "./net";

/**
 * Every transaction Last Call builds itself contains only these programs: Compute Budget, SPL Token
 * (classic or 2022: BurnChecked and CloseAccount, rent always paid to the user's own wallet) and
 * Memo. No SetAuthority, no Assign, no transfers. txs.test.ts checks this.
 */
export const ALLOWED_PROGRAMS = new Set([
  "ComputeBudget111111111111111111111111111111",
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  TOKEN_2022_PROGRAM,
  "Memo4c2pN8afCj432Lb7RMVKi9PbQnnW7ewFFaV3oAH",
]);

/** Burn+close pairs per transaction: 11 fit in 1,232 bytes; 8 leaves room for Token-2022 and a memo. */
export const PAIRS_PER_TX = 8;
const PRIORITY_MICROLAMPORTS = 20_000n;

export interface Cleanup {
  account: TokenAccount;
  /** Burn the remaining balance first (dead or spam token). */
  burn: boolean;
}

export interface Blockhash_ {
  blockhash: string;
  lastValidBlockHeight: bigint;
}

export function cleanupInstructions(owner: string, items: Cleanup[]): Instruction[] {
  const signer = createNoopSigner(address(owner));
  const ixs: Instruction[] = [];
  for (const { account: a, burn } of items) {
    const programAddress = address(a.program);
    if (burn && BigInt(a.amountRaw) > 0n) {
      ixs.push(
        getBurnCheckedInstruction(
          { account: address(a.address), mint: address(a.mint), authority: signer, amount: BigInt(a.amountRaw), decimals: a.decimals },
          { programAddress },
        ),
      );
    }
    ixs.push(getCloseAccountInstruction({ account: address(a.address), destination: address(owner), owner: signer }, { programAddress }));
  }
  return ixs;
}

/** Group cleanups into transactions; the memo, if any, rides in the last one. */
export function buildCleanupTxs(owner: string, items: Cleanup[], bh: Blockhash_, memo?: string): Uint8Array[] {
  const groups: Cleanup[][] = [];
  for (let i = 0; i < items.length; i += PAIRS_PER_TX) groups.push(items.slice(i, i + PAIRS_PER_TX));
  if (groups.length === 0 && memo) groups.push([]);
  return groups.map((g, i) => {
    const ixs = cleanupInstructions(owner, g);
    const t22 = g.filter((c) => c.account.program === TOKEN_2022_PROGRAM).length;
    const last = i === groups.length - 1;
    if (last && memo) ixs.push(getAddMemoInstruction({ memo, signers: [createNoopSigner(address(owner))] }));
    const units = 5_000 + 4_000 * (g.length - t22) + 16_000 * t22 + (last && memo ? 30_000 : 0);
    return encodeTx(owner, [getSetComputeUnitLimitInstruction({ units }), getSetComputeUnitPriceInstruction({ microLamports: PRIORITY_MICROLAMPORTS }), ...ixs], bh);
  });
}

export function encodeTx(owner: string, ixs: Instruction[], bh: Blockhash_): Uint8Array {
  const msg = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(address(owner), m),
    (m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: bh.blockhash as Blockhash, lastValidBlockHeight: bh.lastValidBlockHeight }, m),
    (m) => appendTransactionMessageInstructions(ixs, m),
  );
  return new Uint8Array(getTransactionEncoder().encode(compileTransaction(msg)));
}

export const toB64 = (b: Uint8Array) => getBase64Decoder().decode(b);
export const fromB64 = (s: string) => new Uint8Array(getBase64Encoder().encode(s));

export async function latestBlockhash(): Promise<Blockhash_> {
  const r = await rpc<{ value: { blockhash: string; lastValidBlockHeight: number } }>("getLatestBlockhash", [{ commitment: "confirmed" }]);
  return { blockhash: r.value.blockhash, lastValidBlockHeight: BigInt(r.value.lastValidBlockHeight) };
}

export interface SimResult {
  ok: boolean;
  err: unknown;
  units: number | null;
  logs: string[];
}

/** Dry run: the node executes the transaction against current state without a signature. */
export async function simulate(tx: Uint8Array): Promise<SimResult> {
  const r = await rpc<{ value: { err: unknown; unitsConsumed?: number; logs?: string[] } }>("simulateTransaction", [
    toB64(tx),
    { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" },
  ]);
  return { ok: r.value.err === null, err: r.value.err, units: r.value.unitsConsumed ?? null, logs: r.value.logs ?? [] };
}

/** Send signed bytes, rebroadcast every 2 s, and poll until confirmed or the blockhash expires. */
export async function sendAndConfirm(signed: Uint8Array, lastValidBlockHeight: bigint): Promise<string> {
  const b64 = toB64(signed);
  const sig: string = await rpc("sendTransaction", [b64, { encoding: "base64", preflightCommitment: "confirmed", maxRetries: 0 }]);
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const st = await rpc<{ value: ({ err: unknown; confirmationStatus?: string } | null)[] }>("getSignatureStatuses", [[sig]]);
    const s = st.value[0];
    if (s?.err) throw Object.assign(new Error(`Transaction failed: ${JSON.stringify(s.err)}`), { signature: sig });
    if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) return sig;
    if (i % 2 === 1) {
      const h = await rpc<number>("getBlockHeight", [{ commitment: "confirmed" }]);
      if (BigInt(h) > lastValidBlockHeight) throw Object.assign(new Error("Transaction expired before it landed. Nothing was spent; try again."), { signature: sig });
      await rpc("sendTransaction", [b64, { encoding: "base64", skipPreflight: true, maxRetries: 0 }]).catch(() => {});
    }
  }
  throw Object.assign(new Error("Timed out waiting for confirmation"), { signature: sig });
}

export interface JupOrder {
  inAmount: string;
  outAmount: string;
  feeBps: number;
  priceImpactPct?: string;
  transaction: string | null;
  requestId: string;
  lastValidBlockHeight?: string;
  errorCode?: number;
  errorMessage?: string;
  router?: string;
}

/** Ask Jupiter for an order selling the whole balance into USDC. With a taker it includes the unsigned tx. */
export async function sellOrder(mint: string, amountRaw: string, taker?: string): Promise<JupOrder> {
  const q = new URLSearchParams({ inputMint: mint, outputMint: USDC_MINT, amount: amountRaw });
  if (taker) q.set("taker", taker);
  return jup<JupOrder>(`/order?${q}`);
}

export interface JupExecute {
  status: "Success" | "Failed";
  signature?: string;
  code?: number;
  error?: string;
  totalInputAmount?: string;
  totalOutputAmount?: string;
}

export async function executeOrder(signed: Uint8Array, requestId: string): Promise<JupExecute> {
  return jup<JupExecute>("/execute", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ signedTransaction: toB64(signed), requestId }),
  });
}
