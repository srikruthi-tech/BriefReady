// POST /api/audit  { text: string, maskPII?: boolean }  ->  AuditApiResponse
// Runs on the server only, so the API key in .env.local never reaches the browser.
import { createClientFromEnv } from "../../../providers";
import { handleAudit } from "./handler";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Send the message as JSON: { text }.", status: 400 }, { status: 400 });
  }
  const result = await handleAudit(body, () => createClientFromEnv());
  return Response.json(result, { status: result.ok ? 200 : result.status });
}
