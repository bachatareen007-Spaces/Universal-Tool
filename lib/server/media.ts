import fs from "node:fs";
import path from "node:path";
import type { Scene, SceneMedia, StyleProfile } from "../types";
import { getKey } from "./env";
import { ensureDir, fileUrl, projectDir } from "./paths";

export const UA = "UniversalVideoTool/1.0 (local desktop app; contact: none)";

export type MediaSource = "wikimedia" | "openverse" | "pexels" | "pixabay";

export interface MediaResult {
  id: string;
  type: "image" | "video";
  url: string;
  thumb: string;
  width?: number;
  height?: number;
  credit: string;
  source: string;
  pageUrl?: string;
  license?: string;
}

async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", ...headers }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} responded ${res.status}`);
  return (await res.json()) as T;
}

const stripHtml = (s?: string) => (s || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

export async function searchWikimedia(q: string, limit = 12): Promise<MediaResult[]> {
  const url =
    "https://commons.wikimedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrsearch: `${q} filetype:bitmap`,
      gsrnamespace: "6",
      gsrlimit: String(limit),
      prop: "imageinfo",
      iiprop: "url|extmetadata|size|mime",
      iiurlwidth: "1920",
      origin: "*",
    });
  type R = { query?: { pages?: Record<string, { pageid: number; title: string; imageinfo?: { thumburl?: string; url: string; descriptionurl: string; width: number; height: number; mime: string; extmetadata?: Record<string, { value: string }> }[] }> } };
  const data = await getJson<R>(url);
  return Object.values(data.query?.pages || {})
    .map((p) => {
      const ii = p.imageinfo?.[0];
      if (!ii || !/image\/(jpeg|png|webp)/.test(ii.mime)) return null;
      const md = ii.extmetadata || {};
      return {
        id: `wm-${p.pageid}`,
        type: "image" as const,
        url: ii.thumburl || ii.url,
        thumb: (ii.thumburl || ii.url).replace(/\/\d+px-/, "/400px-"),
        width: ii.width,
        height: ii.height,
        credit: stripHtml(md.Artist?.value) || "Wikimedia Commons",
        source: "Wikimedia Commons",
        pageUrl: ii.descriptionurl,
        license: stripHtml(md.LicenseShortName?.value) || undefined,
      };
    })
    .filter(Boolean) as MediaResult[];
}

export async function searchOpenverse(q: string, limit = 12): Promise<MediaResult[]> {
  type R = { results: { id: string; url: string; thumbnail?: string; creator?: string; license: string; license_version?: string; foreign_landing_url?: string; width?: number; height?: number; provider?: string }[] };
  const data = await getJson<R>(`https://api.openverse.org/v1/images/?${new URLSearchParams({ q, page_size: String(limit), license_type: "commercial,modification" })}`);
  return data.results.map((r) => ({
    id: `ov-${r.id}`,
    type: "image" as const,
    url: r.url,
    thumb: r.thumbnail || r.url,
    width: r.width,
    height: r.height,
    credit: r.creator || r.provider || "Openverse",
    source: "Openverse",
    pageUrl: r.foreign_landing_url,
    license: `${r.license.toUpperCase()} ${r.license_version || ""}`.trim(),
  }));
}

export async function searchPexels(q: string, kind: "image" | "video", orientation: "landscape" | "portrait", limit = 12): Promise<MediaResult[]> {
  const key = getKey("PEXELS_API_KEY");
  if (!key) return [];
  if (kind === "video") {
    type R = { videos: { id: number; url: string; image: string; width: number; height: number; user: { name: string }; video_files: { link: string; width: number; height: number; file_type: string; quality: string }[] }[] };
    const data = await getJson<R>(`https://api.pexels.com/videos/search?${new URLSearchParams({ query: q, per_page: String(limit), orientation })}`, { Authorization: key });
    return data.videos.map((v) => {
      const files = v.video_files.filter((f) => f.file_type === "video/mp4").sort((a, b) => Math.abs((a.width || 0) - 1920) - Math.abs((b.width || 0) - 1920));
      return { id: `px-v${v.id}`, type: "video" as const, url: files[0]?.link || "", thumb: v.image, width: v.width, height: v.height, credit: v.user.name, source: "Pexels", pageUrl: v.url, license: "Pexels License" };
    }).filter((r) => r.url);
  }
  type R = { photos: { id: number; url: string; width: number; height: number; photographer: string; src: { large2x: string; medium: string } }[] };
  const data = await getJson<R>(`https://api.pexels.com/v1/search?${new URLSearchParams({ query: q, per_page: String(limit), orientation })}`, { Authorization: key });
  return data.photos.map((p) => ({ id: `px-${p.id}`, type: "image" as const, url: p.src.large2x, thumb: p.src.medium, width: p.width, height: p.height, credit: p.photographer, source: "Pexels", pageUrl: p.url, license: "Pexels License" }));
}

