export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { downloadToProject, type MediaResult } from "@/lib/server/media";
import type { SceneMedia } from "@/lib/types";

export async function POST(req: Request) {
  const { projectId, sceneId, result } = (await req.json()) as { projectId: string; sceneId: string; result: MediaResult };
  try {
    const src = await downloadToProject(projectId, result.url, "media", `${sceneId}-${result.id}`);
    const media: SceneMedia = { type: result.type, src, thumb: result.type === "image" ? src : result.thumb, credit: result.credit, source: result.source, pageUrl: result.pageUrl, license: result.license };
    return Response.json({ media });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
