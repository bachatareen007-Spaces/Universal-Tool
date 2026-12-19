import type { YouTubePack } from "../types";
import { getKey } from "./env";

/** Optional: polish the YouTube pack with Claude or OpenAI if a key is configured. Falls back silently. */
export async function polishYouTubePack(pack: YouTubePack, narration: string, styleName: string): Promise<YouTubePack> {
  const prompt = `You write YouTube metadata. Video style: ${styleName}.
Narration (truncated): """${narration.slice(0, 6000)}"""
Draft title: ${pack.title}
Return ONLY JSON: {"title": string (max 90 chars, curiosity-driven, no clickbait lies), "hook": string (2 sentence description opening), "tags": string[] (15 short tags)}`;
  try {
    let text = "";
    const anthropic = getKey("ANTHROPIC_API_KEY");
    const openai = getKey("OPENAI_API_KEY");
    if (anthropic) {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "x-api-key": anthropic, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 800, messages: [{ role: "user", content: prompt }] }),
      });
      const j = (await r.json()) as { content?: { type: string; text?: string }[] };
      text = (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
    } else if (openai) {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${openai}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "gpt-4o-mini", messages: [{ role: "user", content: prompt }], response_format: { type: "json_object" } }),
      });
      const j = (await r.json()) as { choices?: { message: { content: string } }[] };
      text = j.choices?.[0]?.message.content || "";
    } else return pack;
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return pack;
    const out = JSON.parse(m[0]) as { title?: string; hook?: string; tags?: string[] };
    const lines = pack.description.split("\n");
    return {
      ...pack,
      title: out.title || pack.title,
      description: out.hook ? [out.hook, ...lines.slice(1)].join("\n") : pack.description,
      tags: out.tags?.length ? out.tags.slice(0, 20) : pack.tags,
    };
  } catch {
    return pack;
  }
}
