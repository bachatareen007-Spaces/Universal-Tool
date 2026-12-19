"use client";

import { useEffect, useRef, useState } from "react";
import type { MediaResult } from "@/lib/server/media";
import type { Project, Scene, SceneMedia } from "@/lib/types";
import { postJson } from "./api";
import type { StudioCtx } from "./Studio";

export default function MediaPicker({
  project,
  scene,
  onClose,
  onPick,
  notify,
}: {
  project: Project;
  scene: Scene;
  onClose: () => void;
  onPick: (m: SceneMedia) => void;
  notify: StudioCtx["notify"];
}) {
  const [q, setQ] = useState(scene.keywords.slice(0, 2).join(" ") || scene.text.split(" ").slice(0, 3).join(" "));
  const [kind, setKind] = useState<"image" | "video">("image");
  const [source, setSource] = useState("all");
  const [results, setResults] = useState<MediaResult[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const search = async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ q, kind, source, aspect: project.style.aspect });
      const j = (await (await fetch(`/api/media/search?${p}`)).json()) as { results: MediaResult[]; errors: string[] };
      setResults(j.results);
      setErrors(j.errors);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, source]);

  const choose = async (r: MediaResult) => {
    setSaving(r.id);
    try {
      const j = await postJson<{ media: SceneMedia }>("/api/media/select", { projectId: project.id, sceneId: scene.id, result: r });
      onPick(j.media);
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      setSaving(null);
    }
  };

  const upload = async (f: File) => {
    const fd = new FormData();
    fd.append("file", f);
    fd.append("projectId", project.id);
    const j = (await (await fetch("/api/upload", { method: "POST", body: fd })).json()) as { url?: string; type?: string; error?: string };
    if (!j.url) return notify(j.error || "Upload failed", "error");
    onPick({ type: j.type === "video" ? "video" : "image", src: j.url, credit: "Own footage" });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6" onClick={onClose}>
      <div className="card flex max-h-[90vh] w-full max-w-5xl flex-col p-4" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2">
          <div className="text-lg font-bold">Swap media</div>
          <div className="ml-2 truncate text-sm text-slate-400">“{scene.text.slice(0, 90)}”</div>
          <button className="btn-ghost ml-auto" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          <input className="input !w-80" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} />
          <select className="input !w-32" value={kind} onChange={(e) => setKind(e.target.value as "image" | "video")}>
            <option value="image">Photos</option>
            <option value="video">Videos</option>
          </select>
          <select className="input !w-44" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="all">All free sources</option>
            <option value="wikimedia">Wikimedia Commons</option>
            <option value="openverse">Openverse</option>
            <option value="pexels">Pexels</option>
            <option value="pixabay">Pixabay</option>
          </select>
          <button className="btn-primary" onClick={search} disabled={loading}>
            {loading ? "Searching…" : "Search"}
          </button>
          <button className="btn-ghost ml-auto" onClick={() => file.current?.click()}>
            ⬆ Upload .mp4 / .jpg
          </button>
          <input ref={file} type="file" accept=".mp4,.webm,.mov,.jpg,.jpeg,.png,.webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </div>
        {errors.length > 0 && <div className="mb-2 text-xs text-amber-400">{errors.join(" · ")}</div>}
        {kind === "video" && !results.length && !loading && <div className="mb-2 text-xs text-slate-400">Free video search needs a free Pexels or Pixabay key (Settings tab).</div>}
        <div className="grid flex-1 grid-cols-2 gap-3 overflow-auto md:grid-cols-4">
          {results.map((r) => (
            <button key={r.id} onClick={() => choose(r)} disabled={!!saving} className="group relative overflow-hidden rounded-lg border border-line bg-panel2 text-left hover:border-brand">
              <img src={r.thumb} alt="" className="aspect-video w-full object-cover" loading="lazy" />
              <div className="p-2 text-[11px] text-slate-400">
                <div className="truncate">{r.credit}</div>
                <div className="truncate">
                  {r.type === "video" ? "🎞 " : ""}
                  {r.source} {r.license ? `· ${r.license}` : ""}
                </div>
              </div>
              {saving === r.id && <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-sm">Downloading…</div>}
            </button>
          ))}
          {!loading && !results.length && <div className="col-span-full py-10 text-center text-slate-500">No results. Try other words or another source.</div>}
        </div>
      </div>
    </div>
  );
}
