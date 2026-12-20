import path from "node:path";
import fs from "node:fs";

export const ROOT = path.join(/*turbopackIgnore: true*/ process.cwd());
export const EPISODES_DIR = path.join(ROOT, "episodes");
export const OUTPUT_DIR = path.join(ROOT, "output");
export const PUBLIC_DIR = path.join(ROOT, "public");
export const ENV_FILE = path.join(ROOT, ".env.local");

export function safeId(id: string): string {
  const clean = String(id || "").replace(/[^a-zA-Z0-9_-]/g, "");
  if (!clean) throw new Error("Invalid project id");
  return clean;
}

export function projectDir(id: string): string {
  return path.join(EPISODES_DIR, safeId(id));
}

export function outputDir(id: string): string {
  return path.join(OUTPUT_DIR, safeId(id));
}

export function ensureDir(dir: string): string {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** URL served by /api/files for a file inside episodes/. */
export function fileUrl(absPath: string): string {
  const rel = path.relative(EPISODES_DIR, absPath).split(path.sep).join("/");
  return `/api/files/${rel}`;
}

/** Resolve a /api/files/... URL (or a public path like /music/x.wav) to a file on disk. */
export function urlToPath(url: string): string | null {
  if (url.startsWith("/api/files/")) {
    const rel = decodeURIComponent(url.slice("/api/files/".length));
    const p = path.resolve(EPISODES_DIR, rel);
    return p.startsWith(EPISODES_DIR) ? p : null;
  }
  if (url.startsWith("/")) {
    const p = path.resolve(PUBLIC_DIR, "." + decodeURIComponent(url));
    return p.startsWith(PUBLIC_DIR) ? p : null;
  }
  return null;
}
