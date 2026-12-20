export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { fetchVisuals, generateVoiceovers, streamJob } from "@/lib/server/pipeline";
import { saveProject } from "@/lib/server/projects";
import { buildYouTubePack } from "@/lib/youtube-pack";
import type { Project } from "@/lib/types";

/** Generate voiceovers (all scenes or a subset), or re-fetch missing visuals with { visuals: true }. */
export async function POST(req: Request) {
  const { project, sceneIds, visuals } = (await req.json()) as { project: Project; sceneIds?: string[]; visuals?: boolean };
  return streamJob(async (emit) => {
    let p = saveProject(project);
    if (visuals) p = await fetchVisuals(p, emit);
    else p = await generateVoiceovers(p, emit, sceneIds);
    p.youtube = buildYouTubePack(p);
    return saveProject(p);
  });
}
