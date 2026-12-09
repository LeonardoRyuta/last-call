/**
 * The only server code in Last Call: two allow-listed forwarders that keep the CoinGecko key and
 * the RPC endpoint out of the browser. Nothing is stored or logged; the wallet's history is
 * computed in the visitor's browser.
 *
 * Written against the Web Fetch API (Request -> Response) so the same functions run as Vercel
 * functions (api/cg.ts, api/rpc.ts) and inside the Vite dev server (vite.config.ts).
 */

const CG_BASE = "https://pro-api.coingecko.com/api/v3";

const ADDR = "[1-9A-HJ-NP-Za-km-z]{32,44}";
/** Every CoinGecko path the app uses. Anything else is refused. */
const CG_PATHS: RegExp[] = [
  new RegExp(`^/onchain/networks/solana/wallets/${ADDR}/trades$`),
  new RegExp(`^/onchain/networks/solana/wallets/${ADDR}/transfers$`),
  new RegExp(`^/onchain/wallets/${ADDR}/balances$`),
  new RegExp(`^/onchain/wallets/${ADDR}/pnl$`),
  new RegExp(`^/onchain/networks/solana/tokens/multi/${ADDR}(,${ADDR}){0,29}$`),
  new RegExp(`^/onchain/networks/solana/tokens/${ADDR}/info$`),
  /^\/simple\/price$/,
];
const CG_PARAMS = new Set(["from", "to", "cursor", "per_page", "networks", "page", "include", "ids", "vs_currencies", "token", "include_anomalous", "sort", "include_inactive_source"]);

/** JSON-RPC methods the app needs: read token accounts, build, simulate, send and confirm. */
const RPC_METHODS = new Set([
  "getTokenAccountsByOwner",
  "getLatestBlockhash",
  "getBlockHeight",
  "getBalance",
  "getMultipleAccounts",
  "getAccountInfo",
  "simulateTransaction",
  "sendTransaction",
  "getSignatureStatuses",
  "getMinimumBalanceForRentExemption",
]);

export interface ProxyEnv {
  COINGECKO_API_KEY?: string;
  SOLANA_RPC_URL?: string;
}

const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...extra } });

export function cgUrl(raw: URL): URL | null {
  const path = raw.searchParams.get("path") ?? "";
  if (!CG_PATHS.some((re) => re.test(path))) return null;
  const out = new URL(CG_BASE + path);
  for (const [k, v] of raw.searchParams) {
    if (k === "path") continue;
    if (!CG_PARAMS.has(k) || v.length > (k === "cursor" ? 2000 : 200)) return null;
    out.searchParams.set(k, v);
  }
  return out;
}

// A small per-instance cache: the same wallet is usually scanned a few times in a row.
const cache = new Map<string, { at: number; status: number; body: string }>();
const TTL_MS = 60_000;

export async function handleCg(req: Request, env: ProxyEnv): Promise<Response> {
  if (req.method !== "GET") return json(405, { error: "GET only" });
  if (!env.COINGECKO_API_KEY) return json(500, { error: "COINGECKO_API_KEY is not set on the server" });
  const target = cgUrl(new URL(req.url));
  if (!target) return json(400, { error: "path or parameter not allowed" });
  const k = target.toString();
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < TTL_MS) return new Response(hit.body, { status: hit.status, headers: { "content-type": "application/json", "x-cache": "hit" } });
  const r = await fetch(target, { headers: { "x-cg-pro-api-key": env.COINGECKO_API_KEY, accept: "application/json" } });
  const body = await r.text();
  if (r.ok) {
    if (cache.size > 500) cache.clear();
    cache.set(k, { at: Date.now(), status: r.status, body });
  }
  return new Response(body, { status: r.status, headers: { "content-type": "application/json" } });
}

export function rpcAllowed(body: unknown): boolean {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const m = (body as { method?: unknown }).method;
  return typeof m === "string" && RPC_METHODS.has(m);
}

export async function handleRpc(req: Request, env: ProxyEnv): Promise<Response> {
  if (req.method !== "POST") return json(405, { error: "POST only" });
  const text = await req.text();
  if (text.length > 64_000) return json(413, { error: "request too large" });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json(400, { error: "invalid JSON" });
  }
  if (!rpcAllowed(body)) return json(400, { error: "method not allowed" });
  const r = await fetch(env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: text,
  });
  return new Response(await r.text(), { status: r.status, headers: { "content-type": "application/json" } });
}
