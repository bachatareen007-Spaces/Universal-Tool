import { getKey } from "./env";

export interface MusicResult {
  id: string;
  title: string;
  artist: string;
  url: string;
  duration: number;
  license: string;
  pageUrl: string;
}

export async function searchJamendo(q: string): Promise<MusicResult[]> {
  const id = getKey("JAMENDO_CLIENT_ID");
  if (!id) throw new Error("Add a free JAMENDO_CLIENT_ID in Settings to search Jamendo.");
  const url = `https://api.jamendo.com/v3.0/tracks/?${new URLSearchParams({ client_id: id, format: "json", limit: "20", search: q, audioformat: "mp32", include: "licenses", order: "popularity_total" })}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const j = (await r.json()) as { headers?: { status: string; error_message?: string }; results?: { id: string; name: string; artist_name: string; audio: string; duration: number; license_ccurl: string; shareurl: string; audiodownload_allowed?: boolean }[] };
  if (j.headers?.status !== "success") throw new Error(j.headers?.error_message || "Jamendo error");
  return (j.results || [])
    .filter((t) => t.audio)
    .map((t) => ({
      id: `jam-${t.id}`,
      title: t.name,
      artist: t.artist_name,
      url: t.audio,
      duration: t.duration,
      license: t.license_ccurl.replace(/^https?:\/\/creativecommons.org\/licenses\//, "CC ").replace(/\/$/, "").replace(/\//g, " ").toUpperCase(),
      pageUrl: t.shareurl,
    }));
}
