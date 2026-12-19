import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import type { VoiceSettings, WordTiming } from "../types";
import { getKey } from "./env";
import { ensureDir, fileUrl, projectDir } from "./paths";

export interface TtsResult {
  src: string;
  durationSec: number;
  words?: WordTiming[];
  provider: string;
}

/* ---------------- MP3 duration (frame walk, works for CBR + VBR) ---------------- */

const BITRATES: Record<string, number[]> = {
  "1-1": [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
  "1-2": [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
  "1-3": [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  "2-1": [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
  "2-2": [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const RATES: Record<number, number[]> = { 1: [44100, 48000, 32000], 2: [22050, 24000, 16000], 2.5: [11025, 12000, 8000] };

export function mp3Duration(buf: Buffer): number {
  let i = 0;
  if (buf.slice(0, 3).toString() === "ID3") {
    const size = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
    i = 10 + size;
  }
  let secs = 0;
  let frames = 0;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) {
      i++;
      continue;
    }
    const verBits = (buf[i + 1] >> 3) & 3;
    const layerBits = (buf[i + 1] >> 1) & 3;
    const brIdx = (buf[i + 2] >> 4) & 15;
    const srIdx = (buf[i + 2] >> 2) & 3;
    const pad = (buf[i + 2] >> 1) & 1;
    if (verBits === 1 || layerBits === 0 || brIdx === 0 || brIdx === 15 || srIdx === 3) {
      i++;
      continue;
    }
    const ver = verBits === 3 ? 1 : verBits === 2 ? 2 : 2.5;
    const layer = 4 - layerBits;
    const key = ver === 1 ? `1-${layer}` : layer === 1 ? "2-1" : "2-2";
    const br = BITRATES[key][brIdx] * 1000;
    const sr = RATES[ver][srIdx];
    const samples = layer === 1 ? 384 : layer === 3 && ver !== 1 ? 576 : 1152;
    const len = layer === 1 ? Math.floor(((12 * br) / sr + pad) * 4) : Math.floor((samples / 8) * br / sr + pad);
    if (len < 4) {
      i++;
      continue;
    }
    secs += samples / sr;
    frames++;
    i += len;
  }
  return frames ? secs : 0;
}

/* ---------------- Providers ---------------- */

const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

async function edgeTts(text: string, voice: string, rate: number, outFile: string): Promise<{ words: WordTiming[] }> {
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 15000, synthesisTimeoutMs: 60000 });
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "uvt-tts-"));
  try {
    const pct = Math.round((rate - 1) * 100);
    const res = await tts.toFile(tmp, escapeXml(text), { rate: `${pct >= 0 ? "+" : ""}${pct}%` });
    fs.copyFileSync(res.audioFilePath, outFile);
    const words: WordTiming[] = [];
    if (res.metadataFilePath && fs.existsSync(res.metadataFilePath)) {
      type M = { Metadata: { Type: string; Data: { Offset: number; Duration: number; text: { Text: string } } }[] };
      const raw = fs.readFileSync(res.metadataFilePath, "utf8");
      // file may be several concatenated JSON objects or one combined object
      const chunks = raw.trim().startsWith("[") ? (JSON.parse(raw) as M[]) : [JSON.parse(raw) as M];
      for (const c of chunks)
        for (const m of c.Metadata || [])
          if (m.Type === "WordBoundary") words.push({ t: m.Data.Offset / 1e7, d: m.Data.Duration / 1e7, text: m.Data.text.Text });
    }
    return { words };
  } finally {
    try {
      tts.close();
    } catch {}
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function openaiTts(text: string, voice: string, rate: number, outFile: string) {
  const key = getKey("OPENAI_API_KEY");
  if (!key) throw new Error("OPENAI_API_KEY is not set (Settings tab)");
  const res = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4o-mini-tts", voice: voice || "onyx", input: text, speed: rate, response_format: "mp3" }),
  });
  if (!res.ok) throw new Error(`OpenAI TTS ${res.status}: ${(await res.text()).slice(0, 200)}`);
  fs.writeFileSync(outFile, Buffer.from(await res.arrayBuffer()));
}

async function elevenTts(text: string, voice: string, outFile: string) {
  const key = getKey("ELEVENLABS_API_KEY");
  if (!key) throw new Error("ELEVENLABS_API_KEY is not set (Settings tab)");
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice || "JBFqnCBsd6RMkjVDRZzb")}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({ text, model_id: "eleven_multilingual_v2" }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 200)}`);
  fs.writeFileSync(outFile, Buffer.from(await res.arrayBuffer()));
}

async function falTts(text: string, voice: string, outFile: string) {
  const { falRun } = await import("./fal");
  const out = await falRun<{ audio?: { url: string } }>("fal-ai/kokoro/american-english", { prompt: text, voice: voice || "am_michael" });
  if (!out.audio?.url) throw new Error("fal.ai returned no audio");
  const res = await fetch(out.audio.url);
  fs.writeFileSync(outFile, Buffer.from(await res.arrayBuffer()));
}

export async function synthesize(projectId: string, sceneId: string, text: string, voice: VoiceSettings): Promise<TtsResult> {
  const dir = ensureDir(path.join(projectDir(projectId), "audio"));
  const stamp = Date.now().toString(36);
  const outFile = path.join(dir, `${sceneId}-${stamp}.mp3`);
  // remove older takes of this scene
  for (const f of fs.readdirSync(dir)) if (f.startsWith(`${sceneId}-`)) fs.rmSync(path.join(dir, f), { force: true });

  let words: WordTiming[] | undefined;
  switch (voice.provider) {
    case "openai":
      await openaiTts(text, voice.voice, voice.rate, outFile);
      break;
    case "elevenlabs":
      await elevenTts(text, voice.voice, outFile);
      break;
    case "fal":
      await falTts(text, voice.voice, outFile);
      break;
    default:
      words = (await edgeTts(text, voice.voice, voice.rate, outFile)).words;
  }
  const durationSec = mp3Duration(fs.readFileSync(outFile));
  if (!durationSec) throw new Error("Voice file was empty");
  return { src: fileUrl(outFile), durationSec, words: words && words.length ? words : undefined, provider: voice.provider };
}
