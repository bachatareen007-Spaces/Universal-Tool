"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Project } from "@/lib/types";

import { postJson, runJob } from "./api";
import StyleTab from "./StyleTab";
import ScenesTab from "./ScenesTab";
import PreviewTab from "./PreviewTab";
import SettingsTab from "./SettingsTab";

export type Tab = "style" | "scenes" | "preview" | "settings";

export interface Busy {
  label: string;
  pct?: number;
}

export interface StudioCtx {
  project: Project;
  update: (fn: (p: Project) => Project) => void;
  replace: (p: Project) => void;
  busy: Busy | null;
  setBusy: (b: Busy | null) => void;
  notify: (msg: string, kind?: "info" | "warn" | "error") => void;
  build: () => Promise<void>;
  voiceAll: (sceneIds?: string[]) => Promise<void>;
  goto: (t: Tab) => void;
  mapboxToken: string;
  refreshSettings: () => void;
}

interface Toast {
  id: number;
  msg: string;
  kind: "info" | "warn" | "error";
}

export default function Studio() {
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [tab, setTab] = useState<Tab>("style");
  const [busy, setBusy] = useState<Busy | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving">("saved");
  const [mapboxToken, setMapboxToken] = useState("");
  const dirty = useRef(false);

  const notify = useCallback((msg: string, kind: Toast["kind"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-4), { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "info" ? 4000 : 9000);
  }, []);

  const refreshList = useCallback(async () => {
    const j = (await (await fetch("/api/projects")).json()) as { projects: { id: string; title: string }[] };
    setProjects(j.projects);
    return j.projects;
  }, []);

  const refreshSettings = useCallback(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((j: { mapboxToken: string }) => setMapboxToken(j.mapboxToken || ""))
      .catch(() => {});
  }, []);

  const open = useCallback(async (id: string) => {
    const j = (await (await fetch(`/api/projects/${id}`)).json()) as { project: Project };
    setProject(j.project);
    dirty.current = false;
    setSaveState("saved");
    localStorage.setItem("uvt:last", id);
  }, []);

  useEffect(() => {
    refreshSettings();
    refreshList().then((list) => {
      const last = localStorage.getItem("uvt:last");
      const pick = list.find((p) => p.id === last)?.id || list[0]?.id || "demo";
      open(pick);
      if (pick === "demo") setTab("preview");
    });
  }, [open, refreshList, refreshSettings]);

  // Debounced autosave
  useEffect(() => {
    if (!project || !dirty.current) return;
    setSaveState("dirty");
    const t = setTimeout(async () => {
      setSaveState("saving");
      try {
        await postJson(`/api/projects/${project.id}`, { project }, "PUT");
        dirty.current = false;
        setSaveState("saved");
      } catch {
        setSaveState("dirty");
      }
    }, 900);
    return () => clearTimeout(t);
  }, [project]);

  const update = useCallback((fn: (p: Project) => Project) => {
    dirty.current = true;
    setProject((p) => (p ? fn(p) : p));
  }, []);
  const replace = useCallback((p: Project) => {
    dirty.current = false;
    setProject(p);
    setSaveState("saved");
  }, []);

  const build = useCallback(async () => {
    if (!project) return;
    if (!project.script.trim()) {
      notify("Paste a script first.", "warn");
      setTab("style");
      return;
    }
    setBusy({ label: "Starting…", pct: 2 });
    try {
      const p = await runJob("/api/build", { project, fetchVisuals: true, voiceover: true }, (e) => {
        if (e.type === "progress") setBusy({ label: e.message || "Working…", pct: e.pct });
        if (e.type === "warn" && e.message) notify(e.message, "warn");
      });
      replace(p);
      refreshList();
      notify(`Built ${p.scenes.length} scenes. Preview is ready!`);
      setTab("preview");
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  }, [project, notify, replace, refreshList]);

  const voiceAll = useCallback(
    async (sceneIds?: string[]) => {
      if (!project) return;
      setBusy({ label: "Generating voiceovers…", pct: 0 });
      try {
        const p = await runJob("/api/tts", { project, sceneIds }, (e) => {
          if (e.type === "progress") setBusy({ label: e.message || "Working…", pct: e.pct ? (e.pct - 55) * 2.5 : undefined });
          if (e.type === "warn" && e.message) notify(e.message, "warn");
        });
        replace(p);
        notify("Voiceover updated.");
      } catch (e) {
        notify((e as Error).message, "error");
      } finally {
        setBusy(null);
      }
    },
    [project, notify, replace],
  );

  const newProject = async () => {
    const title = prompt("Episode title", "Untitled Episode");
    if (title === null) return;
    const j = await postJson<{ project: Project }>("/api/projects", { title });
    if (project) j.project.style = { ...project.style };
    replace(j.project);
    localStorage.setItem("uvt:last", j.project.id);
    await refreshList();
    setTab("style");
  };

  const deleteProject = async () => {
    if (!project || project.id === "demo") return;
    if (!confirm(`Delete "${project.title}" and its files?`)) return;
    await fetch(`/api/projects/${project.id}`, { method: "DELETE" });
    const list = await refreshList();
    open(list[0]?.id || "demo");
  };

  if (!project) {
    return <div className="flex h-screen items-center justify-center text-slate-400">Loading studio…</div>;
  }

  const ctx: StudioCtx = { project, update, replace, busy, setBusy, notify, build, voiceAll, goto: setTab, mapboxToken, refreshSettings };
  const tabs: { id: Tab; label: string }[] = [
    { id: "style", label: "1 · Style & Script" },
    { id: "scenes", label: "2 · Scenes, Voice & Music" },
    { id: "preview", label: "3 · Preview & Export" },
    { id: "settings", label: "Settings" },
  ];
  const seconds = Math.round(project.scenes.reduce((a, s) => a + s.durationInFrames, 0) / project.fps);

  return (
    <div className="min-h-screen">
      {/* Quick action bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-ink/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-3 px-4 py-3">
          <div className="mr-2 flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand to-brand2 text-lg font-black">▶</div>
            <div className="leading-tight">
              <div className="text-sm font-bold">Universal Video Tool</div>
              <div className="text-[11px] text-slate-500">
                {saveState === "saved" ? "All changes saved" : saveState === "saving" ? "Saving…" : "Unsaved changes"}
              </div>
            </div>
          </div>
          <select className="input !w-56" value={project.id} onChange={(e) => open(e.target.value)} title="Open project">
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <input
            className="input !w-64"
            value={project.title}
            onChange={(e) => update((p) => ({ ...p, title: e.target.value }))}
            placeholder="Episode title"
            title="Episode title"
          />
          <button className="btn-ghost" onClick={newProject}>
            + New
          </button>
          {project.id !== "demo" && (
            <button className="btn-ghost" onClick={deleteProject} title="Delete project">
              🗑
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-xs text-slate-500 lg:inline">
              {project.scenes.length} scenes · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </span>
            <button className="btn-primary" disabled={!!busy} onClick={build}>
              ⚡ 1-Click Build →
            </button>
            <button className="btn-ghost" disabled={!!busy || !project.scenes.length} onClick={() => voiceAll()}>
              🎙 Voiceovers
            </button>
            <button className="btn-ghost" disabled={!project.scenes.length} onClick={() => setTab("preview")}>
              🎬 Export MP4
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-[1500px] gap-1 px-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-t-lg px-4 py-2 text-sm font-semibold ${tab === t.id ? "bg-panel text-white border-x border-t border-line" : "text-slate-400 hover:text-slate-200"}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {busy && (
        <div className="sticky top-[108px] z-20 border-b border-line bg-panel2">
          <div className="mx-auto flex max-w-[1500px] items-center gap-3 px-4 py-2 text-sm">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" />
            <span>{busy.label}</span>
            {busy.pct !== undefined && (
              <div className="ml-auto h-2 w-64 overflow-hidden rounded bg-ink">
                <div className="h-full bg-brand transition-all" style={{ width: `${Math.max(2, Math.min(100, busy.pct))}%` }} />
              </div>
            )}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1500px] p-4">
        {tab === "style" && <StyleTab ctx={ctx} />}
        {tab === "scenes" && <ScenesTab ctx={ctx} />}
        {tab === "preview" && <PreviewTab ctx={ctx} />}
        {tab === "settings" && <SettingsTab ctx={ctx} />}
      </main>

      <div className="fixed bottom-4 right-4 z-50 flex w-[380px] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-lg border px-4 py-3 text-sm shadow-xl ${
              t.kind === "error" ? "border-red-500/40 bg-red-950/90 text-red-100" : t.kind === "warn" ? "border-amber-500/40 bg-amber-950/90 text-amber-100" : "border-line bg-panel2 text-slate-100"
            }`}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}

