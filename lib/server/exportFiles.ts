import fs from "node:fs";
import path from "node:path";
import { buildChapters, buildSrt } from "../script";
import type { Project } from "../types";
import { buildYouTubePack } from "../youtube-pack";
import { ensureDir, outputDir } from "./paths";

export function writeExportFiles(project: Project): { dir: string; files: string[] } {
  const dir = ensureDir(outputDir(project.id));
  const pack = project.youtube || buildYouTubePack(project);
  const files: [string, string][] = [
    ["subtitles.srt", buildSrt(project)],
    ["chapters.txt", buildChapters(project) || "(no chapters: add '# Chapter' headers to your script)"],
    ["youtube-title.txt", pack.title],
    ["youtube-description.txt", pack.description],
    ["youtube-tags.txt", pack.tags.join(", ")],
    ["credits.txt", pack.credits],
  ];
  for (const [name, body] of files) fs.writeFileSync(path.join(dir, name), body, "utf8");
  return { dir, files: files.map((f) => f[0]) };
}
