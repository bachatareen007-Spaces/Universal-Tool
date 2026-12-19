export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { writeExportFiles } from "@/lib/server/exportFiles";
import { getKey } from "@/lib/server/env";
import { ROOT, ensureDir, outputDir, safeId } from "@/lib/server/paths";
import { saveProject } from "@/lib/server/projects";
import { buildYouTubePack } from "@/lib/youtube-pack";
import type { Project } from "@/lib/types";

const running = new Map<string, number>();

export async function POST(req: Request) {
  const { project, quality = "final" } = (await req.json()) as { project: Project; quality?: "final" | "draft" };
  const id = safeId(project.id);
  if (running.has(id)) return Response.json({ error: "A render is already running for this project" }, { status: 409 });
  const saved = saveProject({ ...project, youtube: project.youtube || buildYouTubePack(project) });
  const { dir } = writeExportFiles(saved);
  const propsFile = path.join(dir, "render-props.json");
  fs.writeFileSync(propsFile, JSON.stringify({ project: saved, mapboxToken: getKey("MAPBOX_ACCESS_TOKEN") || "" }));
  const statusFile = path.join(dir, "render-status.json");
  fs.writeFileSync(statusFile, JSON.stringify({ state: "starting", progress: 0, quality, message: "Starting renderer" }));
  const child = spawn(process.execPath, [path.join(ROOT, "scripts", "render.mjs"), "--props", propsFile, "--status", statusFile, "--out", dir, "--quality", quality], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
    env: process.env,
  });
  running.set(id, child.pid || 1);
  const log = fs.createWriteStream(path.join(dir, "render.log"));
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  child.on("exit", (code) => {
    running.delete(id);
    if (code !== 0) {
      try {
        const st = JSON.parse(fs.readFileSync(statusFile, "utf8"));
        if (st.state !== "error") fs.writeFileSync(statusFile, JSON.stringify({ ...st, state: "error", message: `Renderer exited with code ${code}. See output/${id}/render.log` }));
      } catch {}
    }
  });
  return Response.json({ ok: true, outputDir: dir });
}

export async function GET(req: Request) {
  const id = safeId(new URL(req.url).searchParams.get("id") || "");
  const dir = ensureDir(outputDir(id));
  try {
    const st = JSON.parse(fs.readFileSync(path.join(dir, "render-status.json"), "utf8"));
    return Response.json({ ...st, running: running.has(id), outputDir: dir });
  } catch {
    return Response.json({ state: "idle", progress: 0, running: false, outputDir: dir });
  }
}
