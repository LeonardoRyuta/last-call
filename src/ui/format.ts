export const usd = (n: number, digits = 0) =>
  (n < 0 ? "−" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Small values keep cents so a $0.27 bag doesn't read as $0. */
export const usdSmart = (n: number) => usd(n, Math.abs(n) < 100 ? 2 : 0);

export const sol = (lamports: number) => (lamports / 1e9).toLocaleString("en-US", { maximumFractionDigits: 4 }) + " SOL";

export const shortAddr = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;

export const qty = (n: number) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : n >= 1 ? n.toFixed(2) : n.toPrecision(3);

export const explorerTx = (sig: string) => `https://solscan.io/tx/${sig}`;
export const explorerToken = (mint: string) => `https://www.geckoterminal.com/solana/tokens/${mint}`;

export function isAddress(s: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim());
}

