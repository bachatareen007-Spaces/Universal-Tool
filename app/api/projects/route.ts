export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { createProject, listProjects } from "@/lib/server/projects";

export async function GET() {
  return Response.json({ projects: listProjects() });
}

export async function POST(req: Request) {
  const { title } = (await req.json().catch(() => ({}))) as { title?: string };
  return Response.json({ project: createProject(title || "Untitled Episode") });
}
