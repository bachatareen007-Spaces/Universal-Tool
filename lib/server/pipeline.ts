import { cleanScript, recomputeDurations, scriptToScenes } from "../script";
import type { Project } from "../types";
import { buildYouTubePack } from "../youtube-pack";
import { autoFetchVisual } from "./media";
import { saveProject } from "./projects";
import { synthesize } from "./tts";

export type Emit = (e: { type: "progress" | "warn" | "done" | "error"; message?: string; pct?: number; project?: Project }) => void;

export async function pool<T>(items: T[], limit: number, fn: (item: T, i: number) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
    }
  });
  await Promise.all(workers);
}

export async function fetchVisuals(project: Project, emit: Emit, onlyMissing = true): Promise<Project> {
  const used = new Set<string>();
  const targets = project.scenes.filter((s) => s.kind === "media" && (!onlyMissing || !s.media));
  let done = 0;
  let found = 0;
  await pool(targets, 3, async (scene) => {
    try {
      const media = await autoFetchVisual(project.id, scene, project.style, used);
      if (media) {
        scene.media = media;
        found++;
      }
    } catch (e) {
      emit({ type: "warn", message: `Visual for scene "${scene.keywords.join(" ")}": ${(e as Error).message}` });
    }
    done++;
    emit({ type: "progress", message: `Fetching visuals ${done}/${targets.length}`, pct: 20 + (done / Math.max(1, targets.length)) * 35 });
  });
  if (targets.length && !found) emit({ type: "warn", message: "No visuals could be fetched (offline, or add free Pexels/Pixabay keys in Settings). Scenes will use animated typography instead." });
  return project;
}

export async function generateVoiceovers(project: Project, emit: Emit, sceneIds?: string[]): Promise<Project> {
  const targets = project.scenes.filter((s) => s.text && (!sceneIds || sceneIds.includes(s.id)));
  let done = 0;
  let failed = 0;
  let firstError = "";
  await pool(targets, 3, async (scene) => {
    try {
      const r = await synthesize(project.id, scene.id, scene.text, project.voice);
      scene.audio = { ...r, forText: scene.text };
    } catch (e) {
      failed++;
      firstError = firstError || (e as Error).message;
    }
    done++;
    emit({ type: "progress", message: `Generating voiceover ${done}/${targets.length}`, pct: 55 + (done / Math.max(1, targets.length)) * 40 });
  });
  if (failed) emit({ type: "warn", message: `${failed} of ${targets.length} voiceovers failed (${firstError}). Those scenes keep estimated timing and play silently.` });
  return recomputeDurations(project);
}

export async function buildProject(input: Project, opts: { fetchVisuals: boolean; voiceover: boolean }, emit: Emit): Promise<Project> {
  emit({ type: "progress", message: "Converting script into timed scenes", pct: 5 });
  // Auto-clean pasted scripts that still contain timestamps, [VISUAL] cues or NARRATOR: labels
  if (/\[\s*\d{1,2}:\d{2}|\[(?:visual|b-?roll|sfx|music)\b|^\s*(?:\*\*)?(?:narrator|v\.?o\.?|host)\s*:/im.test(input.script)) {
    input = { ...input, script: cleanScript(input.script) };
    emit({ type: "progress", message: "Cleaned stage directions from the script", pct: 8 });
  }
  const title = input.title && !/^untitled/i.test(input.title) ? input.title : undefined;
  let project: Project = { ...input, scenes: scriptToScenes(input.script, input.style, input.fps, title) };
  if (!project.scenes.length) throw new Error("The script is empty. Paste a script first.");
  project = recomputeDurations(project);
  project = saveProject(project);
  emit({ type: "progress", message: `Built ${project.scenes.length} scenes`, pct: 15 });
  if (opts.fetchVisuals && project.style.visualMode === "documentary") {
    project = await fetchVisuals(project, emit);
    project = saveProject(project);
  }
  if (opts.voiceover) {
    project = await generateVoiceovers(project, emit);
  }
  project = recomputeDurations(project);
  project.youtube = buildYouTubePack(project);
  project = saveProject(project);
  emit({ type: "progress", message: "Done", pct: 100 });
  return project;
}

/** Wrap a long job as an NDJSON streaming Response. */
export function streamJob(job: (emit: Emit) => Promise<Project>): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit: Emit = (e) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      try {
        const project = await job(emit);
        emit({ type: "done", project });
      } catch (e) {
        emit({ type: "error", message: (e as Error).message });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" } });
}
