"use client";

import { useRef, useState } from "react";
import { extractKeywords, newId, parseMapDirective, recomputeDurations } from "@/lib/script";
import { BUILTIN_TRACKS, EDGE_VOICES, FAL_VIDEO_MODELS } from "@/lib/styles";
import type { Emotion, Gesture, Project, Scene, SceneKind } from "@/lib/types";
import { postJson, runJob } from "./api";
import MediaPicker from "./MediaPicker";
import type { StudioCtx } from "./Studio";
import { Check, Field } from "./StyleTab";

const KINDS: SceneKind[] = ["media", "stick", "diagram", "map", "quote", "chapter", "title"];
const EMOTIONS: Emotion[] = ["neutral", "happy", "sad", "angry", "surprised", "thinking", "scared"];
const GESTURES: Gesture[] = ["idle", "point", "shrug", "wave", "think", "celebrate", "facepalm"];

export default function ScenesTab({ ctx }: { ctx: StudioCtx }) {
  const { project, update, busy, voiceAll, notify, replace, setBusy } = ctx;
  const [picker, setPicker] = useState<Scene | null>(null);

  const setScene = (id: string, fn: (s: Scene) => Scene) =>
    update((p) => recomputeDurations({ ...p, scenes: p.scenes.map((s) => (s.id === id ? fn(s) : s)) }));

  const duplicate = (i: number) =>
    update((p) => {
      const copy: Scene = { ...structuredClone(p.scenes[i]), id: newId() };
      const scenes = [...p.scenes];
      scenes.splice(i + 1, 0, copy);
      return { ...p, scenes };
    });
  const remove = (i: number) => update((p) => ({ ...p, scenes: p.scenes.filter((_, j) => j !== i) }));
  const move = (i: number, d: number) =>
    update((p) => {
      const j = i + d;
      if (j < 0 || j >= p.scenes.length) return p;
      const scenes = [...p.scenes];
      [scenes[i], scenes[j]] = [scenes[j], scenes[i]];
      return { ...p, scenes };
    });
  const addScene = () =>
    update((p) => ({
      ...p,
      scenes: [...p.scenes, { id: newId(), kind: p.style.visualMode === "stick" ? "stick" : "media", text: "New narration line.", keywords: ["new"], durationInFrames: 90, stick: { emotion: "neutral", gesture: "idle", characters: 1 } }],
    }));

  const refetchVisuals = async () => {
    setBusy({ label: "Fetching visuals…", pct: 20 });
    try {
      const p = await runJob("/api/tts", { project, visuals: true }, (e) => {
        if (e.type === "progress") setBusy({ label: e.message || "", pct: e.pct });
        if (e.type === "warn" && e.message) notify(e.message, "warn");
      });
      replace(p);
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  if (!project.scenes.length) {
    return (
      <div className="card p-10 text-center text-slate-400">
        No scenes yet. Paste a script in <b>Style & Script</b> and press <b>1-Click Build</b>.
        <div className="mt-4">
          <button className="btn-ghost" onClick={addScene}>
            + Add a scene manually
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="label mr-auto">{project.scenes.length} scenes</div>
          {project.style.visualMode === "documentary" && (
            <button className="btn-ghost" disabled={!!busy} onClick={refetchVisuals}>
              🖼 Fetch missing visuals
            </button>
          )}
          <button className="btn-ghost" onClick={addScene}>
            + Add scene
          </button>
        </div>
        {project.scenes.map((s, i) => (
          <SceneCard
            key={s.id}
            scene={s}
            index={i}
            project={project}
            busy={!!busy}
            onChange={(fn) => setScene(s.id, fn)}
            onDuplicate={() => duplicate(i)}
            onDelete={() => remove(i)}
            onMove={(d) => move(i, d)}
            onSwap={() => setPicker(s)}
            onVoice={() => voiceAll([s.id])}
            notify={notify}
          />
        ))}
      </section>
      <aside className="flex flex-col gap-4 xl:sticky xl:top-32 xl:self-start">
        <VoicePanel ctx={ctx} />
        <MusicPanel ctx={ctx} />
      </aside>
      {picker && (
        <MediaPicker
          project={project}
          scene={picker}
          onClose={() => setPicker(null)}
          onPick={(media) => {
            setScene(picker.id, (s) => ({ ...s, kind: "media", media }));
            setPicker(null);
          }}
          notify={notify}
        />
      )}
    </div>
  );
}

function SceneCard(props: {
  scene: Scene;
  index: number;
  project: Project;
  busy: boolean;
  onChange: (fn: (s: Scene) => Scene) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (d: number) => void;
  onSwap: () => void;
  onVoice: () => void;
  notify: StudioCtx["notify"];
}) {
  const { scene: s, index, project, onChange, notify } = props;
  const [falBusy, setFalBusy] = useState(false);
  const secs = (s.durationInFrames / project.fps).toFixed(1);
  const stale = s.audio && s.audio.forText !== undefined && s.audio.forText !== s.text;
  const fal = s.fal || { enabled: false, model: FAL_VIDEO_MODELS[0].id, prompt: "" };

  const genFal = async () => {
    if (!confirm(`Generate an AI clip with ${fal.model}? This spends fal.ai credits.`)) return;
    setFalBusy(true);
    try {
      const j = await postJson<{ media: Scene["media"] }>("/api/fal", { projectId: project.id, sceneId: s.id, model: fal.model, prompt: fal.prompt || s.text, aspect: project.style.aspect });
      onChange((x) => ({ ...x, kind: "media", media: j.media }));
      notify("AI clip added to the scene.");
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      setFalBusy(false);
    }
  };

  return (
    <div className="card flex gap-4 p-3">
      <div className="flex w-44 shrink-0 flex-col gap-2">
        <div className="relative aspect-video overflow-hidden rounded-lg bg-panel2">
          <Thumb scene={s} />
          <div className="absolute left-1 top-1 rounded bg-black/70 px-1.5 text-[11px] font-bold">#{index + 1}</div>
          <div className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 text-[11px]">{secs}s</div>
        </div>
        <select className="input !py-1 text-xs" value={s.kind} onChange={(e) => onChange((x) => withKind(x, e.target.value as SceneKind))}>
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-1">
          <button className="btn-ghost !px-2 !py-1 text-xs" onClick={props.onSwap}>
            Swap Media
          </button>
          <button className="btn-ghost !px-2 !py-1 text-xs" onClick={props.onDuplicate}>
            Duplicate
          </button>
          <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => props.onMove(-1)}>
            ↑
          </button>
          <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => props.onMove(1)}>
            ↓
          </button>
          <button className="btn-danger col-span-2 !px-2 !py-1 text-xs" onClick={props.onDelete}>
            Delete
          </button>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {(s.kind === "chapter" || s.kind === "title") && (
          <input className="input font-semibold" value={s.title || ""} placeholder="Card title" onChange={(e) => onChange((x) => ({ ...x, title: e.target.value, chapter: x.kind === "chapter" ? e.target.value : x.chapter }))} />
        )}
        {s.kind !== "chapter" && s.kind !== "title" && (
          <textarea
            className="input min-h-[70px] text-sm"
            value={s.text}
            placeholder="Narration for this scene"
            onChange={(e) => onChange((x) => ({ ...x, text: e.target.value, keywords: x.media ? x.keywords : extractKeywords(e.target.value) }))}
          />
        )}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span>Search words:</span>
          <input className="input !w-56 !py-1 text-xs" value={s.keywords.join(", ")} onChange={(e) => onChange((x) => ({ ...x, keywords: e.target.value.split(/\s*,\s*/).filter(Boolean) }))} />
          {s.year !== undefined || project.style.showYearBadges ? (
            <>
              <span>Year:</span>
              <input className="input !w-20 !py-1 text-xs" value={s.year || ""} onChange={(e) => onChange((x) => ({ ...x, year: e.target.value || undefined }))} />
            </>
          ) : null}
          {s.text && (
            <button className="btn-ghost !px-2 !py-1 text-xs" disabled={props.busy} onClick={props.onVoice}>
              🎙 {s.audio ? "Re-voice" : "Voice"}
            </button>
          )}
          {s.audio && (
            <span className={stale ? "text-amber-400" : "text-emerald-400"}>
              {stale ? "⚠ text changed, re-voice" : `✓ voice ${s.audio.durationSec.toFixed(1)}s`}
            </span>
          )}
          {s.audio && <audio src={s.audio.src} controls className="h-7 w-48" />}
        </div>

        {s.kind === "quote" && (
          <div className="flex gap-2">
            <input className="input text-sm" placeholder="Quote text" value={s.quote?.text || ""} onChange={(e) => onChange((x) => ({ ...x, quote: { ...x.quote, text: e.target.value } }))} />
            <input className="input !w-56 text-sm" placeholder="Author" value={s.quote?.author || ""} onChange={(e) => onChange((x) => ({ ...x, quote: { text: x.quote?.text || "", author: e.target.value } }))} />
          </div>
        )}
        {s.kind === "map" && <MapEditor scene={s} onChange={onChange} />}
        {s.kind === "stick" && (
          <div className="flex flex-wrap gap-2 text-xs">
            <select className="input !w-36 !py-1 text-xs" value={s.stick?.emotion || "neutral"} onChange={(e) => onChange((x) => ({ ...x, stick: { ...(x.stick || { gesture: "idle", characters: 1 }), emotion: e.target.value as Emotion } }))}>
              {EMOTIONS.map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
            <select className="input !w-36 !py-1 text-xs" value={s.stick?.gesture || "idle"} onChange={(e) => onChange((x) => ({ ...x, stick: { ...(x.stick || { emotion: "neutral", characters: 1 }), gesture: e.target.value as Gesture } }))}>
              {GESTURES.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
            <select className="input !w-36 !py-1 text-xs" value={s.stick?.characters || 1} onChange={(e) => onChange((x) => ({ ...x, stick: { ...(x.stick || { emotion: "neutral", gesture: "idle" }), characters: Number(e.target.value) as 1 | 2 } }))}>
              <option value={1}>1 character</option>
              <option value={2}>2 characters</option>
            </select>
            <input className="input !w-48 !py-1 text-xs" placeholder="Sign label" value={s.stick?.label || ""} onChange={(e) => onChange((x) => ({ ...x, stick: { ...(x.stick || { emotion: "neutral", gesture: "idle", characters: 1 }), label: e.target.value } }))} />
          </div>
        )}
        {s.kind === "diagram" && (
          <div className="flex flex-wrap gap-2 text-xs">
            <select className="input !w-40 !py-1 text-xs" value={s.diagram?.type || "comparison"} onChange={(e) => onChange((x) => ({ ...x, diagram: { items: x.diagram?.items || [], type: e.target.value as "bars" } }))}>
              <option value="comparison">Comparison (A vs B)</option>
              <option value="bars">Bar chart</option>
              <option value="physics">Physics (falling ball)</option>
            </select>
            <input
              className="input !py-1 text-xs"
              placeholder="Items: Label=value, Label=value"
              value={(s.diagram?.items || []).map((it) => `${it.label}=${it.value}`).join(", ")}
              onChange={(e) =>
                onChange((x) => ({
                  ...x,
                  diagram: {
                    type: x.diagram?.type || "comparison",
                    items: e.target.value
                      .split(",")
                      .map((p) => p.split("="))
                      .filter((p) => p[0]?.trim())
                      .map(([l, v]) => ({ label: l.trim(), value: parseFloat(v) || 1 })),
                  },
                }))
              }
            />
          </div>
        )}
        {s.kind === "media" && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            {s.media ? (
              <span className="truncate">
                {s.media.type === "video" ? "🎞" : "🖼"} {s.media.credit} {s.media.source ? `· ${s.media.source}` : ""} {s.media.license ? `· ${s.media.license}` : ""}
              </span>
            ) : (
              <span className="text-amber-400">No visual yet: shows animated typography. Click “Swap Media”.</span>
            )}
            <span className="ml-auto" />
            <Check label="fal.ai video" v={fal.enabled} on={(v) => onChange((x) => ({ ...x, fal: { ...fal, enabled: v } }))} />
          </div>
        )}
        {s.kind === "media" && fal.enabled && (
          <div className="flex flex-wrap gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 text-xs">
            <select className="input !w-60 !py-1 text-xs" value={fal.model} onChange={(e) => onChange((x) => ({ ...x, fal: { ...fal, model: e.target.value } }))}>
              {FAL_VIDEO_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <input className="input !py-1 text-xs" placeholder="Prompt (defaults to the narration)" value={fal.prompt} onChange={(e) => onChange((x) => ({ ...x, fal: { ...fal, prompt: e.target.value } }))} />
            <button className="btn-ghost !py-1 text-xs" disabled={falBusy} onClick={genFal}>
              {falBusy ? "Generating… (1-3 min)" : "Generate clip (uses credits)"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function withKind(s: Scene, kind: SceneKind): Scene {
  const x: Scene = { ...s, kind };
  if (kind === "stick" && !x.stick) x.stick = { emotion: "neutral", gesture: "idle", characters: 1, label: s.keywords[0] };
  if (kind === "diagram" && !x.diagram) x.diagram = { type: "comparison", items: [] };
  if (kind === "quote" && !x.quote) x.quote = { text: s.text };
  if (kind === "map" && !x.map) x.map = { points: [{ name: "London", lat: 51.507, lon: -0.128 }, { name: "Paris", lat: 48.857, lon: 2.352 }] };
  if ((kind === "chapter" || kind === "title") && !x.title) x.title = s.keywords[0] || "Chapter";
  if ((kind === "chapter" || kind === "title") && x.durationInFrames < 60) x.durationInFrames = 75;
  return x;
}

function MapEditor({ scene, onChange }: { scene: Scene; onChange: (fn: (s: Scene) => Scene) => void }) {
  const [text, setText] = useState((scene.map?.points || []).map((p) => `${p.name} ${p.lat} ${p.lon}`).join(", "));
  return (
    <div className="flex gap-2 text-xs">
      <input className="input !py-1 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder="CityA lat lon, CityB lat lon" />
      <button
        className="btn-ghost !py-1 text-xs"
        onClick={() => {
          const pts = parseMapDirective(text);
          if (pts.length) onChange((x) => ({ ...x, map: { points: pts } }));
        }}
      >
        Update route
      </button>
    </div>
  );
}

function Thumb({ scene }: { scene: Scene }) {
  if (scene.media) {
    if (scene.media.type === "video" && (!scene.media.thumb || scene.media.thumb === scene.media.src)) return <video src={scene.media.src} muted className="h-full w-full object-cover" />;
    return <img src={scene.media.thumb || scene.media.src} alt="" className="h-full w-full object-cover" />;
  }
  const icon: Record<SceneKind, string> = { media: "🔤", stick: "🧍", diagram: "📊", map: "🗺", quote: "❝", chapter: "📖", title: "🎬" };
  return (
    <div className="flex h-full w-full flex-col items-center justify-center text-2xl">
      {icon[scene.kind]}
      <div className="mt-1 max-w-full truncate px-2 text-[11px] text-slate-400">{scene.title || scene.keywords[0]}</div>
    </div>
  );
}

function VoicePanel({ ctx }: { ctx: StudioCtx }) {
  const { project, update, busy, voiceAll } = ctx;
  const v = project.voice;
  const setVoice = (x: Partial<typeof v>) => update((p) => recomputeDurations({ ...p, voice: { ...p.voice, ...x } }));
  const [filter, setFilter] = useState<"all" | "male" | "female">("all");
  const voiced = project.scenes.filter((s) => s.audio).length;
  const spoken = project.scenes.filter((s) => s.text).length;
  return (
    <div className="card p-4">
      <div className="label mb-3">🎙 Voiceover (free Edge TTS)</div>
      <div className="flex flex-col gap-3 text-sm">
        <Field label="Engine">
          <select className="input" value={v.provider} onChange={(e) => setVoice({ provider: e.target.value as typeof v.provider, voice: e.target.value === "edge" ? EDGE_VOICES[0].id : e.target.value === "openai" ? "onyx" : e.target.value === "fal" ? "am_michael" : "JBFqnCBsd6RMkjVDRZzb" })}>
            <option value="edge">Edge TTS (free, default)</option>
            <option value="openai">OpenAI TTS (needs key)</option>
            <option value="elevenlabs">ElevenLabs (needs key)</option>
            <option value="fal">fal.ai Kokoro TTS (needs key)</option>
          </select>
        </Field>
        {v.provider === "edge" ? (
          <>
            <div className="flex gap-1">
              {(["all", "male", "female"] as const).map((f) => (
                <button key={f} onClick={() => setFilter(f)} className={`rounded px-2 py-1 text-xs ${filter === f ? "bg-brand text-white" : "bg-panel2 text-slate-300"}`}>
                  {f}
                </button>
              ))}
            </div>
            <select className="input" value={v.voice} onChange={(e) => setVoice({ voice: e.target.value })} size={6}>
              {EDGE_VOICES.filter((x) => filter === "all" || x.gender === filter).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          </>
        ) : (
          <Field label={v.provider === "openai" ? "Voice (alloy, ash, coral, echo, onyx, nova, sage, shimmer…)" : v.provider === "fal" ? "Kokoro voice (am_michael, af_heart…)" : "ElevenLabs voice ID"}>
            <input className="input" value={v.voice} onChange={(e) => setVoice({ voice: e.target.value })} />
          </Field>
        )}
        <Field label={`Speed ${v.rate.toFixed(2)}×`}>
          <input type="range" min={0.7} max={1.4} step={0.05} value={v.rate} onChange={(e) => setVoice({ rate: +e.target.value })} className="accent-brand" />
        </Field>
        <button className="btn-primary" disabled={!!busy || !spoken} onClick={() => voiceAll()}>
          Generate All Voiceovers
        </button>
        <div className="text-xs text-slate-500">
          {voiced}/{spoken} scenes voiced. Without voice, scenes use estimated timing.
        </div>
      </div>
    </div>
  );
}

interface JamResult {
  id: string;
  title: string;
  artist: string;
  url: string;
  duration: number;
  license: string;
  pageUrl: string;
}

function MusicPanel({ ctx }: { ctx: StudioCtx }) {
  const { project, update, notify } = ctx;
  const mix = project.mix;
  const setMix = (x: Partial<typeof mix>) => update((p) => ({ ...p, mix: { ...p.mix, ...x } }));
  const [q, setQ] = useState("");
  const [results, setResults] = useState<JamResult[]>([]);
  const [searching, setSearching] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const search = async () => {
    setSearching(true);
    try {
      const j = (await (await fetch(`/api/music/search?q=${encodeURIComponent(q || "cinematic")}`)).json()) as { results: JamResult[]; error?: string };
      if (j.error) notify(j.error, "warn");
      setResults(j.results);
    } finally {
      setSearching(false);
    }
  };
  const pick = async (t: JamResult) => {
    try {
      const j = await postJson<{ music: Project["music"] }>("/api/music/select", { projectId: project.id, track: t });
      update((p) => ({ ...p, music: j.music }));
      notify(`Music set: ${t.title}`);
    } catch (e) {
      notify((e as Error).message, "error");
    }
  };
  const upload = async (f: File) => {
    const fd = new FormData();
    fd.append("file", f);
    fd.append("projectId", project.id);
    fd.append("kind", "music");
    const j = (await (await fetch("/api/upload", { method: "POST", body: fd })).json()) as { url?: string; error?: string };
    if (!j.url) return notify(j.error || "Upload failed", "error");
    update((p) => ({ ...p, music: { id: `upload-${Date.now()}`, title: f.name, src: j.url!, credit: "Your upload" } }));
  };

  return (
    <div className="card p-4">
      <div className="label mb-3">🎵 Copyright-free music</div>
      <div className="flex flex-col gap-2 text-sm">
        {BUILTIN_TRACKS.map((t) => (
          <div key={t.id} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${project.music?.id === t.id ? "border-brand bg-brand/10" : "border-line"}`}>
            <button className="flex-1 text-left" onClick={() => update((p) => ({ ...p, music: { id: t.id, title: t.title, src: t.src, credit: "Universal Video Tool (procedural, royalty-free)", license: "CC0" } }))}>
              {t.title}
            </button>
            <audio src={t.src} controls className="h-7 w-28" preload="none" />
          </div>
        ))}
        <button className={`rounded-lg border px-2 py-1.5 text-left ${!project.music ? "border-brand bg-brand/10" : "border-line"}`} onClick={() => update((p) => ({ ...p, music: null }))}>
          No music
        </button>
        {project.music && !project.music.id.startsWith("builtin-") && (
          <div className="rounded-lg border border-brand bg-brand/10 px-2 py-1.5 text-xs">
            Current: {project.music.title} {project.music.credit ? `· ${project.music.credit}` : ""}
          </div>
        )}
        <div className="mt-2 flex gap-2">
          <input className="input" placeholder="Search Jamendo (e.g. epic, lofi)" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} />
          <button className="btn-ghost" onClick={search} disabled={searching}>
            {searching ? "…" : "Search"}
          </button>
        </div>
        {results.length > 0 && (
          <div className="max-h-56 overflow-auto rounded-lg border border-line">
            {results.map((t) => (
              <div key={t.id} className="flex items-center gap-2 border-b border-line px-2 py-1.5 text-xs last:border-0">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{t.title}</div>
                  <div className="truncate text-slate-500">
                    {t.artist} · {t.license}
                  </div>
                </div>
                <audio src={t.url} controls preload="none" className="h-7 w-24" />
                <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => pick(t)}>
                  Use
                </button>
              </div>
            ))}
          </div>
        )}
        <button className="btn-ghost" onClick={() => file.current?.click()}>
          ⬆ Upload .mp3 / .wav
        </button>
        <input ref={file} type="file" accept=".mp3,.wav,.m4a,.ogg" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />

        <div className="label mt-3">Mix</div>
        <Field label={`Voice ${Math.round(mix.voice * 100)}%`}>
          <input type="range" min={0} max={1.5} step={0.05} value={mix.voice} onChange={(e) => setMix({ voice: +e.target.value })} className="accent-brand" />
        </Field>
        <Field label={`Music ${Math.round(mix.music * 100)}%`}>
          <input type="range" min={0} max={1} step={0.05} value={mix.music} onChange={(e) => setMix({ music: +e.target.value })} className="accent-brand" />
        </Field>
        <Field label={`SFX ${Math.round(mix.sfx * 100)}%`}>
          <input type="range" min={0} max={1} step={0.05} value={mix.sfx} onChange={(e) => setMix({ sfx: +e.target.value })} className="accent-brand" />
        </Field>
        <Check label="Auto-duck music under narration" v={mix.ducking} on={(v) => setMix({ ducking: v })} />
        {mix.ducking && (
          <Field label={`Duck to ${Math.round(mix.duckTo * 100)}% while speaking`}>
            <input type="range" min={0.05} max={1} step={0.05} value={mix.duckTo} onChange={(e) => setMix({ duckTo: +e.target.value })} className="accent-brand" />
          </Field>
        )}
      </div>
    </div>
  );
}
