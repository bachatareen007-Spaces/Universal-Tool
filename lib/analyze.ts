// Heuristic style analysis of a reference video (transcript + metadata). Pure + isomorphic.
import { STYLE_PRESETS } from "./styles";
import { splitSentences, wordCount } from "./script";
import type { Archetype, StyleProfile } from "./types";

export interface AnalyzeInput {
  transcript: string;
  durationSec?: number;
  title?: string;
  description?: string;
  isShort?: boolean;
  notes?: string;
  url?: string;
  /** Number of caption segments (a proxy for on-screen text rhythm). */
  segments?: number;
}

export interface AnalyzeStats {
  words: number;
  durationSec: number;
  wpm: number;
  avgSentenceWords: number;
  avgCutSeconds: number;
  hook: string;
  hookPattern: string;
  scores: Record<Archetype, number>;
  topTerms: string[];
  questionRate: number;
  secondPersonRate: number;
  yearMentions: number;
  estimated: boolean;
}

const LEX: Record<Archetype, RegExp[]> = {
  archival: [
    /\b(war|empire|king|queen|emperor|dynasty|century|ancient|medieval|revolution|soldiers?|army|battle|treaty|history|historical|archive|colonial|kingdom|regime|tsar|pharaoh|nazi|soviet|ottoman|roman)\b/gi,
    /\b1[0-9]{3}s?\b/g,
  ],
  "modern-travel": [
    /\b(bridge|railway|rail|train|tunnel|airport|highway|city|cities|country|countries|border|megaproject|infrastructure|built|construction|skyscraper|port|island|canal|dam|metro|km|kilometers|miles|population|travel|route|road|tower)\b/gi,
  ],
  "stick-figure": [
    /\b(you|your|imagine|brain|why|how|science|physics|psychology|happens|works|simple|basically|explain|actually|body|universe|energy|money|habit|feel)\b/gi,
  ],
  "viral-short": [/\b(wait|watch|crazy|insane|bro|literally|subscribe|follow|part \d|you won't believe)\b/gi],
};

function count(text: string, res: RegExp[]): number {
  return res.reduce((a, r) => a + (text.match(r) || []).length, 0);
}

export function detectHookPattern(hook: string): string {
  const h = hook.trim();
  if (/\?/.test(h)) return "Opens with a direct question to the viewer";
  if (/^(imagine|what if|picture this)/i.test(h)) return "Hypothetical 'imagine…' scenario hook";
  if (/\b(1[0-9]{3}|20[0-9]{2})\b/.test(h.slice(0, 60))) return "Cold open on a dated historical moment";
  if (/\d/.test(h) && /\b(million|billion|percent|%|times|largest|biggest|longest|tallest|most|only)\b/i.test(h))
    return "Big number / superlative statistic hook";
  if (/^(this is|meet|in the|on the)\b/i.test(h)) return "Scene-setting character or place intro";
  if (/\b(never|nobody|no one|secret|truth|lie|wrong|actually)\b/i.test(h)) return "Contrarian / curiosity-gap claim";
  return "Bold declarative statement hook";
}

export function analyzeReference(input: AnalyzeInput): { style: StyleProfile; stats: AnalyzeStats } {
  const transcript = (input.transcript || "").replace(/\s+/g, " ").trim();
  const meta = `${input.title || ""} ${input.description || ""} ${input.notes || ""}`;
  const all = `${transcript} ${meta}`;
  const words = wordCount(transcript);
  const sentences = splitSentences(transcript);
  const isShort = !!input.isShort || (input.durationSec !== undefined && input.durationSec > 0 && input.durationSec <= 75) || /\/shorts\//.test(input.url || "");

  let estimated = false;
  let durationSec = input.durationSec || 0;
  if (!durationSec) {
    estimated = true;
    durationSec = words ? (words / (isShort ? 185 : 150)) * 60 : 0;
  }
  const wpm = words && durationSec ? Math.round(words / (durationSec / 60)) : isShort ? 190 : 150;

  const scores: Record<Archetype, number> = {
    archival: count(all, LEX.archival),
    "modern-travel": count(all, LEX["modern-travel"]),
    "stick-figure": count(all, LEX["stick-figure"]) * 0.6,
    "viral-short": count(all, LEX["viral-short"]) * 2 + (isShort ? 1000 : 0),
  };
  // Notes like "stick figure", "monochrome", "archival" are strong signals
  if (/stick|doodle|cartoon|whiteboard|animated character/i.test(meta)) scores["stick-figure"] += 50;
  if (/archiv|black and white|monochrome|vintage|old footage|film grain/i.test(meta)) scores.archival += 50;
  if (/drone|map|aerial|travel|infrastructure|megaproject/i.test(meta)) scores["modern-travel"] += 50;

  const archetype = (Object.entries(scores).sort((a, b) => b[1] - a[1])[0]?.[0] || "stick-figure") as Archetype;
  const preset = STYLE_PRESETS[archetype];

  const avgSentenceWords = sentences.length ? words / sentences.length : 14;
  // Cuts usually land on sentence or clause boundaries: estimate from sentence length + speech rate.
  const sentenceSecs = (avgSentenceWords / Math.max(wpm, 80)) * 60;
  const baseCut = { archival: 5.5, "modern-travel": 3.5, "stick-figure": 4.5, "viral-short": 1.8 }[archetype];
  const avgCutSeconds = Math.round(Math.min(8, Math.max(1.2, (baseCut * 0.6 + sentenceSecs * 0.4) * (150 / Math.max(wpm, 100)) ** 0.5)) * 10) / 10;

  const hook = sentences.slice(0, 2).join(" ").slice(0, 280);
  const hookPattern = hook ? detectHookPattern(hook) : preset.hookPattern;

  const questionRate = sentences.length ? sentences.filter((s) => s.endsWith("?")).length / sentences.length : 0;
  const secondPerson = (transcript.match(/\b(you|your|you're)\b/gi) || []).length;
  const secondPersonRate = words ? secondPerson / words : 0;
  const yearMentions = (transcript.match(/\b(1[0-9]{3}|20[0-9]{2})\b/g) || []).length;

  const freq = new Map<string, number>();
  for (const w of transcript.toLowerCase().match(/[a-z]{5,}/g) || []) freq.set(w, (freq.get(w) || 0) + 1);
  const topTerms = [...freq.entries()]
    .filter(([w]) => !/^(there|their|about|which|would|could|should|these|those|because|people|really|actually|other|where|after|before|while|being|every|first|right|thing|things)$/.test(w))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([w]) => w);

  const style: StyleProfile = {
    ...preset,
    wpm: Math.min(240, Math.max(100, wpm)),
    avgCutSeconds,
    hookPattern,
    aspect: isShort ? "9:16" : preset.aspect,
    captionStyle: isShort ? "kinetic" : preset.captionStyle,
    showYearBadges: preset.showYearBadges || yearMentions >= 3,
    source: input.url ? "youtube" : "pasted",
    referenceUrl: input.url,
    referenceTitle: input.title,
    notes: input.notes,
  };

  return {
    style,
    stats: {
      words,
      durationSec: Math.round(durationSec),
      wpm,
      avgSentenceWords: Math.round(avgSentenceWords * 10) / 10,
      avgCutSeconds,
      hook,
      hookPattern,
      scores,
      topTerms,
      questionRate: Math.round(questionRate * 100) / 100,
      secondPersonRate: Math.round(secondPersonRate * 1000) / 1000,
      yearMentions,
      estimated,
    },
  };
}
