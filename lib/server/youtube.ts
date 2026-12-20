import { UA } from "./media";

export interface YouTubeInfo {
  videoId: string;
  title?: string;
  author?: string;
  description?: string;
  durationSec?: number;
  isShort: boolean;
  transcript: string;
  segments: number;
  warnings: string[];
}

export function parseVideoId(url: string): string | null {
  const m =
    url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/) ||
    url.match(/^([A-Za-z0-9_-]{11})$/);
  return m ? m[1] : null;
}

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

interface CaptionTrack {
  baseUrl: string;
  languageCode: string;
  kind?: string;
  name?: { simpleText?: string };
}

function decodeEntities(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCharCode(parseInt(n, 10)));
}

function pickTrack(tracks: CaptionTrack[]): CaptionTrack | undefined {
  return (
    tracks.find((t) => t.languageCode?.startsWith("en") && t.kind !== "asr") ||
    tracks.find((t) => t.languageCode?.startsWith("en")) ||
    tracks.find((t) => t.kind !== "asr") ||
    tracks[0]
  );
}

async function fetchTrack(track: CaptionTrack): Promise<{ text: string; segments: number }> {
  // json3 first
  try {
    const u = new URL(track.baseUrl.replace(/\\u0026/g, "&"));
    u.searchParams.set("fmt", "json3");
    const r = await fetch(u, { headers: { "User-Agent": BROWSER_UA }, signal: AbortSignal.timeout(15000) });
    const body = await r.text();
    if (body.trim().startsWith("{")) {
      const j = JSON.parse(body) as { events?: { segs?: { utf8: string }[] }[] };
      const lines = (j.events || []).map((e) => (e.segs || []).map((s) => s.utf8).join("")).filter((l) => l.trim());
      if (lines.length) return { text: lines.join(" ").replace(/\s+/g, " ").trim(), segments: lines.length };
    }
  } catch {}
  const r = await fetch(track.baseUrl.replace(/\\u0026/g, "&"), { headers: { "User-Agent": BROWSER_UA }, signal: AbortSignal.timeout(15000) });
  const xml = await r.text();
  const parts = [...xml.matchAll(/<(?:text|p)[^>]*>([\s\S]*?)<\/(?:text|p)>/g)].map((m) => decodeEntities(m[1].replace(/<[^>]+>/g, "")));
  return { text: parts.join(" ").replace(/\s+/g, " ").trim(), segments: parts.length };
}

type PlayerResponse = {
  videoDetails?: { title?: string; author?: string; shortDescription?: string; lengthSeconds?: string };
  captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: CaptionTrack[] } };
  playabilityStatus?: { status?: string; reason?: string };
};

async function fromWatchPage(id: string): Promise<PlayerResponse | null> {
  const res = await fetch(`https://www.youtube.com/watch?v=${id}&hl=en`, {
    headers: { "User-Agent": BROWSER_UA, "Accept-Language": "en-US,en;q=0.9", Cookie: "CONSENT=YES+cb; SOCS=CAI" },
    signal: AbortSignal.timeout(20000),
  });
  const html = await res.text();
  const m = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\})\s*;\s*(?:var\s|<\/script>)/s);
  if (!m) return null;
  try {
    return JSON.parse(m[1]) as PlayerResponse;
  } catch {
    return null;
  }
}

async function fromInnertube(id: string): Promise<PlayerResponse | null> {
  const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip" },
    body: JSON.stringify({
      context: { client: { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 34, hl: "en", gl: "US" } },
      videoId: id,
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) return null;
  return (await res.json()) as PlayerResponse;
}

export async function fetchYouTube(url: string): Promise<YouTubeInfo> {
  const id = parseVideoId(url.trim());
  if (!id) throw new Error("That doesn't look like a YouTube link.");
  const warnings: string[] = [];
  const isShortUrl = /\/shorts\//.test(url);
  let pr: PlayerResponse | null = null;
  for (const fn of [fromWatchPage, fromInnertube]) {
    try {
      const r = await fn(id);
      if (r?.videoDetails) {
        const prev = pr as PlayerResponse | null;
        pr = prev ? { ...r, videoDetails: { ...(prev.videoDetails || {}), ...r.videoDetails } } : r;
        if (r.captions?.playerCaptionsTracklistRenderer?.captionTracks?.length) break;
      }
    } catch (e) {
      warnings.push(`${fn.name}: ${(e as Error).message}`);
    }
  }
  let title: string | undefined, author: string | undefined;
  if (!pr) {
    try {
      const o = (await (await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, { headers: { "User-Agent": UA } })).json()) as { title?: string; author_name?: string };
      title = o.title;
      author = o.author_name;
    } catch {}
  }
  const vd = pr?.videoDetails || {};
  const durationSec = vd.lengthSeconds ? parseInt(vd.lengthSeconds, 10) : undefined;
  let transcript = "";
  let segments = 0;
  const tracks = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  const track = pickTrack(tracks);
  if (track) {
    try {
      const t = await fetchTrack(track);
      transcript = t.text;
      segments = t.segments;
    } catch (e) {
      warnings.push(`captions: ${(e as Error).message}`);
    }
  }
  if (!transcript) warnings.push("YouTube didn't return a transcript for this video. Paste it in the 'Or paste reference transcript' box for a precise analysis.");
  return {
    videoId: id,
    title: vd.title || title,
    author: vd.author || author,
    description: vd.shortDescription,
    durationSec,
    isShort: isShortUrl || (durationSec !== undefined && durationSec <= 75),
    transcript,
    segments,
    warnings,
  };
}
