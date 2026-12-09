import { handleCg } from "./_proxy.js";

export function GET(request: Request): Promise<Response> {
  return handleCg(request, process.env);
}
