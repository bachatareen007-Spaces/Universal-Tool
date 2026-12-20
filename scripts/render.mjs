// Renders a project to MP4 with Remotion. Usage:
//   node scripts/render.mjs --props output/<id>/render-props.json --status <file> --out <dir> --quality final|draft
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => (cur.startsWith("--") ? [...acc, [cur.slice(2), arr[i + 1]]] : acc), []),
);
const quality = args.quality === "draft" ? "draft" : "final";
const statusFile = args.status;
const outDir = args.out;
const setStatus = (s) => {
  if (statusFile) fs.writeFileSync(statusFile, JSON.stringify({ quality, ...s, updatedAt: new Date().toISOString() }));
  if (s.message) console.log(`[render] ${s.message}${s.progress !== undefined ? ` (${Math.round(s.progress * 100)}%)` : ""}`);
};

const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".ogg": "audio/ogg" };

/** Tiny static server so Chrome can load /api/files/* (episodes) and /music, /sfx (public). */
function startAssetServer() {
  const episodes = path.join(ROOT, "episodes");
  const pub = path.join(ROOT, "public");
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url || "/").split("?")[0]);
    const file = url.startsWith("/api/files/") ? path.resolve(episodes, "." + url.slice("/api/files".length)) : path.resolve(pub, "." + url);
    if ((!file.startsWith(episodes) && !file.startsWith(pub)) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    const size = fs.statSync(file).size;
    const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
    const m = (req.headers.range || "").match(/bytes=(\d*)-(\d*)/);
    const headers = { "Content-Type": type, "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*" };
    if (m) {
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(parseInt(m[2], 10), size - 1) : size - 1;
      res.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
      fs.createReadStream(file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { ...headers, "Content-Length": size });
      fs.createReadStream(file).pipe(res);
    }
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` })));
}

function sourceHash() {
  const h = crypto.createHash("sha1");
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name !== "server") walk(p);
      } else if (/\.(tsx?|css)$/.test(e.name)) h.update(p + fs.statSync(p).mtimeMs);
    }
  };
  walk(path.join(ROOT, "remotion"));
  walk(path.join(ROOT, "lib"));
  return h.digest("hex").slice(0, 12);
}

async function getBundle() {
  const cacheDir = path.join(ROOT, ".remotion-cache");
  const hash = sourceHash();
  const target = path.join(cacheDir, `bundle-${hash}`);
  if (fs.existsSync(path.join(target, "index.html"))) return target;
  fs.rmSync(cacheDir, { recursive: true, force: true });
  setStatus({ state: "bundling", progress: 0, message: "Bundling video compositions (first render takes a little longer)" });
  return bundle({
    entryPoint: path.join(ROOT, "remotion", "index.ts"),
    outDir: target,
    onProgress: (p) => setStatus({ state: "bundling", progress: p / 100 * 0.1, message: `Bundling ${Math.round(p)}%` }),
  });
}

async function main() {
  const props = JSON.parse(fs.readFileSync(args.props, "utf8"));
  const { server, base } = await startAssetServer();
  try {
    const serveUrl = await getBundle();
    const inputProps = { ...props, assetBase: base };
    const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || null;
    setStatus({ state: "preparing", progress: 0.1, message: "Preparing composition" });
    const composition = await selectComposition({ serveUrl, id: "UniversalVideo", inputProps, browserExecutable, chromiumOptions: { gl: "swangle" } });
    const file = path.join(outDir, quality === "draft" ? "draft-preview.mp4" : "video-1080p.mp4");
    const start = Date.now();
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: file,
      inputProps,
      browserExecutable,
      chromiumOptions: { gl: "swangle" },
      scale: quality === "draft" ? 0.5 : 1,
      crf: quality === "draft" ? 30 : 18,
      jpegQuality: quality === "draft" ? 60 : 90,
      x264Preset: quality === "draft" ? "veryfast" : "medium",
      audioBitrate: "192k",
      concurrency: process.env.RENDER_CONCURRENCY ? Number(process.env.RENDER_CONCURRENCY) : null,
      timeoutInMilliseconds: 120000,
      onProgress: ({ progress, renderedFrames, encodedFrames }) => {
        const secs = (Date.now() - start) / 1000;
        const eta = progress > 0.02 ? Math.round(secs / progress - secs) : null;
        setStatus({ state: "rendering", progress: 0.1 + progress * 0.9, renderedFrames, encodedFrames, totalFrames: composition.durationInFrames, eta, message: `Rendering frame ${renderedFrames}/${composition.durationInFrames}` });
      },
    });
    const rel = path.relative(path.join(ROOT, "output"), file).split(path.sep).join("/");
    setStatus({ state: "done", progress: 1, file, url: `/api/files/_output/${rel}`, seconds: Math.round((Date.now() - start) / 1000), message: `Saved ${path.basename(file)}` });
  } finally {
    server.close();
  }
}

main().catch((e) => {
  setStatus({ state: "error", progress: 0, message: e?.message || String(e) });
  console.error(e);
  process.exit(1);
});
