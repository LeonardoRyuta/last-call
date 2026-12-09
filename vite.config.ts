import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { handleCg, handleRpc, type ProxyEnv } from "./api/_proxy.js";

/** Serves api/cg and api/rpc from the dev server, so `pnpm dev` runs the whole app with one command. */
function apiDev(env: ProxyEnv): Plugin {
  const routes: Record<string, (r: Request, e: ProxyEnv) => Promise<Response>> = { "/api/cg": handleCg, "/api/rpc": handleRpc };
  return {
    name: "last-call-api",
    configureServer(server) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        const handler = routes[url.pathname];
        if (!handler) return next();
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const request = new Request(url, {
          method: req.method,
          headers: { "content-type": String(req.headers["content-type"] ?? "") },
          body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
        });
        try {
          const out = await handler(request, env);
          res.statusCode = out.status;
          out.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await out.arrayBuffer()));
        } catch (e) {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: String(e) }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react(), apiDev({ COINGECKO_API_KEY: env.COINGECKO_API_KEY, SOLANA_RPC_URL: env.SOLANA_RPC_URL })],
    test: { include: process.env.LIVE ? ["scripts/**/*.live.test.ts"] : ["src/**/*.test.ts", "api/**/*.test.ts"] },
  };
});
