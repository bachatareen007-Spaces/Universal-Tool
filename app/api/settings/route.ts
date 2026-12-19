export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { KNOWN_KEYS, getKey, writeKeys } from "@/lib/server/env";

export async function GET() {
  return Response.json({
    keys: KNOWN_KEYS.map((k) => {
      const v = getKey(k.key);
      return { ...k, set: !!v, preview: v ? `${v.slice(0, 4)}…${v.slice(-3)}` : "" };
    }),
    mapboxToken: getKey("MAPBOX_ACCESS_TOKEN") || "",
  });
}

export async function POST(req: Request) {
  const { updates } = (await req.json()) as { updates: Record<string, string> };
  const allowed = new Set<string>(KNOWN_KEYS.map((k) => k.key));
  writeKeys(Object.fromEntries(Object.entries(updates || {}).filter(([k]) => allowed.has(k))));
  return Response.json({ ok: true });
}