export async function searchPixabay(q: string, kind: "image" | "video", orientation: "landscape" | "portrait", limit = 12): Promise<MediaResult[]> {
  const key = getKey("PIXABAY_API_KEY");
  if (!key) return [];
  if (kind === "video") {
    type R = { hits: { id: number; pageURL: string; user: string; videos: Record<string, { url: string; width: number; height: number; thumbnail?: string }> }[] };
    const data = await getJson<R>(`https://pixabay.com/api/videos/?${new URLSearchParams({ key, q, per_page: String(Math.max(3, limit)), safesearch: "true" })}`);
    return data.hits.map((h) => {
      const v = h.videos.large?.url ? h.videos.large : h.videos.medium;
      return { id: `pb-v${h.id}`, type: "video" as const, url: v?.url || "", thumb: v?.thumbnail || h.videos.tiny?.thumbnail || "", width: v?.width, height: v?.height, credit: h.user, source: "Pixabay", pageUrl: h.pageURL, license: "Pixabay Content License" };
    }).filter((r) => r.url);
  }
  type R = { hits: { id: number; pageURL: string; user: string; largeImageURL: string; webformatURL: string; imageWidth: number; imageHeight: number }[] };
  const data = await getJson<R>(`https://pixabay.com/api/?${new URLSearchParams({ key, q, per_page: String(Math.max(3, limit)), safesearch: "true", image_type: "photo", orientation: orientation === "portrait" ? "vertical" : "horizontal" })}`);
  return data.hits.map((h) => ({ id: `pb-${h.id}`, type: "image" as const, url: h.largeImageURL, thumb: h.webformatURL, width: h.imageWidth, height: h.imageHeight, credit: h.user, source: "Pixabay", pageUrl: h.pageURL, license: "Pixabay Content License" }));
}

export async function searchMedia(q: string, opts: { source?: MediaSource | "all"; kind?: "image" | "video"; aspect?: "16:9" | "9:16" } = {}): Promise<{ results: MediaResult[]; errors: string[] }> {
  const kind = opts.kind || "image";
  const orientation = opts.aspect === "9:16" ? "portrait" : "landscape";
  const src = opts.source || "all";
  const jobs: [string, Promise<MediaResult[]>][] = [];
  if (src === "all" || src === "pexels") jobs.push(["Pexels", searchPexels(q, kind, orientation)]);
  if (src === "all" || src === "pixabay") jobs.push(["Pixabay", searchPixabay(q, kind, orientation)]);
  if (kind === "image" && (src === "all" || src === "wikimedia")) jobs.push(["Wikimedia", searchWikimedia(q)]);
  if (kind === "image" && (src === "all" || src === "openverse")) jobs.push(["Openverse", searchOpenverse(q)]);
  const settled = await Promise.allSettled(jobs.map((j) => j[1]));
  const results: MediaResult[] = [];
  const errors: string[] = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") results.push(...r.value);
    else errors.push(`${jobs[i][0]}: ${(r.reason as Error).message}`);
  });
  return { results, errors };
}

const EXT: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "video/mp4": ".mp4", "audio/mpeg": ".mp3", "audio/wav": ".wav", "audio/x-wav": ".wav" };

/** Download a remote file into episodes/<id>/<sub>/ and return its /api/files URL. */
export async function downloadToProject(projectId: string, url: string, sub: string, baseName: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const type = (res.headers.get("content-type") || "").split(";")[0].trim();
  const urlExt = path.extname(new URL(url).pathname).toLowerCase();
  const ext = EXT[type] || (urlExt && urlExt.length <= 5 ? urlExt : ".bin");
  const dir = ensureDir(path.join(projectDir(projectId), sub));
  const file = path.join(dir, `${baseName.replace(/[^a-zA-Z0-9_-]/g, "")}${ext}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return fileUrl(file);
}

export function preferredKinds(style: StyleProfile): ("video" | "image")[] {
  if (style.archetype === "archival") return ["image"];
  if (style.archetype === "viral-short" || style.archetype === "modern-travel") return ["video", "image"];
  return ["image", "video"];
}

/** Find + download a matching visual for one scene. Returns undefined if nothing found. */
export async function autoFetchVisual(projectId: string, scene: Scene, style: StyleProfile, used: Set<string>): Promise<SceneMedia | undefined> {
  const queries = [scene.keywords.slice(0, 2).join(" "), scene.keywords[0], scene.chapter].filter(Boolean) as string[];
  const hasStock = !!(getKey("PEXELS_API_KEY") || getKey("PIXABAY_API_KEY"));
  for (const q of queries) {
    for (const kind of preferredKinds(style)) {
      if (kind === "video" && !hasStock) continue;
      let sources: (MediaSource | "all")[];
      if (style.archetype === "archival") sources = ["wikimedia", "openverse", "pexels", "pixabay"];
      else sources = hasStock ? ["pexels", "pixabay", "wikimedia", "openverse"] : ["openverse", "wikimedia"];
      for (const source of sources) {
        try {
          const { results } = await searchMedia(q, { source, kind, aspect: style.aspect });
          const pick = results.find((r) => !used.has(r.id));
          if (!pick) continue;
          used.add(pick.id);
          const src = await downloadToProject(projectId, pick.url, "media", `${scene.id}-${pick.id}`);
          return { type: pick.type, src, thumb: pick.type === "image" ? src : pick.thumb, credit: pick.credit, source: pick.source, pageUrl: pick.pageUrl, license: pick.license };
        } catch {
          /* try next source */
        }
      }
    }
  }
  return undefined;
}
