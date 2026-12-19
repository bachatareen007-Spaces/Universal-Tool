export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { searchJamendo } from "@/lib/server/jamendo";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") || "cinematic";
  try {
    return Response.json({ results: await searchJamendo(q) });
  } catch (e) {
    return Response.json({ results: [], error: (e as Error).message });
  }
}
