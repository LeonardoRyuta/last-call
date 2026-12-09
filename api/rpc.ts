import { handleRpc } from "./_proxy.js";

export function POST(request: Request): Promise<Response> {
  return handleRpc(request, process.env);
}
