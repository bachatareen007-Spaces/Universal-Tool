// Generates the built-in royalty-free music library and SFX as WAV files.
// Everything is synthesised from math here, so the output is 100% original and free to use (CC0).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SR = 22050;
const musicDir = path.join(root, "public", "music");
const sfxDir = path.join(root, "public", "sfx");
fs.mkdirSync(musicDir, { recursive: true });
fs.mkdirSync(sfxDir, { recursive: true });

const force = process.argv.includes("--force");

function writeWav(file, data) {
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? 0.85 / peak : 1;
  const buf = Buffer.alloc(44 + data.length * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + data.length * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(data.length * 2, 40);
  for (let i = 0; i < data.length; i++) buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(data[i] * gain * 32767))), 44 + i * 2);
  fs.writeFileSync(file, buf);
}

const midi = (n) => 440 * 2 ** ((n - 69) / 12);
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;

function lowpass(data, cutoff) {
  const rc = 1 / (2 * Math.PI * cutoff);
  const a = 1 / SR / (rc + 1 / SR);
  let y = 0;
  for (let i = 0; i < data.length; i++) data[i] = y = y + a * (data[i] - y);
  return data;
}

function pad(out, start, dur, notes, amp, bright = 0.3) {
  const s0 = Math.floor(start * SR), n = Math.floor(dur * SR);
  for (const note of notes) {
    const f = midi(note);
    for (let i = 0; i < n && s0 + i < out.length; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 1.5) * Math.min(1, (dur - t) / 1.5);
      const v =
        Math.sin(2 * Math.PI * f * t) +
        0.5 * Math.sin(2 * Math.PI * f * 1.003 * t + 1) +
        bright * Math.sin(2 * Math.PI * f * 2 * t) +
        0.15 * Math.sin(2 * Math.PI * f * 0.5 * t);
      out[s0 + i] += v * env * amp * (0.85 + 0.15 * Math.sin(2 * Math.PI * 0.2 * t));
    }
  }
}

function pluck(out, start, note, amp, decay = 2.5, len = 1.2) {
  const s0 = Math.floor(start * SR), n = Math.floor(len * SR), f = midi(note);
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / SR;
    out[s0 + i] += (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)) * Math.exp(-t * decay) * amp * Math.min(1, t * 400);
  }
}

function kick(out, start, amp = 1) {
  const s0 = Math.floor(start * SR);
  for (let i = 0; i < SR * 0.4 && s0 + i < out.length; i++) {
    const t = i / SR;
    const f = 50 + 90 * Math.exp(-t * 25);
    out[s0 + i] += Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 7) * amp;
  }
}

function boom(out, start, amp = 1) {
  const s0 = Math.floor(start * SR);
  for (let i = 0; i < SR * 2.5 && s0 + i < out.length; i++) {
    const t = i / SR;
    out[s0 + i] += (Math.sin(2 * Math.PI * (40 + 30 * Math.exp(-t * 6)) * t) * 0.9 + rnd() * 0.15 * Math.exp(-t * 12)) * Math.exp(-t * 1.6) * amp;
  }
}

function hat(out, start, amp = 0.2) {
  const s0 = Math.floor(start * SR);
  let prev = 0;
  for (let i = 0; i < SR * 0.06 && s0 + i < out.length; i++) {
    const r = rnd();
    const hp = r - prev;
    prev = r;
    out[s0 + i] += hp * Math.exp(-(i / SR) * 60) * amp;
  }
}

function seamless(data, fade = 0.5) {
  // crossfade tail into head so `loop` is click-free
  const n = Math.floor(fade * SR);
  for (let i = 0; i < n; i++) {
    const a = i / n;
    data[i] = data[i] * a + data[data.length - n + i] * (1 - a);
  }
  return data.subarray(0, data.length - n);
}

