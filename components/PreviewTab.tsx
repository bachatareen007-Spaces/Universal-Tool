"use client";

import { Player } from "@remotion/player";
import { useCallback, useEffect, useMemo, useState } from "react";
import { UniversalVideo } from "@/remotion/Main";
import { buildSrt, totalFrames } from "@/lib/script";
import { dimensionsFor } from "@/lib/styles";
import type { VideoProps, YouTubePack } from "@/lib/types";
import { postJson } from "./api";
import type { StudioCtx } from "./Studio";

interface RenderStatus {
  state: "idle" | "starting" | "bundling" | "preparing" | "rendering" | "done" | "error";
  progress: number;
  message?: string;
  url?: string;
  file?: string;
  quality?: string;
  eta?: number | null;
  running?: boolean;
  outputDir?: string;
}

export default function PreviewTab({ ctx }: { ctx: StudioCtx }) {
  const { project, notify, mapboxToken, update } = ctx;
  const { width, height } = dimensionsFor(project.style.aspect);
  const duration = totalFrames(project);
  const inputProps = useMemo<VideoProps>(() => ({ project, mapboxToken, assetBase: "" }), [project, mapboxToken]);
  const [status, setStatus] = useState<RenderStatus>({ state: "idle", progress: 0 });
  const [pack, setPack] = useState<YouTubePack | null>(project.youtube || null);
  const [polishing, setPolishing] = useState(false);

  const poll = useCallback(async () => {
    const j = (await (await fetch(`/api/render?id=${project.id}`)).json()) as RenderStatus;
    setStatus(j);
    return j;
  }, [project.id]);

  useEffect(() => {
    poll();
  }, [poll]);
  useEffect(() => {
    if (!["starting", "bundling", "preparing", "rendering"].includes(status.state)) return;
    const t = setTimeout(async () => {
      const j = await poll();
      if (j.state === "done") notify(`Export finished: ${j.file}`);
      if (j.state === "error") notify(j.message || "Render failed", "error");
    }, 1200);
    return () => clearTimeout(t);
  }, [status, poll, notify]);

  const refreshPack = useCallback(
    async (polish = false) => {
      setPolishing(polish);
      try {
        const j = await postJson<{ youtube: YouTubePack }>("/api/youtube-pack", { project, polish });
        setPack(j.youtube);
        update((p) => ({ ...p, youtube: j.youtube }));
      } catch (e) {
        notify((e as Error).message, "error");
      } finally {
        setPolishing(false);
      }
    },
    [project, update, notify],
  );

  useEffect(() => {
    if (!pack && project.scenes.length) refreshPack(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const render = async (quality: "final" | "draft") => {
    try {
      await postJson("/api/render", { project, quality });
      setStatus({ state: "starting", progress: 0, message: "Starting renderer" });
    } catch (e) {
      notify((e as Error).message, "error");
    }
  };

  const openFolder = async () => {
    const j = await postJson<{ dir: string }>("/api/open-folder", { id: project.id });
    notify(`Output folder: ${j.dir}`);
  };

  const copy = (text: string, what: string) => {
    navigator.clipboard.writeText(text).then(
      () => notify(`${what} copied`),
      () => notify("Copy failed: select the text and press Ctrl+C", "warn"),
    );
  };

  const downloadSrt = () => {
    const blob = new Blob([buildSrt(project)], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${project.id}.srt`;
    a.click();
  };

  const active = ["starting", "bundling", "preparing", "rendering"].includes(status.state);
  const vertical = project.style.aspect === "9:16";
  const outBase = `/api/files/_output/${project.id}`;

  if (!project.scenes.length) {
    return <div className="card p-10 text-center text-slate-400">Nothing to preview yet. Build your script first.</div>;
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
      <section className="flex flex-col gap-3">
        <div className="card overflow-hidden p-0">
          <div className={vertical ? "mx-auto w-[360px]" : ""}>
            <Player
              component={UniversalVideo}
              inputProps={inputProps}
              durationInFrames={duration}
              fps={project.fps}
              compositionWidth={width}
              compositionHeight={height}
              style={{ width: "100%", aspectRatio: `${width}/${height}` }}
              controls
              acknowledgeRemotionLicense
              clickToPlay
              doubleClickToFullscreen
              allowFullscreen
            />
          </div>
        </div>
        <div className="card flex flex-wrap items-center gap-3 p-4">
          <button className="btn-big" disabled={active} onClick={() => render("final")}>
            🎬 Export 1080p MP4
          </button>
          <button className="btn-ghost" disabled={active} onClick={() => render("draft")}>
            ⚡ Fast Draft Preview
          </button>
          <button className="btn-ghost" onClick={openFolder}>
            📂 Open Output Folder
          </button>
          <button className="btn-ghost" onClick={downloadSrt}>
            ⬇ .srt subtitles
          </button>
          <div className="w-full">
            {status.state !== "idle" && (
              <>
                <div className="mb-1 flex justify-between text-xs text-slate-400">
                  <span>
                    {status.quality === "draft" ? "Draft" : "1080p"} · {status.message}
                  </span>
                  <span>
                    {Math.round(status.progress * 100)}%{status.eta ? ` · ~${status.eta}s left` : ""}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded bg-ink">
                  <div className={`h-full transition-all ${status.state === "error" ? "bg-red-500" : status.state === "done" ? "bg-emerald-500" : "bg-brand"}`} style={{ width: `${Math.max(2, status.progress * 100)}%` }} />
                </div>
              </>
            )}
            {status.state === "done" && status.url && (
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <a className="btn-primary" href={`${status.url}?download=1`}>
                  ⬇ Download MP4
                </a>
                <a className="text-brand2 hover:underline" href={`${outBase}/subtitles.srt?download=1`}>
                  subtitles.srt
                </a>
                <a className="text-brand2 hover:underline" href={`${outBase}/chapters.txt?download=1`}>
                  chapters.txt
                </a>
                <span className="text-xs text-slate-500">{status.file}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      <aside className="card flex flex-col gap-3 p-4 text-sm">
        <div className="flex items-center justify-between">
          <div className="label">YouTube upload pack</div>
          <div className="flex gap-2">
            <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => refreshPack(false)}>
              ↻ Refresh
            </button>
            <button className="btn-ghost !px-2 !py-1 text-xs" disabled={polishing} onClick={() => refreshPack(true)} title="Uses your Anthropic or OpenAI key if set">
              {polishing ? "Polishing…" : "✨ AI polish"}
            </button>
          </div>
        </div>
        {pack ? (
          <>
            <PackField label="Title" value={pack.title} onCopy={() => copy(pack.title, "Title")} />
            <PackField label="Description" value={pack.description} multiline onCopy={() => copy(pack.description, "Description")} />
            <PackField label="Tags" value={pack.tags.join(", ")} onCopy={() => copy(pack.tags.join(", "), "Tags")} />
            <PackField label="Chapters" value={pack.chapters || "Add '# Chapter' headers for YouTube chapters."} multiline onCopy={() => copy(pack.chapters, "Chapters")} />
            <PackField label="Music & media credits" value={pack.credits} multiline onCopy={() => copy(pack.credits, "Credits")} />
            <button className="btn-primary" onClick={() => copy(`${pack.title}\n\n${pack.description}\n\nTags: ${pack.tags.join(", ")}`, "Everything")}>
              📋 1-Click Copy All
            </button>
          </>
        ) : (
          <div className="text-slate-500">Generating…</div>
        )}
      </aside>
    </div>
  );
}

function PackField({ label, value, multiline, onCopy }: { label: string; value: string; multiline?: boolean; onCopy: () => void }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs text-slate-400">{label}</span>
        <button className="text-xs text-brand2 hover:underline" onClick={onCopy}>
          Copy
        </button>
      </div>
      {multiline ? (
        <textarea readOnly className="input h-28 font-mono text-xs" value={value} />
      ) : (
        <input readOnly className="input" value={value} />
      )}
    </div>
  );
}
