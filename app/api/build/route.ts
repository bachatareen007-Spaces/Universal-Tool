export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { buildProject, streamJob } from "@/lib/server/pipeline";
import type { Project } from "@/lib/types";

export async function POST(req: Request) {
  const { project, fetchVisuals = true, voiceover = true } = (await req.json()) as { project: Project; fetchVisuals?: boolean; voiceover?: boolean };
  return streamJob((emit) => buildProject(project, { fetchVisuals, voiceover }, emit));
}