const tracks = {
  ambient() {
    const L = 64, out = new Float32Array((L + 0.5) * SR);
    const chords = [[48, 55, 59, 64], [45, 52, 55, 60], [41, 48, 52, 57], [43, 50, 55, 59]];
    for (let k = 0; k < 8; k++) pad(out, k * 8, 8.8, chords[k % 4], 0.08, 0.2);
    for (let k = 0; k < 32; k++) pluck(out, k * 2 + 1, chords[Math.floor(k / 4) % 4][k % 4] + 24, 0.05, 1.2, 3);
    return seamless(lowpass(out, 2200));
  },
  cinematic() {
    const L = 64, out = new Float32Array((L + 0.5) * SR);
    const chords = [[38, 50, 53, 57], [34, 46, 50, 53], [41, 48, 53, 57], [36, 48, 52, 55]];
    for (let k = 0; k < 8; k++) pad(out, k * 8, 8.8, chords[k % 4], 0.09, 0.45);
    for (let k = 0; k < 16; k++) boom(out, k * 4, k % 2 ? 0.35 : 0.6);
    for (let k = 0; k < 128; k++) pluck(out, k * 0.5, chords[Math.floor(k / 16) % 4][1] + (k % 2 ? 12 : 7), 0.035, 4, 0.6);
    return seamless(lowpass(out, 3000));
  },
  tension() {
    const L = 64, out = new Float32Array((L + 0.5) * SR);
    pad(out, 0, L + 0.5, [26, 38, 39], 0.1, 0.1);
    const beat = 60 / 110;
    for (let k = 0; k * beat * 0.5 < L; k++) pluck(out, k * beat * 0.5, (k % 8 === 7 ? 51 : 50) - (Math.floor(k / 32) % 2) * 2, 0.05, 9, 0.3);
    for (let k = 0; k * beat < L; k++) if (k % 2 === 0) { kick(out, k * beat, 0.35); kick(out, k * beat + 0.18, 0.2); }
    return seamless(lowpass(out, 1800));
  },
  upbeat() {
    const L = 64, out = new Float32Array((L + 0.5) * SR);
    const beat = 0.5; // 120 bpm
    const chords = [[60, 64, 67, 72], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65]];
    for (let k = 0; k * beat < L; k++) {
      kick(out, k * beat, 0.7);
      hat(out, k * beat + beat / 2, 0.25);
      const c = chords[Math.floor(k / 8) % 4];
      pluck(out, k * beat, c[k % 4], 0.08, 6, 0.5);
      pluck(out, k * beat + beat / 2, c[(k + 2) % 4] + 12, 0.04, 8, 0.4);
      if (k % 2 === 0) pluck(out, k * beat, c[0] - 24, 0.18, 3, 0.6);
    }
    for (let k = 0; k < 8; k++) pad(out, k * 8, 8.8, chords[k % 4].map((n) => n - 12), 0.035, 0.3);
    return seamless(lowpass(out, 5000));
  },
};

for (const [name, fn] of Object.entries(tracks)) {
  const file = path.join(musicDir, `${name}.wav`);
  if (!force && fs.existsSync(file)) continue;
  writeWav(file, fn());
  console.log(`[music] generated ${path.relative(root, file)}`);
}

// SFX
const whooshFile = path.join(sfxDir, "whoosh.wav");
if (force || !fs.existsSync(whooshFile)) {
  const n = Math.floor(1.2 * SR), out = new Float32Array(n);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const cutoff = 300 + 4000 * Math.sin(Math.PI * t) ** 2;
    const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
    y += a * (rnd() - y);
    out[i] = y * Math.sin(Math.PI * t) ** 1.5;
  }
  writeWav(whooshFile, out);
  console.log("[music] generated public/sfx/whoosh.wav");
}

// Fonts: copy the bundled open-source (OFL) fonts so preview + render work fully offline.
const fontDir = path.join(root, "public", "fonts");
fs.mkdirSync(fontDir, { recursive: true });
const FONT_FILES = [
  ["roboto-slab", "roboto-slab-latin-400-normal.woff2"],
  ["roboto-slab", "roboto-slab-latin-700-normal.woff2"],
  ["roboto-slab", "roboto-slab-latin-800-normal.woff2"],
  ["inter", "inter-latin-400-normal.woff2"],
  ["inter", "inter-latin-600-normal.woff2"],
  ["inter", "inter-latin-800-normal.woff2"],
  ["anton", "anton-latin-400-normal.woff2"],
  ["patrick-hand", "patrick-hand-latin-400-normal.woff2"],
];
for (const [pkg, file] of FONT_FILES) {
  const src = path.join(root, "node_modules", "@fontsource", pkg, "files", file);
  const dst = path.join(fontDir, file);
  if (fs.existsSync(src) && (force || !fs.existsSync(dst))) fs.copyFileSync(src, dst);
}
