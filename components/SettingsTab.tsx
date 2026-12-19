"use client";

import { useEffect, useState } from "react";
import { postJson } from "./api";
import type { StudioCtx } from "./Studio";

interface KeyInfo {
  key: string;
  label: string;
  help: string;
  set: boolean;
  preview: string;
}

export default function SettingsTab({ ctx }: { ctx: StudioCtx }) {
  const [keys, setKeys] = useState<KeyInfo[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const load = () =>
    fetch("/api/settings")
      .then((r) => r.json())
      .then((j: { keys: KeyInfo[] }) => setKeys(j.keys));
  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const updates = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined));
      await postJson("/api/settings", { updates });
      setValues({});
      await load();
      ctx.refreshSettings();
      ctx.notify("Saved to .env.local");
    } catch (e) {
      ctx.notify((e as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="card p-5">
        <div className="mb-1 text-lg font-bold">Settings & API keys</div>
        <p className="mb-4 text-sm text-slate-400">
          Everything works without keys: free Edge TTS voices, Wikimedia + Openverse photos, built-in music, stick-figure mode and offline maps. Keys unlock extra sources. They are saved
          locally to <code>.env.local</code> and never leave your computer except to call that service.
        </p>
        <div className="flex flex-col gap-4">
          {keys.map((k) => (
            <div key={k.key} className="grid gap-1 md:grid-cols-[220px_1fr] md:items-center">
              <div>
                <div className="text-sm font-semibold">{k.label}</div>
                <div className="font-mono text-[11px] text-slate-500">{k.key}</div>
              </div>
              <div>
                <div className="flex gap-2">
                  <input
                    className="input font-mono"
                    type="password"
                    autoComplete="off"
                    placeholder={k.set ? `Saved (${k.preview}). Type to replace` : "Not set"}
                    value={values[k.key] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [k.key]: e.target.value }))}
                  />
                  {k.set && (
                    <button className="btn-ghost" title="Remove key" onClick={() => setValues((v) => ({ ...v, [k.key]: "" }))}>
                      Clear
                    </button>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">{k.help}</div>
              </div>
            </div>
          ))}
        </div>
        <button className="btn-primary mt-5" onClick={save} disabled={saving || !Object.keys(values).length}>
          {saving ? "Saving…" : "Save settings"}
        </button>
      </div>
      <div className="card mt-4 p-5 text-sm text-slate-400">
        <div className="mb-2 font-semibold text-slate-200">Where things are saved</div>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Projects, downloaded media and voiceovers: <code>episodes/&lt;project&gt;/</code>
          </li>
          <li>
            Exported MP4, <code>subtitles.srt</code>, <code>chapters.txt</code>, YouTube text files: <code>output/&lt;project&gt;/</code>
          </li>
          <li>fal.ai is never called unless you tick “fal.ai video” on a scene and press Generate.</li>
        </ul>
      </div>
    </div>
  );
}
