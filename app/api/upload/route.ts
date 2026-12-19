export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import fs from "node:fs";
import path from "node:path";
import { ensureDir, fileUrl, projectDir } from "@/lib/server/paths";

const ALLOWED = /\.(mp4|webm|mov|jpg|jpeg|png|webp|gif|mp3|wav|m4a|ogg)$/i;

export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  const projectId = String(form.get("projectId") || "");
  const kind = String(form.get("kind") || "media") === "music" ? "music" : "media";
  if (!(file instanceof File)) return Response.json({ error: "No file" }, { status: 400 });
  if (!ALLOWED.test(file.name)) return Response.json({ error: "Unsupported file type" }, { status: 400 });
  const dir = ensureDir(path.join(projectDir(projectId), kind));
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  const target = path.join(dir, `${Date.now().toString(36)}-${safe}`);
  fs.writeFileSync(target, Buffer.from(await file.arrayBuffer()));
  const type = /\.(mp4|webm|mov)$/i.test(safe) ? "video" : /\.(mp3|wav|m4a|ogg)$/i.test(safe) ? "audio" : "image";
  return Response.json({ url: fileUrl(target), type, name: file.name });
}
