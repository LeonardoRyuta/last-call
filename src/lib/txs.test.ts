import { getCompiledTransactionMessageDecoder, getTransactionDecoder } from "@solana/kit";
import { describe, expect, it } from "vitest";
import type { TokenAccount } from "../core/analyze";
import { TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from "../core/constants";
import { ALLOWED_PROGRAMS, buildCleanupTxs, PAIRS_PER_TX, type Cleanup } from "./txs";

// Real-format addresses (base58, 32 bytes) that need not exist.
const OWNER = "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51";
const KEYS = [
  "GEsrnsDas2B9u1s3CyoHq1i5uLkyRNSKujwYCgkfpump",
  "5yC9BM8KUsJTPbWPLfA2N8qH1s9V8DQ3Vcw1G6Jdpump",
  "BUMh6YebpBvAh4by4oTGJUvzQ9CvH6dqPgrZvXFDMwC1",
  "2PraS1oYLZX24eT96wbCEosd7GHULPAiMoF7sj1HDjkF",
  "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
  "HcRLc9VDgjLeK154xDawfb1dmVJ98DoSqcwTHGqiDeJR",
  "47Gi4Kt7tGzPSA6B1fWuGpvccVhdha3kua638MzoDRT2",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
  "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA",
  "So11111111111111111111111111111111111111112",
];
const BH = { blockhash: "EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N", lastValidBlockHeight: 100n };

function items(n: number, t22 = 0): Cleanup[] {
  return Array.from({ length: n }, (_, i) => ({
    burn: i % 2 === 0,
    account: {
      wallet: OWNER,
      address: KEYS[i % KEYS.length],
      mint: KEYS[(i + 5) % KEYS.length],
      program: i < t22 ? TOKEN_2022_PROGRAM : TOKEN_PROGRAM,
      amountRaw: i % 2 === 0 ? "123456789" : "0",
      decimals: 6,
      amount: 123.456789,
      lamports: 2_039_280,
      frozen: false,
    } satisfies TokenAccount,
  }));
}

function decode(tx: Uint8Array) {
  const t = getTransactionDecoder().decode(tx);
  const m = getCompiledTransactionMessageDecoder().decode(t.messageBytes) as unknown as {
    staticAccounts: string[];
    instructions: { programAddressIndex: number; accountIndices?: number[]; data?: Uint8Array }[];
    header: { numSignerAccounts: number };
  };
  return { size: tx.length, keys: m.staticAccounts.map(String), ixs: m.instructions, header: m.header };
}

describe("cleanup transactions", () => {
  const memo = "lastcall:v1|year=2026|sold=3|buried=5|closed=8|loss=-1234.56|csv=0123456789abcdef";
  const txs = buildCleanupTxs(OWNER, items(PAIRS_PER_TX * 2 + 3, 4), BH, memo);

  it("batches pairs and stays under the 1,232-byte limit", () => {
    expect(txs).toHaveLength(3);
    for (const tx of txs) expect(tx.length).toBeLessThanOrEqual(1232);
  });

  it("uses only allow-listed programs", () => {
    for (const tx of txs) {
      const d = decode(tx);
      for (const ix of d.ixs) expect(ALLOWED_PROGRAMS.has(d.keys[ix.programAddressIndex])).toBe(true);
    }
  });

  it("only ever burns or closes (SPL discriminators 15 and 9), and rent goes to the owner", () => {
    for (const tx of txs) {
      const d = decode(tx);
      expect(d.keys[0]).toBe(OWNER); // fee payer and only signer
      expect(d.header.numSignerAccounts).toBe(1);
      for (const ix of d.ixs) {
        const prog = d.keys[ix.programAddressIndex];
        if (prog !== TOKEN_PROGRAM && prog !== TOKEN_2022_PROGRAM) continue;
        const data = ix.data!;
        expect([15, 9]).toContain(data[0]);
        if (data[0] === 9) expect(d.keys[ix.accountIndices![1]]).toBe(OWNER);
      }
    }
  });

  it("puts the memo in the last transaction only", () => {
    const memoIn = txs.map((tx) => {
      const d = decode(tx);
      return d.ixs.some((ix) => d.keys[ix.programAddressIndex].startsWith("Memo"));
    });
    expect(memoIn).toEqual([false, false, true]);
  });

  it("a memo alone still makes one transaction", () => {
    expect(buildCleanupTxs(OWNER, [], BH, memo)).toHaveLength(1);
    expect(buildCleanupTxs(OWNER, [], BH)).toHaveLength(0);
  });
});
