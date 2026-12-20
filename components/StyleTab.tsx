"use client";

import { useRef, useState } from "react";
import type { AnalyzeStats } from "@/lib/analyze";
import { cleanScript, estimateSeconds, wordCount } from "@/lib/script";
import { ARCHETYPES, STYLE_PRESETS, defaultTrackFor, BUILTIN_TRACKS } from "@/lib/styles";
import type { Archetype, StyleProfile } from "@/lib/types";
import type { StudioCtx } from "./Studio";

const PRESET_ICONS: Record<Archetype, string> = {
  "stick-figure": "🧍",
  archival: "📜",
  "modern-travel": "🌍",
  "viral-short": "⚡",
};

export default function StyleTab({ ctx }: { ctx: StudioCtx }) {
  const { project, update, notify, busy, build } = ctx;
  const style = project.style;
  const [url, setUrl] = useState(style.referenceUrl || "");
  const [showPaste, setShowPaste] = useState(false);
  const [pasted, setPasted] = useState("");
  const [notes, setNotes] = useState("");
  const [duration, setDuration] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [stats, setStats] = useState<AnalyzeStats | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);

  const setStyle = (s: Partial<StyleProfile>) => update((p) => ({ ...p, style: { ...p.style, ...s } }));

  const applyStyle = (s: StyleProfile) =>
    update((p) => {
      const keepMusic = p.music && !p.music.id.startsWith("builtin-");
      const t = defaultTrackFor(s.archetype);
      return {
        ...p,
        style: s,
        music: keepMusic ? p.music : { id: t.id, title: t.title, src: t.src, credit: "Universal Video Tool (procedural, royalty-free)", license: "CC0" },
      };
    });

  const analyze = async (usePaste: boolean) => {
    setAnalyzing(true);
    try {
      const body = usePaste
        ? { transcript: pasted, notes, durationSec: duration ? parseDuration(duration) : undefined, url: url || undefined }
        : { url };
      const res = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = (await res.json()) as { style?: StyleProfile; stats?: AnalyzeStats; error?: string; warnings?: string[]; info?: { title?: string; hasTranscript?: boolean } | null };
      j.warnings?.forEach((w) => notify(w, "warn"));
      if (!res.ok || !j.style) {
        setShowPaste(true);
        throw new Error(j.error || "Analysis failed");
      }
      applyStyle(j.style);
      setStats(j.stats || null);
      if (j.info && !j.info.hasTranscript) setShowPaste(true);
      notify(`Detected style: ${j.style.name}${j.info?.title ? ` from “${j.info.title}”` : ""}`);
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      setAnalyzing(false);
    }
  };

  const insert = (text: string) => {
    const el = ta.current;
    const s = project.script;
    const pos = el ? el.selectionStart : s.length;
    const before = s.slice(0, pos);
    const needsNl = before && !before.endsWith("\n") ? "\n" : "";
    const next = `${before}${needsNl}${text}\n${s.slice(pos)}`;
    update((p) => ({ ...p, script: next }));
    setTimeout(() => {
      el?.focus();
      const c = pos + needsNl.length + text.length + 1;
      el?.setSelectionRange(c, c);
    }, 0);
  };

  const words = wordCount(project.script.replace(/\[[^\]]*\]/g, ""));
  const estSec = Math.round(estimateSeconds(project.script, style.wpm * project.voice.rate));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      {/* LEFT: style */}
      <section className="flex flex-col gap-4">
        <div className="card p-4">
          <div className="label mb-2">Reference YouTube video</div>
          <div className="flex gap-2">
            <input className="input" placeholder="https://www.youtube.com/watch?v=…  or  /shorts/…" value={url} onChange={(e) => setUrl(e.target.value)} />
            <button className="btn-primary whitespace-nowrap" disabled={!url.trim() || analyzing} onClick={() => analyze(false)}>
              {analyzing ? "Analyzing…" : "🔍 Analyze Video Style"}
            </button>
          </div>
          <button className="mt-3 text-sm text-brand2 hover:underline" onClick={() => setShowPaste((v) => !v)}>
            {showPaste ? "▾" : "▸"} Or paste reference transcript / style notes
          </button>
          {showPaste && (
            <div className="mt-3 flex flex-col gap-2">
              <textarea className="input h-32 font-mono text-xs" placeholder="Paste the reference video's transcript here (YouTube: … → Show transcript → copy)" value={pasted} onChange={(e) => setPasted(e.target.value)} />
              <div className="flex gap-2">
                <input className="input" placeholder="Style notes, e.g. 'black and white archive footage, slow, maps'" value={notes} onChange={(e) => setNotes(e.target.value)} />
                <input className="input !w-36" placeholder="Length 12:30" value={duration} onChange={(e) => setDuration(e.target.value)} />
              </div>
              <button className="btn-ghost self-start" disabled={(!pasted.trim() && !notes.trim()) || analyzing} onClick={() => analyze(true)}>
                Analyze pasted reference
              </button>
            </div>
          )}
          <div className="label mb-2 mt-4">Or one-click style preset</div>
          <div className="grid grid-cols-2 gap-2">
            {ARCHETYPES.map((a) => (
              <button
                key={a}
                onClick={() => {
                  applyStyle({ ...STYLE_PRESETS[a] });
                  setStats(null);
                }}
                className={`rounded-lg border px-3 py-3 text-left text-sm transition ${style.archetype === a ? "border-brand bg-brand/15" : "border-line bg-panel2 hover:border-slate-500"}`}
              >
                <div className="font-semibold">
                  {PRESET_ICONS[a]} {STYLE_PRESETS[a].name}
                </div>
                <div className="text-xs text-slate-400">
                  {STYLE_PRESETS[a].aspect} · {STYLE_PRESETS[a].wpm} wpm · {STYLE_PRESETS[a].avgCutSeconds}s cuts
                </div>
              </button>
            ))}
          </div>
        </div>

        {stats && (
          <div className="card p-4 text-sm">
            <div className="label mb-2">Analysis</div>
            <div className="grid grid-cols-3 gap-2">
              <Stat k="Words / min" v={String(stats.wpm)} />
              <Stat k="Avg cut" v={`${stats.avgCutSeconds}s${stats.estimated ? "*" : ""}`} />
              <Stat k="Length" v={`${Math.floor(stats.durationSec / 60)}:${String(stats.durationSec % 60).padStart(2, "0")}`} />
              <Stat k="Sentence" v={`${stats.avgSentenceWords} words`} />
              <Stat k="Questions" v={`${Math.round(stats.questionRate * 100)}%`} />
              <Stat k="Years" v={String(stats.yearMentions)} />
            </div>
            <div className="mt-3 text-slate-300">
              <b>Hook:</b> {stats.hookPattern}
            </div>
            {stats.hook && <div className="mt-1 italic text-slate-400">“{stats.hook}”</div>}
            {stats.topTerms.length > 0 && <div className="mt-2 text-xs text-slate-500">Top terms: {stats.topTerms.join(", ")}</div>}
            {stats.estimated && <div className="mt-2 text-xs text-slate-500">* estimated: no exact length was available.</div>}
          </div>
        )}

        <div className="card p-4">
          <div className="label mb-3">Style details · {style.name}</div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Field label="Visual mode">
              <select className="input" value={style.visualMode} onChange={(e) => setStyle({ visualMode: e.target.value as StyleProfile["visualMode"] })}>
                <option value="documentary">Documentary (photos & clips)</option>
                <option value="stick">Stick-figure & diagrams</option>
              </select>
            </Field>
            <Field label="Format">
              <select className="input" value={style.aspect} onChange={(e) => setStyle({ aspect: e.target.value as StyleProfile["aspect"] })}>
                <option value="16:9">16:9 Landscape (1920×1080)</option>
                <option value="9:16">9:16 Vertical Short (1080×1920)</option>
              </select>
            </Field>
            <Field label={`Pace: ${style.wpm} wpm`}>
              <input type="range" min={110} max={230} value={style.wpm} onChange={(e) => setStyle({ wpm: +e.target.value })} className="w-full accent-brand" />
            </Field>
            <Field label={`Cut every ${style.avgCutSeconds}s`}>
              <input type="range" min={1.2} max={9} step={0.1} value={style.avgCutSeconds} onChange={(e) => setStyle({ avgCutSeconds: +e.target.value })} className="w-full accent-brand" />
            </Field>
            <Field label="Captions">
              <select className="input" value={style.captionStyle} onChange={(e) => setStyle({ captionStyle: e.target.value as StyleProfile["captionStyle"] })}>
                <option value="kinetic">Kinetic word-by-word</option>
                <option value="subtitle">Subtitles</option>
                <option value="none">None</option>
              </select>
            </Field>
            <Field label="Color grade">
              <select className="input" value={style.grade} onChange={(e) => setStyle({ grade: e.target.value as StyleProfile["grade"] })}>
                <option value="none">Natural</option>
                <option value="monochrome">Vintage Monochrome / Archival</option>
                <option value="warm">Warm film</option>
                <option value="teal">Teal & orange</option>
              </select>
            </Field>
            <Field label="Heading font">
              <select className="input" value={style.headingFont} onChange={(e) => setStyle({ headingFont: e.target.value as StyleProfile["headingFont"] })}>
                <option value="slab">Slab serif</option>
                <option value="sans">Clean sans</option>
                <option value="impact">Bold impact</option>
              </select>
            </Field>
            <Field label="Accent / background">
              <div className="flex gap-2">
                <input type="color" value={style.accent} onChange={(e) => setStyle({ accent: e.target.value })} className="h-9 w-full rounded bg-transparent" />
                <input type="color" value={style.background} onChange={(e) => setStyle({ background: e.target.value })} className="h-9 w-full rounded bg-transparent" />
              </div>
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-300">
            <Check label="Year badges" v={style.showYearBadges} on={(v) => setStyle({ showYearBadges: v })} />
            <Check label="Ken Burns motion" v={style.kenBurns} on={(v) => setStyle({ kenBurns: v })} />
            <Check label="Film grain" v={style.filmGrain} on={(v) => setStyle({ filmGrain: v })} />
          </div>
        </div>
      </section>

      {/* RIGHT: script */}
      <section className="card flex flex-col p-4">
        <div className="mb-2 flex items-center justify-between">
          <div className="label">Your script</div>
          <div className="text-xs text-slate-500">
            {words} words · ≈ {Math.floor(estSec / 60)}:{String(estSec % 60).padStart(2, "0")} narration
          </div>
        </div>
        <div className="mb-2 flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={() => update((p) => ({ ...p, script: cleanScript(p.script) }))} disabled={!project.script.trim()}>
            🧹 Clean Pasted Script
          </button>
          <button className="btn-ghost" onClick={() => insert("[map: London 51.507 -0.128, Paris 48.857 2.352]")}>
            🗺 Insert Map Route
          </button>
          <button className="btn-ghost" onClick={() => insert("\n# New Chapter\n")}>
            # Chapter
          </button>
          <button className="btn-ghost" onClick={() => insert('> "A memorable quote." — Who said it')}>
            ❝ Quote
          </button>
          <button className="btn-ghost" onClick={() => insert("[year: 1914]")}>
            📅 Year
          </button>
          <button className="btn-ghost" onClick={() => insert("[diagram: auto]")} title="Force a diagram for the next paragraph">
            📊 Diagram
          </button>
        </div>
        <textarea
          ref={ta}
          className="input min-h-[460px] flex-1 font-mono text-[13px] leading-relaxed"
          placeholder={`Paste your script here. Messy scripts are fine: click "Clean Pasted Script".\n\n# Chapter title\nNarration paragraph...\n\n[map: Cairo 30.04 31.23, Rome 41.9 12.49]\n> "Quote text" — Author`}
          value={project.script}
          onChange={(e) => update((p) => ({ ...p, script: e.target.value }))}
        />
        <div className="mt-2 text-xs text-slate-500">
          Tips: <code># Title</code> makes a chapter card · <code>[map: A lat lon, B lat lon]</code> animates a route · <code>&gt; quote — author</code> makes a quote card ·{" "}
          <code>[stick: happy wave]</code> controls the stick figure · <code>[media: search words]</code> picks the visual search.
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button className="btn-big" disabled={!!busy || !project.script.trim()} onClick={build}>
            ⚡ 1-Click Build, Fetch Visuals & Preview →
          </button>
          <span className="text-xs text-slate-500">
            Music: {project.music?.title || BUILTIN_TRACKS[0].title} · Voice: {project.voice.voice}
          </span>
        </div>
      </section>
    </div>
  );
}

function parseDuration(s: string): number | undefined {
  const parts = s.trim().split(":").map(Number);
  if (parts.some(isNaN)) return undefined;
  return parts.reduce((a, b) => a * 60 + b, 0);
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg bg-panel2 px-3 py-2">
      <div className="text-[11px] text-slate-500">{k}</div>
      <div className="font-semibold">{v}</div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-slate-400">{label}</span>
      {children}
    </label>
  );
}

export function Check({ label, v, on }: { label: string; v: boolean; on: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} className="accent-brand" />
      {label}
    </label>
  );
}
