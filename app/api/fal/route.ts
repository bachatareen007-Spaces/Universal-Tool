export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { falRun } from "@/lib/server/fal";
import { downloadToProject } from "@/lib/server/media";
import type { SceneMedia } from "@/lib/types";

/** Generates an AI clip for ONE scene. Only ever called when the user clicks "Generate with fal.ai". */
export async function POST(req: Request) {
  const { projectId, sceneId, model, prompt, aspect } = (await req.json()) as { projectId: string; sceneId: string; model: string; prompt: string; aspect: "16:9" | "9:16" };
  try {
    const out = await falRun<{ video?: { url: string } }>(model, { prompt, aspect_ratio: aspect, duration: "5" });
    if (!out.video?.url) throw new Error("fal.ai returned no video");
    const src = await downloadToProject(projectId, out.video.url, "media", `${sceneId}-fal-${Date.now().toString(36)}`);
    const media: SceneMedia = { type: "video", src, credit: "AI generated", source: `fal.ai ${model}` };
    return Response.json({ media });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
