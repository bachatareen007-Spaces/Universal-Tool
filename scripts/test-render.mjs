// Renders the built-in demo project end-to-end to verify the pipeline:
//   npm run render:test            (full 1080p)
//   npm run render:test -- --draft (half-res fast draft)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(ROOT, "output", "demo-test");
fs.mkdirSync(outDir, { recursive: true });

const tmp = path.join(outDir, "demo-builder.mjs");
await build({ entryPoints: [path.join(ROOT, "lib", "demo.ts")], bundle: true, platform: "node", format: "esm", outfile: tmp, logLevel: "error" });
const { buildDemoProject } = await import(pathToFileURL(tmp).href);
const project = buildDemoProject();
const propsFile = path.join(outDir, "render-props.json");
fs.writeFileSync(propsFile, JSON.stringify({ project, mapboxToken: process.env.MAPBOX_ACCESS_TOKEN || "" }));

const quality = process.argv.includes("--draft") ? "draft" : "final";
const r = spawnSync(process.execPath, [path.join(ROOT, "scripts", "render.mjs"), "--props", propsFile, "--status", path.join(outDir, "render-status.json"), "--out", outDir, "--quality", quality], { stdio: "inherit", cwd: ROOT });
if (r.status !== 0) process.exit(r.status ?? 1);
const status = JSON.parse(fs.readFileSync(path.join(outDir, "render-status.json"), "utf8"));
console.log(`\nTest render OK -> ${status.file} (${status.seconds}s)`);
