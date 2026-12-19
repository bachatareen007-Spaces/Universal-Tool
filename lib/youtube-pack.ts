import { buildChapters, extractKeywords, formatTimestamp, splitSentences, totalFrames } from "./script";
import type { Project, YouTubePack } from "./types";

export function buildCredits(project: Project): string {
  const lines: string[] = [];
  if (project.music) {
    lines.push(`Music: "${project.music.title}"${project.music.credit ? ` by ${project.music.credit}` : ""}${project.music.license ? ` (${project.music.license})` : ""}`);
  }
  const seen = new Set<string>();
  for (const s of project.scenes) {
    const m = s.media;
    if (!m || !m.credit) continue;
    const line = `${m.credit}${m.source ? ` via ${m.source}` : ""}${m.license ? ` (${m.license})` : ""}${m.pageUrl ? ` ${m.pageUrl}` : ""}`;
    if (!seen.has(line)) {
      seen.add(line);
      lines.push(line);
    }
  }
  if (project.voice.provider === "edge") lines.push("Voiceover: Microsoft Edge neural TTS");
  return lines.join("\n");
}

export function buildYouTubePack(project: Project): YouTubePack {
  const narration = project.scenes.map((s) => s.text).filter(Boolean).join(" ");
  const sentences = splitSentences(narration);
  const hook = sentences.slice(0, 2).join(" ");
  const keywords = extractKeywords(narration, 14);
  const chapterTitles = project.scenes.filter((s) => s.kind === "chapter" && s.title).map((s) => s.title as string);

  let title = project.title?.trim() || "";
  if (!title || /^untitled/i.test(title)) {
    title = keywords.slice(0, 3).map((k) => k.replace(/^\w/, (c) => c.toUpperCase())).join(", ");
  }
  if (project.style.archetype === "viral-short" && !/#shorts/i.test(title)) title = `${title} #shorts`;
  if (title.length > 100) title = title.slice(0, 97) + "...";

  const chapters = buildChapters(project);
  const credits = buildCredits(project);
  const duration = formatTimestamp(totalFrames(project) / project.fps);

  const description = [
    hook,
    "",
    chapterTitles.length ? `In this video (${duration}) we cover: ${chapterTitles.join(", ")}.` : "",
    "",
    chapters ? `Chapters:\n${chapters}` : "",
    "",
    credits ? `Credits:\n${credits}` : "",
    "",
    keywords
      .slice(0, 5)
      .map((k) => `#${k.replace(/[^A-Za-z0-9]/g, "")}`)
      .join(" "),
  ]
    .filter((l, i, arr) => !(l === "" && arr[i - 1] === ""))
    .join("\n")
    .trim();

  const tags = Array.from(new Set([...keywords.map((k) => k.toLowerCase()), project.style.name.toLowerCase()])).slice(0, 20);
  return { title, description, tags, chapters, credits };
}
