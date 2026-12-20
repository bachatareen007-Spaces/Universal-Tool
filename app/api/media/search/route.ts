export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { searchMedia, type MediaSource } from "@/lib/server/media";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const q = u.searchParams.get("q") || "";
  if (!q.trim()) return Response.json({ results: [], errors: ["Type something to search"] });
  const out = await searchMedia(q, {
    source: (u.searchParams.get("source") as MediaSource | "all") || "all",
    kind: (u.searchParams.get("kind") as "image" | "video") || "image",
    aspect: (u.searchParams.get("aspect") as "16:9" | "9:16") || "16:9",
  });
  return Response.json(out);
}
