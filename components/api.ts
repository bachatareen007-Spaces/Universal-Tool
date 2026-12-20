"use client";
import type { Project } from "@/lib/types";

export interface JobEvent {
  type: "progress" | "warn" | "done" | "error";
  message?: string;
  pct?: number;
  project?: Project;
}

/** POST and read an NDJSON progress stream. Resolves with the final project. */
export async function runJob(url: string, body: unknown, onEvent: (e: JobEvent) => void): Promise<Project> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.body) throw new Error(`Request failed (${res.status})`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let final: Project | undefined;
  let error: string | undefined;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const e = JSON.parse(line) as JobEvent;
      onEvent(e);
      if (e.type === "done") final = e.project;
      if (e.type === "error") error = e.message;
    }
  }
  if (error) throw new Error(error);
  if (!final) throw new Error("The job ended without a result");
  return final;
}

export async function postJson<T>(url: string, body: unknown, method = "POST"): Promise<T> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = (await res.json()) as T & { error?: string };
  if (!res.ok || (j as { error?: string }).error) throw new Error((j as { error?: string }).error || `Request failed (${res.status})`);
  return j;
}
