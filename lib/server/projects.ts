import fs from "node:fs";
import path from "node:path";
import { buildDemoProject } from "../demo";
import { newId } from "../script";
import { DEFAULT_MIX, DEFAULT_VOICE, STYLE_PRESETS, defaultTrackFor } from "../styles";
import type { Project } from "../types";
import { EPISODES_DIR, ensureDir, projectDir, safeId } from "./paths";

export function ensureDemo(): void {
  const file = path.join(EPISODES_DIR, "demo", "project.json");
  if (!fs.existsSync(file)) {
    ensureDir(path.dirname(file));
    fs.writeFileSync(file, JSON.stringify(buildDemoProject(), null, 2));
  }
}

export function listProjects(): { id: string; title: string; updatedAt: string; scenes: number }[] {
  ensureDemo();
  ensureDir(EPISODES_DIR);
  return fs
    .readdirSync(EPISODES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      try {
        const p = JSON.parse(fs.readFileSync(path.join(EPISODES_DIR, d.name, "project.json"), "utf8")) as Project;
        return { id: p.id, title: p.title, updatedAt: p.updatedAt, scenes: p.scenes.length };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => (b!.updatedAt || "").localeCompare(a!.updatedAt || "")) as { id: string; title: string; updatedAt: string; scenes: number }[];
}

export function loadProject(id: string): Project {
  if (id === "demo") ensureDemo();
  const file = path.join(projectDir(id), "project.json");
  return JSON.parse(fs.readFileSync(file, "utf8")) as Project;
}

export function saveProject(project: Project): Project {
  const id = safeId(project.id);
  const dir = ensureDir(projectDir(id));
  const out = { ...project, id, updatedAt: new Date().toISOString() };
  fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify(out, null, 2));
  return out;
}

export function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "episode"
  );
}

export function createProject(title = "Untitled Episode"): Project {
  const now = new Date().toISOString();
  const style = { ...STYLE_PRESETS["stick-figure"] };
  const track = defaultTrackFor(style.archetype);
  const id = `${slugify(title)}-${newId("").slice(-5)}`;
  return saveProject({
    id,
    title,
    createdAt: now,
    updatedAt: now,
    fps: 30,
    style,
    script: "",
    scenes: [],
    voice: { ...DEFAULT_VOICE },
    music: { id: track.id, title: track.title, src: track.src, credit: "Universal Video Tool (procedural, royalty-free)", license: "CC0" },
    mix: { ...DEFAULT_MIX },
  });
}
