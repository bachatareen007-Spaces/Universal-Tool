// Pure, isomorphic script utilities: cleaning, scene building, timing.
import type {
  DiagramItem,
  Emotion,
  Gesture,
  MapPoint,
  Project,
  Scene,
  StyleProfile,
  WordTiming,
} from "./types";

/* ------------------------------------------------------------------ */
/* Cleaning pasted scripts                                             */
/* ------------------------------------------------------------------ */

const KEEP_DIRECTIVES = /^(map|year|quote|stick|diagram|media|title)\s*:/i;

export function cleanScript(raw: string): string {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  for (let line of lines) {
    let l = line.trim();
    if (!l) {
      out.push("");
      continue;
    }
    // Markdown bold/italics wrappers and horizontal rules
    if (/^([-*_]\s*){3,}$/.test(l)) continue;

    // Timestamp ranges like [0:00 – 1:15], (0:00-1:15), 0:00 - 1:15
    l = l.replace(/[\[(]\s*\d{1,2}:\d{2}(?::\d{2})?\s*(?:[-–—to]+\s*\d{1,2}:\d{2}(?::\d{2})?)?\s*[\])]/g, "");
    l = l.replace(/^\d{1,2}:\d{2}(?::\d{2})?\s*(?:[-–—]\s*\d{1,2}:\d{2}(?::\d{2})?)?\s*[:\-–—]?\s*/, "");

    // Stage directions in brackets/parens, but keep our own directives
    l = l.replace(/\[([^\]]*)\]/g, (m, inner: string) => (KEEP_DIRECTIVES.test(inner.trim()) ? m : ""));
    l = l.replace(
      /\((?:visual|b-?roll|sfx|music|cut to|on screen|graphic|text on screen|scene|camera|footage|image|broll)[^)]*\)/gi,
      "",
    );

    // Speaker labels
    l = l.replace(/^(?:\*\*)?(?:narrator|voice ?over|v\.?o\.?|host|speaker\s*\d*|presenter)(?:\*\*)?\s*[:\-–—]\s*/i, "");

    l = l.trim();
    if (!l) continue;

    // Section headers → # Chapter
    const header = detectHeader(l);
    if (header) {
      out.push("");
      out.push(`# ${header}`);
      out.push("");
      continue;
    }

    l = l.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1");
    out.push(l);
  }
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function detectHeader(l: string): string | null {
  let m = l.match(/^#{1,6}\s+(.+)$/);
  if (m) return tidyHeader(m[1]);
  m = l.match(/^\*\*([^*]{2,80})\*\*:?$/);
  if (m) return tidyHeader(m[1]);
  m = l.match(/^(?:chapter|section|part|act|segment)\s*[\dIVX]*\s*[:.\-–—]\s*(.+)$/i);
  if (m) return tidyHeader(m[1]);
  m = l.match(/^(?:chapter|section|part|act)\s+([\dIVX]+)$/i);
  if (m) return `Chapter ${m[1]}`;
  if (/^(hook|intro|introduction|outro|conclusion|cta|call to action|ending|opening)\s*:?$/i.test(l)) {
    return tidyHeader(l.replace(/:$/, ""));
  }
  // Short ALL CAPS line with no sentence punctuation
  if (l.length <= 60 && /^[A-Z0-9 '&,\-–—:]+$/.test(l) && /[A-Z]{3}/.test(l) && !/[.!?]$/.test(l)) {
    return tidyHeader(l.replace(/:$/, ""));
  }
  return null;
}

function tidyHeader(s: string): string {
  const t = s.replace(/[*_#]/g, "").replace(/:$/, "").trim();
  if (t === t.toUpperCase()) {
    return t
      .toLowerCase()
      .replace(/(^|\s|-)([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
  }
  return t;
}

/* ------------------------------------------------------------------ */
/* Directives                                                          */
/* ------------------------------------------------------------------ */

export function parseMapDirective(body: string): MapPoint[] {
  // "London 51.5 -0.12, Paris 48.85 2.35" or "London (51.5, -0.12) -> Paris (48.8, 2.3)"
  const parts = body.split(/\s*(?:->|→|;|,(?=\s*[A-Za-z]))\s*/);
  const pts: MapPoint[] = [];
  for (const p of parts) {
    const m = p.match(/^(.*?)[\s(]+(-?\d+(?:\.\d+)?)[\s,]+(-?\d+(?:\.\d+)?)\)?\s*$/);
    if (m) {
      pts.push({ name: m[1].trim() || `Point ${pts.length + 1}`, lat: parseFloat(m[2]), lon: parseFloat(m[3]) });
    }
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/* Keywords                                                            */
/* ------------------------------------------------------------------ */

const STOP = new Set(
  `a an the and or but if then so of to in on at by for with from as is are was were be been being this that these those it its it's
   he she they them his her their we you your our i me my mine us not no yes do does did done have has had having will would can could
   should may might must shall just very really also only even still more most much many some any every each all both few other such
   than too into onto over under about after before again further once here there when where why how what which who whom whose while
   because until against between through during above below up down out off own same now new one two three first last next back like
   get got make made way thing things lot lots let say said says go went gone come came know knew see saw look looked think thought want
   wanted take took give gave tell told use used find found call called become became seem seemed keep kept begin began world people time
   year years day days today ever never always something nothing everything someone anyone everyone forever crazy idea
   huge big small little great good bad really whole entire yourself myself himself herself themselves don't doesn't can't won't isn't sounds next`.split(/\s+/),
);

export function extractKeywords(text: string, max = 3): string[] {
  const clean = text.replace(/\[[^\]]*\]/g, " ");
  const scores = new Map<string, number>();
  // Proper-noun phrases (capitalised words not at sentence start)
  const proper = clean.match(/(?<![.!?]\s)(?<!^)\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b/g) || [];
  for (const p of proper) {
    if (STOP.has(p.toLowerCase())) continue;
    scores.set(p, (scores.get(p) || 0) + 3 + p.split(" ").length);
  }
  const words = clean.toLowerCase().match(/[a-z][a-z'-]{2,}/g) || [];
  for (const w of words) {
    if (STOP.has(w)) continue;
    const already = [...scores.keys()].some((k) => k.toLowerCase().includes(w));
    if (already) continue;
    const weak = /(ed|ly|ing|ful|ous|ive)$/.test(w) ? 0.45 : 1;
    scores.set(w, (scores.get(w) || 0) + (1 + Math.min(w.length, 10) / 10) * weak);
  }
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([k]) => k);
}

/* ------------------------------------------------------------------ */
/* Stick figure + diagram inference                                    */
/* ------------------------------------------------------------------ */

const EMOTION_WORDS: [Emotion, RegExp][] = [
  ["happy", /\b(happy|joy|great|amazing|love|win|won|success|best|awesome|celebrat|excit|good news|perfect)\w*/i],
  ["sad", /\b(sad|lost|loss|died|death|lonely|cry|tragic|tragedy|failed|failure|depress|sorrow|grief)\w*/i],
  ["angry", /\b(angry|anger|furious|rage|hate|war|fight|attack|unfair|annoy)\w*/i],
  ["scared", /\b(scared|fear|afraid|terrif|danger|panic|horror|threat|risk)\w*/i],
  ["surprised", /\b(surpris|shock|unexpected|suddenly|incredible|unbelievable|wow|actually|turns out|secret)\w*/i],
  ["thinking", /\b(why|how|wonder|imagine|think|consider|question|what if|maybe|perhaps|reason)\w*/i],
];

export function inferEmotion(text: string): Emotion {
  for (const [e, re] of EMOTION_WORDS) if (re.test(text)) return e;
  return "neutral";
}

export function inferGesture(text: string, emotion: Emotion): Gesture {
  if (/\b(look|this|here|see|notice|point)\b/i.test(text)) return "point";
  if (/\b(hello|hi|welcome|meet)\b/i.test(text)) return "wave";
  if (/\b(no idea|who knows|unclear|nobody knows|not sure)\b/i.test(text)) return "shrug";
  if (/\b(mistake|oops|wrong|stupid|ugh)\b/i.test(text)) return "facepalm";
  if (emotion === "happy") return "celebrate";
  if (emotion === "thinking") return "think";
  return "idle";
}

export function inferDiagram(text: string): Scene["diagram"] | undefined {
  const vs = text.match(/\b([A-Za-z][\w\s'-]{1,30}?)\s+(?:vs\.?|versus|compared (?:to|with))\s+([A-Za-z][\w\s'-]{1,30}?)(?=[,.!?;]|$)/i);
  const nums = [...text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(%|percent|million|billion|thousand|km|miles|kg|tons|years|meters|m\b)?(?:\s+(?:of\s+)?([a-z]+))?/gi)]
    .filter((m) => !/^(1[0-9]{3}|20[0-9]{2})$/.test(m[1].replace(/,/g, "")));
  if (nums.length >= 2) {
    const items: DiagramItem[] = nums.slice(0, 5).map((m, i) => ({
      label: (m[3] || m[2] || `Item ${i + 1}`).replace(/^\w/, (c) => c.toUpperCase()),
      value: parseFloat(m[1].replace(/,/g, "")),
    }));
    return { type: "bars", items };
  }
  if (vs) {
    return {
      type: "comparison",
      items: [
        { label: tidy(vs[1]), value: 1 },
        { label: tidy(vs[2]), value: 1 },
      ],
    };
  }
  if (/\b(gravity|falls?|falling|force|orbit|accelerat|velocity|momentum|physics)\w*/i.test(text)) {
    return { type: "physics", items: [] };
  }
  return undefined;
}

function tidy(s: string) {
  return s.trim().split(/\s+/).slice(-3).join(" ").replace(/^\w/, (c) => c.toUpperCase());
}

/* ------------------------------------------------------------------ */
/* Script → scenes                                                     */
/* ------------------------------------------------------------------ */

export function splitSentences(text: string): string[] {
  const parts = text
    .replace(/\s+/g, " ")
    .match(/[^.!?…]+(?:[.!?…]+["'”’)]*|$)/g);
  return (parts || []).map((s) => s.trim()).filter(Boolean);
}

export function wordCount(text: string): number {
  return (text.match(/\S+/g) || []).length;
}

let idCounter = 0;
export function newId(prefix = "s"): string {
  idCounter = (idCounter + 1) % 1e6;
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}${idCounter}`;
}

export function estimateSeconds(text: string, wpm: number): number {
  const words = wordCount(text);
  if (!words) return 0;
  return (words / Math.max(80, wpm)) * 60;
}

interface Pending {
  map?: MapPoint[];
  year?: string;
  quote?: { text: string; author?: string };
  stick?: Partial<NonNullable<Scene["stick"]>>;
  diagram?: boolean;
  media?: string;
}

export function scriptToScenes(script: string, style: StyleProfile, fps = 30, title?: string): Scene[] {
  const scenes: Scene[] = [];
  const targetWords = Math.max(6, Math.round((style.wpm * style.avgCutSeconds) / 60));
  let chapter: string | undefined;
  let pending: Pending = {};

  if (title) {
    scenes.push({
      id: newId(),
      kind: "title",
      text: "",
      title,
      keywords: extractKeywords(title),
      durationInFrames: Math.round(fps * (style.archetype === "viral-short" ? 1.2 : 3)),
    });
  }

  const blocks = script.replace(/\r\n?/g, "\n").split(/\n/);
  let paragraph: string[] = [];

  const flush = () => {
    const text = paragraph.join(" ").trim();
    paragraph = [];
    if (!text) return;
    const sentences = splitSentences(text);
    let chunk: string[] = [];
    let words = 0;
    const emit = () => {
      if (!chunk.length) return;
      scenes.push(makeScene(chunk.join(" "), style, fps, chapter, pending));
      pending = {};
      chunk = [];
      words = 0;
    };
    for (const s of sentences) {
      const w = wordCount(s);
      if (words > 0 && words + w > targetWords * 1.35) emit();
      chunk.push(s);
      words += w;
      if (words >= targetWords) emit();
    }
    emit();
  };

  for (const rawLine of blocks) {
    let line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }
    const h = line.match(/^#{1,6}\s+(.+)$/);
    if (h) {
      flush();
      chapter = h[1].trim();
      scenes.push({
        id: newId(),
        kind: "chapter",
        text: "",
        title: chapter,
        chapter,
        keywords: extractKeywords(chapter),
        durationInFrames: Math.round(fps * (style.archetype === "viral-short" ? 1 : 2.5)),
      });
      continue;
    }
    if (line.startsWith(">")) {
      flush();
      const q = line.replace(/^>\s*/, "");
      const m = q.match(/^["“]?(.+?)["”]?\s*(?:[—–-]{1,2}\s*(.+))?$/);
      pending.quote = { text: m?.[1] ?? q, author: m?.[2] };
      paragraph.push(m?.[1] ?? q);
      flush();
      continue;
    }
    // A line holding only directives starts a new scene group: flush the paragraph before it
    if (/^(\[[a-z]+\s*:[^\]]*\]\s*)+$/i.test(line)) flush();
    // Extract directives anywhere in the line
    line = line.replace(/\[([a-z]+)\s*:\s*([^\]]*)\]/gi, (_m, key: string, body: string) => {
      const k = key.toLowerCase();
      if (k === "map") {
        const pts = parseMapDirective(body);
        if (pts.length) pending.map = pts;
      } else if (k === "year") pending.year = body.trim();
      else if (k === "quote") {
        const m = body.match(/^["“]?(.+?)["”]?\s*(?:[—–-]{1,2}\s*(.+))?$/);
        pending.quote = { text: m?.[1] ?? body, author: m?.[2] };
      } else if (k === "stick") {
        const [emotion, gesture] = body.split(/[\s,]+/);
        pending.stick = { emotion: emotion as Emotion, gesture: gesture as Gesture };
      } else if (k === "diagram") pending.diagram = true;
      else if (k === "media") pending.media = body.trim();
      return " ";
    });
    line = line.trim();
    if (!line) {
      // a directive-only line: if a map/quote is pending with no text, keep it for the next paragraph
      continue;
    }
    paragraph.push(line);
  }
  flush();

  // Orphan directive at end of script (e.g. a map with no narration after it)
  if (pending.map || pending.quote) {
    scenes.push(makeScene("", style, fps, chapter, pending));
  }
  return scenes;
}

function makeScene(text: string, style: StyleProfile, fps: number, chapter: string | undefined, p: Pending): Scene {
  const keywords = p.media ? [p.media] : extractKeywords(text);
  const yearMatch = text.match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  const year = p.year || (style.showYearBadges && yearMatch ? yearMatch[1] : undefined);
  const secs = Math.max(estimateSeconds(text, style.wpm), p.map ? 4 : p.quote ? 3.5 : 1.5);
  const base: Scene = {
    id: newId(),
    kind: "media",
    text,
    chapter,
    year,
    keywords,
    durationInFrames: Math.round((secs + 0.35) * fps),
  };
  if (p.map && p.map.length) return { ...base, kind: "map", map: { points: p.map } };
  if (p.quote) return { ...base, kind: "quote", quote: p.quote };

  if (style.visualMode === "stick") {
    const diagram = p.diagram || !p.stick ? inferDiagram(text) : undefined;
    if (diagram && (p.diagram || diagram.type !== "physics" || /\b(gravity|orbit|force)\b/i.test(text))) {
      return { ...base, kind: "diagram", diagram };
    }
    const emotion = (p.stick?.emotion as Emotion) || inferEmotion(text);
    const gesture = (p.stick?.gesture as Gesture) || inferGesture(text, emotion);
    const characters: 1 | 2 = /\b(said|asked|replied|told|argue|together|vs|versus|friend|partner)\b/i.test(text) ? 2 : 1;
    return {
      ...base,
      kind: "stick",
      stick: { emotion, gesture, characters, label: keywords[0] },
    };
  }
  if (p.diagram) {
    const diagram = inferDiagram(text);
    if (diagram) return { ...base, kind: "diagram", diagram };
  }
  return base;
}

/* ------------------------------------------------------------------ */
/* Timing helpers                                                      */
/* ------------------------------------------------------------------ */

/** Even-ish word timings weighted by word length when TTS gives none. */
export function estimateWordTimings(text: string, durationSec: number): WordTiming[] {
  const words = text.match(/\S+/g) || [];
  if (!words.length) return [];
  const weights = words.map((w) => 0.6 + Math.min(w.length, 12) / 6 + (/[,.;:!?]$/.test(w) ? 0.6 : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  let t = 0;
  return words.map((w, i) => {
    const d = (weights[i] / total) * durationSec;
    const wt = { t, d, text: w };
    t += d;
    return wt;
  });
}

export function sceneWords(scene: Scene, fps: number): WordTiming[] {
  if (scene.audio?.words && scene.audio.words.length) return scene.audio.words;
  const dur = scene.audio?.durationSec ?? Math.max(0.5, scene.durationInFrames / fps - 0.35);
  return estimateWordTimings(scene.text, dur);
}

export function recomputeDurations(project: Project): Project {
  const fps = project.fps;
  const scenes = project.scenes.map((s) => {
    if (s.audio?.durationSec) {
      const minCard = s.kind === "map" ? 4 : 0;
      return { ...s, durationInFrames: Math.round(Math.max(s.audio.durationSec + 0.35, minCard) * fps) };
    }
    if (s.text) {
      const secs = Math.max(estimateSeconds(s.text, project.style.wpm / project.voice.rate), s.kind === "map" ? 4 : 1.5);
      return { ...s, durationInFrames: Math.round((secs + 0.35) * fps) };
    }
    return s;
  });
  return { ...project, scenes };
}

export function totalFrames(project: Project): number {
  return Math.max(1, project.scenes.reduce((a, s) => a + Math.max(1, s.durationInFrames), 0));
}

export function sceneStarts(project: Project): number[] {
  const starts: number[] = [];
  let acc = 0;
  for (const s of project.scenes) {
    starts.push(acc);
    acc += Math.max(1, s.durationInFrames);
  }
  return starts;
}

export function formatTimestamp(sec: number): string {
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}

function srtTime(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(r).padStart(3, "0")}`;
}

export function buildSrt(project: Project): string {
  const starts = sceneStarts(project);
  const cues: string[] = [];
  let n = 1;
  project.scenes.forEach((scene, i) => {
    if (!scene.text) return;
    const offset = starts[i] / project.fps;
    const words = sceneWords(scene, project.fps);
    for (let j = 0; j < words.length; j += 7) {
      const group = words.slice(j, j + 7);
      const start = offset + group[0].t;
      const last = group[group.length - 1];
      const end = offset + last.t + last.d;
      cues.push(`${n++}\n${srtTime(start)} --> ${srtTime(end)}\n${group.map((w) => w.text).join(" ")}\n`);
    }
  });
  return cues.join("\n");
}

export function buildChapters(project: Project): string {
  const starts = sceneStarts(project);
  const lines: string[] = [];
  project.scenes.forEach((s, i) => {
    if (s.kind === "chapter" && s.title) lines.push(`${formatTimestamp(starts[i] / project.fps)} ${s.title}`);
  });
  if (!lines.length) return "";
  if (!lines[0].startsWith("0:00 ")) lines.unshift("0:00 Intro");
  return lines.join("\n");
}
