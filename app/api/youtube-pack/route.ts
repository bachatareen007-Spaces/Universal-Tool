export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { writeExportFiles } from "@/lib/server/exportFiles";
import { polishYouTubePack } from "@/lib/server/llm";
import { saveProject } from "@/lib/server/projects";
import { buildYouTubePack } from "@/lib/youtube-pack";
import type { Project } from "@/lib/types";

export async function POST(req: Request) {
  const { project, polish } = (await req.json()) as { project: Project; polish?: boolean };
  let pack = buildYouTubePack(project);
  if (polish) pack = await polishYouTubePack(pack, project.scenes.map((s) => s.text).join(" "), project.style.name);
  const saved = saveProject({ ...project, youtube: pack });
  writeExportFiles(saved);
  return Response.json({ youtube: pack, project: saved });
}
