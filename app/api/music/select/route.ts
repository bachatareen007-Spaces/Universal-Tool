export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { downloadToProject } from "@/lib/server/media";
import type { MusicResult } from "@/lib/server/jamendo";
import type { MusicSettings } from "@/lib/types";

export async function POST(req: Request) {
  const { projectId, track } = (await req.json()) as { projectId: string; track: MusicResult };
  try {
    const src = await downloadToProject(projectId, track.url, "music", track.id);
    const music: MusicSettings = { id: track.id, title: track.title, src, credit: `${track.artist} (Jamendo) ${track.pageUrl}`, license: track.license };
    return Response.json({ music });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
