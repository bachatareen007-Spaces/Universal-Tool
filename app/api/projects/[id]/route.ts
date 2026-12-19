export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import fs from "node:fs";
import { loadProject, saveProject } from "@/lib/server/projects";
import { projectDir } from "@/lib/server/paths";
import type { Project } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    return Response.json({ project: loadProject(id) });
  } catch {
    return Response.json({ error: "Project not found" }, { status: 404 });
  }
}

export async function PUT(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const { project } = (await req.json()) as { project: Project };
  return Response.json({ project: saveProject({ ...project, id }) });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (id === "demo") return Response.json({ error: "The demo project can't be deleted" }, { status: 400 });
  fs.rmSync(projectDir(id), { recursive: true, force: true });
  return Response.json({ ok: true });
}
