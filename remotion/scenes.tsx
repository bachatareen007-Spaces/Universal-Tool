import React from "react";
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  interpolate,
  random,
  spring,
  useCurrentFrame,
  useVideoConfig,
  Easing,
} from "remotion";
import { sceneWords } from "../lib/script";
import type { Project, Scene, StyleProfile } from "../lib/types";
import { FONTS, headingFont } from "./fonts";
import { StickFigure } from "./StickFigure";

export interface SceneProps {
  scene: Scene;
  index: number;
  project: Project;
  asset: (src: string) => string;
  mapboxToken?: string;
}

const isDark = (hex: string) => {
  const h = hex.replace("#", "");
  if (h.length < 6) return true;
  const r = parseInt(h.slice(0, 2), 16),
    g = parseInt(h.slice(2, 4), 16),
    b = parseInt(h.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 < 140;
};

/* ------------------------------------------------------------------ */
/* Media (Ken Burns photo / stock clip / typographic fallback)         */
/* ------------------------------------------------------------------ */

export const MediaScene: React.FC<SceneProps> = ({ scene, index, project, asset }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, width, height } = useVideoConfig();
  const style = project.style;
  const dur = Math.max(1, scene.durationInFrames);
  const p = Math.min(1, frame / dur);
  const dir = index % 4;
  const kb = style.kenBurns;
  const scale = kb ? interpolate(p, [0, 1], dir % 2 === 0 ? [1.05, 1.22] : [1.22, 1.05]) : 1;
  const tx = kb ? interpolate(p, [0, 1], dir < 2 ? [-2.5, 2.5] : [2.5, -2.5]) : 0;
  const ty = kb ? interpolate(p, [0, 1], dir === 1 || dir === 2 ? [1.5, -1.5] : [-1.5, 1.5]) : 0;
  void durationInFrames;

  if (!scene.media) {
    return <TypographyFallback scene={scene} style={style} width={width} height={height} />;
  }
  const src = asset(scene.media.src);
  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
      {scene.media.type === "video" ? (
        <OffthreadVideo
          src={src}
          muted
          style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${kb ? 1 + p * 0.06 : 1})` }}
        />
      ) : (
        <>
          {/* blurred fill for images whose aspect doesn't match */}
          <Img
            src={src}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", filter: "blur(40px) brightness(0.6)", transform: "scale(1.2)" }}
          />
          <Img
            src={src}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: `scale(${scale}) translate(${tx}%, ${ty}%)`,
            }}
          />
        </>
      )}
    </AbsoluteFill>
  );
};

const TypographyFallback: React.FC<{ scene: Scene; style: StyleProfile; width: number; height: number }> = ({ scene, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const word = (scene.keywords[0] || scene.text.split(" ").slice(0, 3).join(" ") || "").toUpperCase();
  const s = spring({ frame, fps, config: { damping: 14 } });
  const dark = isDark(style.background);
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at ${30 + random(scene.id) * 40}% 40%, ${style.accent}55, ${style.background} 70%)`,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <div
        style={{
          fontFamily: headingFont(style.headingFont),
          fontSize: style.aspect === "9:16" ? 120 : 140,
          fontWeight: 800,
          color: dark ? "#fff" : "#111",
          letterSpacing: 2,
          textAlign: "center",
          padding: 80,
          transform: `scale(${0.8 + s * 0.2})`,
          opacity: s,
          lineHeight: 1.05,
        }}
      >
        {word}
      </div>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ */
/* Title + chapter cards                                               */
/* ------------------------------------------------------------------ */

export const TitleScene: React.FC<SceneProps> = ({ scene, project }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const style = project.style;
  const s = spring({ frame, fps, config: { damping: 200 } });
  const line = interpolate(frame, [8, 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const dark = isDark(style.background);
  const archival = style.archetype === "archival";
  return (
    <AbsoluteFill
      style={{
        backgroundColor: archival ? "#0e1a2e" : style.background,
        justifyContent: "center",
        alignItems: "center",
        padding: 120,
      }}
    >
      <div style={{ textAlign: "center", opacity: s, transform: `translateY(${(1 - s) * 40}px)` }}>
        <div
          style={{
            fontFamily: headingFont(style.headingFont),
            fontSize: style.aspect === "9:16" ? 110 : 120,
            fontWeight: 800,
            color: archival || dark ? "#f4efe4" : "#111",
            lineHeight: 1.05,
            textTransform: style.headingFont === "impact" ? "uppercase" : undefined,
          }}
        >
          {scene.title}
        </div>
        <div style={{ height: 8, background: style.accent === "#1f3a68" ? "#c8a24a" : style.accent, width: `${line * 60}%`, margin: "36px auto 0", borderRadius: 4 }} />
      </div>
    </AbsoluteFill>
  );
};

export const ChapterScene: React.FC<SceneProps> = ({ scene, project }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const style = project.style;
  const chapterNo = project.scenes.filter((s, i) => s.kind === "chapter" && i <= project.scenes.indexOf(scene)).length;
  const s = spring({ frame, fps, config: { damping: 18 } });
  const bar = interpolate(frame, [0, 18], [0, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const archival = style.archetype === "archival";
  const navy = "#1f3a68";
  return (
    <AbsoluteFill style={{ backgroundColor: archival ? "#0b1424" : style.background, justifyContent: "center", alignItems: "center" }}>
      <div style={{ position: "absolute", left: 0, top: "50%", height: 6, width: `${bar * 100}%`, background: archival ? navy : style.accent, opacity: 0.6 }} />
      <div
        style={{
          background: archival ? navy : "transparent",
          padding: "40px 80px",
          transform: `scale(${0.9 + s * 0.1})`,
          opacity: s,
          textAlign: "center",
          border: archival ? "3px solid #c8a24a" : undefined,
        }}
      >
        <div style={{ fontFamily: FONTS.slab, fontVariant: "small-caps", letterSpacing: 8, fontSize: 40, color: archival ? "#c8a24a" : style.accent }}>
          {archival ? `Chapter ${toRoman(chapterNo)}` : `Part ${chapterNo}`}
        </div>
        <div
          style={{
            fontFamily: archival ? FONTS.slab : headingFont(style.headingFont),
            fontWeight: 800,
            fontSize: style.aspect === "9:16" ? 96 : 110,
            color: archival || isDark(style.background) ? "#f4efe4" : "#111",
            marginTop: 12,
            textTransform: style.headingFont === "impact" ? "uppercase" : undefined,
          }}
        >
          {scene.title}
        </div>
      </div>
    </AbsoluteFill>
  );
};

function toRoman(n: number): string {
  const map: [number, string][] = [
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let out = "";
  for (const [v, s] of map) while (n >= v) ((out += s), (n -= v));
  return out || "I";
}

/* ------------------------------------------------------------------ */
/* Quote card                                                          */
/* ------------------------------------------------------------------ */

export const QuoteScene: React.FC<SceneProps> = ({ scene, project }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const style = project.style;
  const q = scene.quote || { text: scene.text };
  const s = spring({ frame, fps, config: { damping: 200 } });
  const archival = style.archetype === "archival";
  const fg = archival || isDark(style.background) ? "#f4efe4" : "#151515";
  return (
    <AbsoluteFill style={{ backgroundColor: archival ? "#14110d" : style.background, justifyContent: "center", alignItems: "center", padding: 160 }}>
      <div style={{ maxWidth: 1400, opacity: s, transform: `translateY(${(1 - s) * 30}px)` }}>
        <div style={{ fontFamily: FONTS.slab, fontSize: 220, lineHeight: 0.6, color: archival ? "#c8a24a" : style.accent }}>“</div>
        <div style={{ fontFamily: FONTS.slab, fontSize: style.aspect === "9:16" ? 64 : 70, color: fg, lineHeight: 1.3, fontStyle: "italic" }}>{q.text}</div>
        {q.author && (
          <div style={{ fontFamily: FONTS.slab, fontVariant: "small-caps", letterSpacing: 4, fontSize: 40, color: archival ? "#c8a24a" : style.accent, marginTop: 40 }}>
            — {q.author}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ */
/* Map route                                                           */
/* ------------------------------------------------------------------ */

const TILE = 512;
function mercX(lon: number, z: number) {
  return ((lon + 180) / 360) * TILE * 2 ** z;
}
function mercY(lat: number, z: number) {
  const r = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * TILE * 2 ** z;
}

export function mapView(points: { lat: number; lon: number }[], w: number, h: number) {
  const xs0 = points.map((p) => mercX(p.lon, 0));
  const ys0 = points.map((p) => mercY(p.lat, 0));
  const minX = Math.min(...xs0),
    maxX = Math.max(...xs0),
    minY = Math.min(...ys0),
    maxY = Math.max(...ys0);
  const dx = Math.max(maxX - minX, 0.02),
    dy = Math.max(maxY - minY, 0.02);
  const z = Math.max(0, Math.min(14, Math.log2(Math.min((w * 0.6) / dx, (h * 0.6) / dy))));
  const zoom = Math.floor(z * 100) / 100;
  const cx = ((minX + maxX) / 2) * 2 ** zoom;
  const cy = ((minY + maxY) / 2) * 2 ** zoom;
  // invert center to lon/lat
  const lon = (cx / (TILE * 2 ** zoom)) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * cy) / (TILE * 2 ** zoom);
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  const project = (p: { lat: number; lon: number }) => ({
    x: mercX(p.lon, zoom) - cx + w / 2,
    y: mercY(p.lat, zoom) - cy + h / 2,
  });
  return { zoom, lat, lon, project };
}

export const MapScene: React.FC<SceneProps> = ({ scene, project, mapboxToken }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const style = project.style;
  const points = scene.map?.points || [];
  if (points.length === 0) return <AbsoluteFill style={{ background: style.background }} />;
  // Logical map size (Mapbox static max is 1280 per side, use @2x for sharpness)
  const k = Math.max(width, height) / 1280;
  const W = Math.round(width / k),
    H = Math.round(height / k);
  const view = mapView(points.length === 1 ? [points[0], { lat: points[0].lat + 2, lon: points[0].lon + 2 }] : points, W, H);
  const pts = points.map((p) => view.project(p));
  const dur = Math.max(1, scene.durationInFrames);
  const draw = interpolate(frame, [fps * 0.4, dur * 0.8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const zoomIn = interpolate(frame, [0, dur], [1.08, 1], { extrapolateRight: "clamp" });

  // path length for dash animation
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  const d = pts
    .map((p, i) => {
      if (i === 0) return `M${p.x},${p.y}`;
      const prev = pts[i - 1];
      const mx = (prev.x + p.x) / 2;
      const my = (prev.y + p.y) / 2 - Math.hypot(p.x - prev.x, p.y - prev.y) * 0.18;
      return `Q${mx},${my} ${p.x},${p.y}`;
    })
    .join(" ");
  len *= 1.08;

  // moving marker position along polyline (approx)
  const target = draw * len;
  let acc = 0;
  let marker = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) * 1.08;
    if (acc + seg >= target) {
      const f = (target - acc) / seg;
      marker = { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f };
      break;
    }
    acc += seg;
    marker = pts[i];
  }

  const mapStyle = style.archetype === "archival" ? "light-v11" : "dark-v11";
  const url = mapboxToken
    ? `https://api.mapbox.com/styles/v1/mapbox/${mapStyle}/static/${view.lon.toFixed(5)},${view.lat.toFixed(5)},${view.zoom.toFixed(2)},0/${W}x${H}@2x?access_token=${mapboxToken}&attribution=false&logo=false`
    : null;
  const routeColor = style.archetype === "archival" ? "#b3261e" : style.accent;
  const fg = mapboxToken && style.archetype === "archival" ? "#111" : "#fff";

  return (
    <AbsoluteFill style={{ backgroundColor: "#0a1622", overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${zoomIn})` }}>
        {url ? (
          <Img src={url} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <FallbackMapGrid view={view} W={W} H={H} />
        )}
        <svg viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
          <path d={d} fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={9} strokeDasharray={len} strokeDashoffset={len * (1 - draw)} strokeLinecap="round" />
          <path d={d} fill="none" stroke={routeColor} strokeWidth={5} strokeDasharray={len} strokeDashoffset={len * (1 - draw)} strokeLinecap="round" />
          {pts.map((p, i) => {
            const appear = spring({ frame: frame - (i === 0 ? 4 : (i / Math.max(1, pts.length - 1)) * (dur * 0.8 - fps * 0.4) + fps * 0.4), fps, config: { damping: 12 } });
            return (
              <g key={i} transform={`translate(${p.x},${p.y}) scale(${appear})`}>
                <circle r={14} fill={routeColor} opacity={0.25} />
                <circle r={7} fill={routeColor} stroke="#fff" strokeWidth={2.5} />
                <text y={-22} textAnchor="middle" fontFamily={FONTS.sans} fontWeight={800} fontSize={22} fill={fg} stroke={fg === "#fff" ? "#000" : "#fff"} strokeWidth={4} paintOrder="stroke">
                  {points[i].name}
                </text>
              </g>
            );
          })}
          {pts.length > 1 && draw > 0 && draw < 1 && <circle cx={marker.x} cy={marker.y} r={9} fill="#fff" stroke={routeColor} strokeWidth={4} />}
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const FallbackMapGrid: React.FC<{ view: ReturnType<typeof mapView>; W: number; H: number }> = ({ view, W, H }) => {
  // Graticule lines every N degrees projected with the same mercator view
  const span = 360 / 2 ** view.zoom;
  const step = span > 60 ? 20 : span > 20 ? 5 : span > 6 ? 2 : span > 2 ? 0.5 : 0.1;
  const lines: React.ReactNode[] = [];
  const lonMin = view.lon - span,
    lonMax = view.lon + span;
  const latMin = Math.max(-80, view.lat - span),
    latMax = Math.min(80, view.lat + span);
  for (let lon = Math.ceil(lonMin / step) * step; lon <= lonMax; lon += step) {
    const a = view.project({ lat: latMin, lon }),
      b = view.project({ lat: latMax, lon });
    lines.push(<line key={`lo${lon}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#1d3a52" strokeWidth={1} />);
  }
  for (let lat = Math.ceil(latMin / step) * step; lat <= latMax; lat += step) {
    const a = view.project({ lat, lon: lonMin }),
      b = view.project({ lat, lon: lonMax });
    lines.push(<line key={`la${lat}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#1d3a52" strokeWidth={1} />);
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", background: "radial-gradient(circle at 50% 45%, #12314a, #050d16 80%)" }}>
      {lines}
    </svg>
  );
};

/* ------------------------------------------------------------------ */
/* Stick figure scene                                                  */
/* ------------------------------------------------------------------ */

export const StickScene: React.FC<SceneProps> = ({ scene, project }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const style = project.style;
  const st = scene.stick || { emotion: "neutral", gesture: "idle", characters: 1 as const };
  const words = sceneWords(scene, fps);
  const t = frame / fps;
  const w = words.find((x) => t >= x.t && t < x.t + x.d);
  // lip sync: open/close within each word, using syllable-ish oscillation
  let talk = 0;
  if (w) {
    const local = (t - w.t) / Math.max(0.05, w.d);
    const syll = Math.max(1, Math.round(w.text.replace(/[^aeiouy]/gi, "").length * 0.8));
    talk = Math.abs(Math.sin(local * Math.PI * syll)) * 0.9;
  }
  const vertical = height > width;
  const size = vertical ? 560 : 420;
  const labelIn = spring({ frame: frame - 6, fps, config: { damping: 14 } });
  const label = st.label || scene.keywords[0];
  const ink = isDark(style.background) ? "#f2f2f2" : "#1b1b1b";
  return (
    <AbsoluteFill style={{ backgroundColor: style.background }}>
      {/* paper texture lines */}
      <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.08 }}>
        {Array.from({ length: 30 }).map((_, i) => (
          <line key={i} x1={0} x2="100%" y1={i * 60 + 40} y2={i * 60 + 40} stroke="#4a6fa5" strokeWidth={2} />
        ))}
      </svg>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: vertical ? 520 : 150, height: 6, background: ink, opacity: 0.15 }} />
      <AbsoluteFill style={{ flexDirection: vertical ? "column" : "row", justifyContent: "center", alignItems: "center", gap: vertical ? 40 : 120, paddingBottom: vertical ? 260 : 40 }}>
        {label && (
          <div
            style={{
              order: vertical ? 0 : 2,
              fontFamily: FONTS.hand,
              fontSize: vertical ? 96 : 110,
              color: ink,
              background: style.accent,
              padding: "20px 50px",
              borderRadius: 24,
              transform: `rotate(${-3 + random(scene.id) * 6}deg) scale(${labelIn})`,
              boxShadow: "8px 8px 0 rgba(0,0,0,0.15)",
              maxWidth: vertical ? 900 : 760,
              textAlign: "center",
              lineHeight: 1.05,
            }}
          >
            {label}
          </div>
        )}
        <div style={{ display: "flex", gap: 40, order: 1, alignItems: "flex-end" }}>
          <StickFigure frame={frame} fps={fps} emotion={st.emotion} gesture={st.gesture} talk={talk} color={ink} accent={style.accent} seed={scene.id} size={size} />
          {st.characters === 2 && (
            <StickFigure frame={frame + 7} fps={fps} emotion={st.emotion === "angry" ? "surprised" : "neutral"} gesture="idle" talk={0} color={ink} accent={style.accent} seed={scene.id + "2"} size={size * 0.9} flip />
          )}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ */
/* Diagrams                                                            */
/* ------------------------------------------------------------------ */

export const DiagramScene: React.FC<SceneProps> = ({ scene, project }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const style = project.style;
  const d = scene.diagram || { type: "comparison" as const, items: [] };
  const ink = isDark(style.background) ? "#f2f2f2" : "#1b1b1b";
  const vertical = height > width;

  if (d.type === "bars" && d.items.length) {
    const max = Math.max(...d.items.map((i) => i.value), 1);
    return (
      <AbsoluteFill style={{ backgroundColor: style.background, padding: vertical ? "200px 80px 520px" : "120px 200px 200px", justifyContent: "flex-end" }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 50, height: "100%" }}>
          {d.items.map((it, i) => {
            const g = spring({ frame: frame - i * 6, fps, config: { damping: 16 } });
            return (
              <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
                <div style={{ fontFamily: FONTS.hand, fontSize: 64, color: ink, opacity: g }}>{formatNum(it.value * g)}</div>
                <div style={{ width: "100%", height: `${(it.value / max) * 70 * g}%`, background: i === 0 ? style.accent : `${style.accent}${i % 2 ? "99" : "cc"}`, border: `5px solid ${ink}`, borderRadius: 12 }} />
                <div style={{ fontFamily: FONTS.hand, fontSize: 52, color: ink, marginTop: 16, textAlign: "center" }}>{it.label}</div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    );
  }

  if (d.type === "physics") {
    const t = frame / fps;
    const period = 1.6;
    const ph = (t % period) / period;
    const y = ph < 0.7 ? (ph / 0.7) ** 2 : 1 - Math.sin(((ph - 0.7) / 0.3) * Math.PI) * 0.25;
    const floor = vertical ? height - 700 : height - 220;
    const top = 180;
    return (
      <AbsoluteFill style={{ backgroundColor: style.background }}>
        <svg width={width} height={height}>
          <line x1={0} x2={width} y1={floor + 50} y2={floor + 50} stroke={ink} strokeWidth={6} />
          <circle cx={width / 2} cy={top + y * (floor - top)} r={50} fill={style.accent} stroke={ink} strokeWidth={6} />
          <g transform={`translate(${width / 2 + 120}, ${top + y * (floor - top) - 40})`}>
            <line x1={0} y1={0} x2={0} y2={120} stroke="#e0412f" strokeWidth={8} />
            <polygon points="-18,110 18,110 0,145" fill="#e0412f" />
            <text x={30} y={80} fontFamily={FONTS.hand} fontSize={56} fill={ink}>
              g
            </text>
          </g>
        </svg>
      </AbsoluteFill>
    );
  }

  // comparison
  const items = d.items.length >= 2 ? d.items : [{ label: scene.keywords[0] || "A", value: 1 }, { label: scene.keywords[1] || "B", value: 1 }];
  const a = spring({ frame, fps, config: { damping: 14 } });
  const b = spring({ frame: frame - 8, fps, config: { damping: 14 } });
  const vs = spring({ frame: frame - 14, fps, config: { damping: 8 } });
  const box = (label: string, s: number, color: string) => (
    <div
      style={{
        flex: 1,
        margin: 40,
        border: `6px solid ${ink}`,
        borderRadius: 28,
        background: color,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        fontFamily: FONTS.hand,
        fontSize: vertical ? 100 : 110,
        color: ink,
        transform: `scale(${s})`,
        textAlign: "center",
        padding: 30,
      }}
    >
      {label}
    </div>
  );
  return (
    <AbsoluteFill style={{ backgroundColor: style.background, flexDirection: vertical ? "column" : "row", padding: vertical ? "120px 40px 520px" : 80 }}>
      {box(items[0].label, a, `${style.accent}66`)}
      {box(items[1].label, b, "#8ecae666")}
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", paddingBottom: vertical ? 400 : 0 }}>
        <div style={{ fontFamily: FONTS.impact, fontSize: 140, color: "#e0412f", transform: `scale(${vs}) rotate(-8deg)`, textShadow: `6px 6px 0 ${ink}` }}>VS</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

function formatNum(n: number): string {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e4) return Math.round(n / 1e3) + "K";
  return n >= 100 ? Math.round(n).toString() : (Math.round(n * 10) / 10).toString();
}
