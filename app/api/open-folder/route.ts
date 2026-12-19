export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { spawn } from "node:child_process";
import { ensureDir, outputDir } from "@/lib/server/paths";

export async function POST(req: Request) {
  const { id } = (await req.json()) as { id: string };
  const dir = ensureDir(outputDir(id));
  const cmd = process.platform === "win32" ? "explorer" : process.platform === "darwin" ? "open" : "xdg-open";
  try {
    spawn(cmd, [dir], { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
  } catch {}
  return Response.json({ dir });
}
