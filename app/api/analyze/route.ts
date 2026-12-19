export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { analyzeReference } from "@/lib/analyze";
import { fetchYouTube } from "@/lib/server/youtube";

export async function POST(req: Request) {
  const body = (await req.json()) as { url?: string; transcript?: string; notes?: string; durationSec?: number; isShort?: boolean };
  const warnings: string[] = [];
  let info: Awaited<ReturnType<typeof fetchYouTube>> | null = null;
  if (body.url && body.url.trim()) {
    try {
      info = await fetchYouTube(body.url);
      warnings.push(...info.warnings);
    } catch (e) {
      warnings.push(`YouTube fetch failed: ${(e as Error).message}. Use the paste box or a preset instead.`);
    }
  }
  const transcript = (body.transcript && body.transcript.trim()) || info?.transcript || "";
  if (!transcript && !info && !body.notes) {
    return Response.json({ error: "Couldn't read the video. Paste the transcript or style notes, or pick a preset.", warnings }, { status: 422 });
  }
  const result = analyzeReference({
    transcript,
    durationSec: body.durationSec || (body.transcript ? undefined : info?.durationSec),
    title: info?.title,
    description: info?.description,
    isShort: body.isShort ?? info?.isShort,
    notes: body.notes,
    url: body.url,
    segments: info?.segments,
  });
  return Response.json({ ...result, info: info ? { title: info.title, author: info.author, durationSec: info.durationSec, isShort: info.isShort, hasTranscript: !!info.transcript } : null, warnings });
}
