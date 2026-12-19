import fs from "node:fs";
import { ENV_FILE } from "./paths";

export const KNOWN_KEYS = [
  { key: "PEXELS_API_KEY", label: "Pexels API key", help: "Free stock photos & videos: https://www.pexels.com/api/" },
  { key: "PIXABAY_API_KEY", label: "Pixabay API key", help: "Free stock photos & videos: https://pixabay.com/api/docs/" },
  { key: "MAPBOX_ACCESS_TOKEN", label: "Mapbox access token", help: "Real map backgrounds for routes: https://account.mapbox.com/" },
  { key: "JAMENDO_CLIENT_ID", label: "Jamendo client ID", help: "Copyright-free music search: https://devportal.jamendo.com/" },
  { key: "FAL_KEY", label: "fal.ai key", help: "Optional AI video clips / TTS (costs credits): https://fal.ai/dashboard/keys" },
  { key: "OPENAI_API_KEY", label: "OpenAI API key", help: "Optional OpenAI TTS voices" },
  { key: "ANTHROPIC_API_KEY", label: "Anthropic API key", help: "Optional: smarter YouTube titles & descriptions with Claude" },
  { key: "ELEVENLABS_API_KEY", label: "ElevenLabs API key", help: "Optional premium voices" },
] as const;

export type KnownKey = (typeof KNOWN_KEYS)[number]["key"];

function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

export function readEnvFile(): Record<string, string> {
  try {
    return parseEnv(fs.readFileSync(ENV_FILE, "utf8"));
  } catch {
    return {};
  }
}

/** Read a key fresh from .env.local first (so Settings changes apply without restart), then process.env. */
export function getKey(key: KnownKey | string): string | undefined {
  const v = readEnvFile()[key] ?? process.env[key];
  return v && v.trim() ? v.trim() : undefined;
}

export function writeKeys(updates: Record<string, string>): void {
  const current = readEnvFile();
  for (const [k, v] of Object.entries(updates)) {
    if (!/^[A-Z0-9_]+$/.test(k)) continue;
    current[k] = String(v ?? "").replace(/[\r\n]/g, "").trim();
  }
  const body =
    "# Universal Video Tool settings (written by the Settings tab)\n" +
    Object.entries(current)
      .map(([k, v]) => `${k}=${v}`)
      .join("\n") +
    "\n";
  fs.writeFileSync(ENV_FILE, body, "utf8");
  for (const [k, v] of Object.entries(current)) process.env[k] = v;
}
