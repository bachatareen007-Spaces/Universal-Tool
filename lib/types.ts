// Shared types used by the Next.js app, API routes and Remotion compositions.

export type Archetype = "stick-figure" | "archival" | "modern-travel" | "viral-short";
export type AspectRatio = "16:9" | "9:16";
export type CaptionStyle = "kinetic" | "subtitle" | "none";
export type ColorGrade = "none" | "monochrome" | "warm" | "teal";
export type VisualMode = "documentary" | "stick";
export type HeadingFont = "slab" | "sans" | "impact";

export interface StyleProfile {
  archetype: Archetype;
  name: string;
  visualMode: VisualMode;
  aspect: AspectRatio;
  /** Narration speed of the reference, words per minute. */
  wpm: number;
  /** Average seconds between visual cuts. */
  avgCutSeconds: number;
  hookPattern: string;
  captionStyle: CaptionStyle;
  grade: ColorGrade;
  headingFont: HeadingFont;
  accent: string;
  background: string;
  showYearBadges: boolean;
  kenBurns: boolean;
  filmGrain: boolean;
  /** Where the profile came from: preset, youtube, pasted. */
  source: string;
  notes?: string;
  referenceUrl?: string;
  referenceTitle?: string;
}

export interface WordTiming {
  /** Start, seconds from the start of the scene audio. */
  t: number;
  /** Duration in seconds. */
  d: number;
  text: string;
}

export interface SceneMedia {
  type: "image" | "video";
  src: string;
  thumb?: string;
  credit?: string;
  source?: string;
  pageUrl?: string;
  license?: string;
}

export interface MapPoint {
  name: string;
  lat: number;
  lon: number;
}

export type Emotion = "neutral" | "happy" | "sad" | "angry" | "surprised" | "thinking" | "scared";
export type Gesture = "idle" | "point" | "shrug" | "wave" | "think" | "celebrate" | "facepalm";

export interface DiagramItem {
  label: string;
  value: number;
}

export type SceneKind = "media" | "chapter" | "quote" | "map" | "stick" | "diagram" | "title";

export interface Scene {
  id: string;
  kind: SceneKind;
  /** Narration spoken during the scene (may be empty for cards). */
  text: string;
  title?: string;
  year?: string;
  chapter?: string;
  quote?: { text: string; author?: string };
  map?: { points: MapPoint[] };
  stick?: { emotion: Emotion; gesture: Gesture; characters: 1 | 2; label?: string };
  diagram?: { type: "comparison" | "bars" | "physics"; items: DiagramItem[]; title?: string };
  media?: SceneMedia;
  keywords: string[];
  durationInFrames: number;
  audio?: { src: string; durationSec: number; words?: WordTiming[]; provider?: string; forText?: string };
  fal?: { enabled: boolean; model: string; prompt: string; status?: string };
}

export interface VoiceSettings {
  provider: "edge" | "elevenlabs" | "openai" | "fal";
  voice: string;
  /** 0.7 .. 1.4 */
  rate: number;
}

export interface MusicSettings {
  id: string;
  title: string;
  src: string;
  credit?: string;
  license?: string;
}

export interface MixSettings {
  voice: number;
  music: number;
  sfx: number;
  ducking: boolean;
  /** Music volume multiplier while narration plays (0..1). */
  duckTo: number;
}

export interface YouTubePack {
  title: string;
  description: string;
  tags: string[];
  chapters: string;
  credits: string;
}

export interface Project {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  fps: number;
  style: StyleProfile;
  script: string;
  scenes: Scene[];
  voice: VoiceSettings;
  music: MusicSettings | null;
  mix: MixSettings;
  youtube?: YouTubePack;
}

/** Props handed to the Remotion composition. */
export interface VideoProps {
  project: Project;
  mapboxToken?: string;
  /** Prefix for relative asset URLs (empty in the browser, http://127.0.0.1:port when rendering). */
  assetBase?: string;
  [key: string]: unknown;
}
