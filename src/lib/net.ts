/** Browser side of the proxy: CoinGecko through /api/cg, Solana JSON-RPC through /api/rpc. */

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Run at most `n` promises at once. */
export function limiter(n: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  return async function run<T>(fn: () => Promise<T>): Promise<T> {
    if (active >= n) await new Promise<void>((r) => queue.push(r));
    active++;
    try {
      return await fn();
    } finally {
      active--;
      queue.shift()?.();
    }
  };
}

const cgLimit = limiter(4);

export async function cg<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const q = new URLSearchParams({ path, ...params });
  return cgLimit(async () => {
    for (let attempt = 0; ; attempt++) {
      const r = await fetch(`/api/cg?${q}`);
      if (r.ok) return (await r.json()) as T;
      if ((r.status === 429 || r.status >= 500) && attempt < 3) {
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      throw new HttpError(r.status, `CoinGecko ${r.status}: ${(await r.text()).slice(0, 200)}`);
    }
  });
}

let rpcId = 0;
export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch("/api/rpc", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
    });
    if ((r.status === 429 || r.status >= 500) && attempt < 3) {
      await sleep(800 * 2 ** attempt);
      continue;
    }
    const body = (await r.json()) as { result?: T; error?: { message: string; code: number; data?: unknown } };
    if (body.error) throw Object.assign(new Error(`RPC ${method}: ${body.error.message}`), { data: body.error.data });
    if (!r.ok) throw new HttpError(r.status, `RPC ${method} ${r.status}`);
    return body.result as T;
  }
}

/** Jupiter is called straight from the browser: CORS is open and its keyless limit is per visitor. */
const JUP = "https://api.jup.ag/swap/v2";
let lastJup = 0;
export async function jup<T>(path: string, init?: RequestInit): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    // Keyless tier: 0.5 requests a second.
    const wait = lastJup + 2100 - Date.now();
    if (wait > 0) await sleep(wait);
    lastJup = Date.now();
    const r = await fetch(JUP + path, init);
    if (r.status === 429 && attempt < 4) {
      await sleep(2500 * (attempt + 1));
      continue;
    }
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new HttpError(r.status, `Jupiter ${r.status}: ${JSON.stringify(body).slice(0, 200)}`);
    return body as T;
  }
}
