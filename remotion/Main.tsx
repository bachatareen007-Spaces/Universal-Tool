import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  random,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { sceneStarts, sceneWords } from "../lib/script";
import type { Project, Scene, VideoProps } from "../lib/types";
import { FONTS, headingFont, useFonts } from "./fonts";
import { ChapterScene, DiagramScene, MapScene, MediaScene, QuoteScene, StickScene, TitleScene, type SceneProps } from "./scenes";

const SCENES: Record<Scene["kind"], React.FC<SceneProps>> = {
  media: MediaScene,
  chapter: ChapterScene,
  quote: QuoteScene,
  map: MapScene,
  stick: StickScene,
  diagram: DiagramScene,
  title: TitleScene,
};

const GRADE: Record<string, string> = {
  none: "none",
  monochrome: "grayscale(1) contrast(1.15) brightness(0.95) sepia(0.12)",
  warm: "sepia(0.25) saturate(1.2) contrast(1.05)",
  teal: "saturate(1.15) contrast(1.08) hue-rotate(-8deg)",
};

export const UniversalVideo: React.FC<VideoProps> = ({ project, mapboxToken, assetBase = "" }) => {
  const { fps } = useVideoConfig();
  useFonts(assetBase);
  const starts = useMemo(() => sceneStarts(project), [project]);
  const asset = useMemo(
    () => (src: string) => (src.startsWith("/") ? `${assetBase}${src}` : src),
    [assetBase],
  );
  const speech = useMemo(
    () =>
      project.scenes
        .map((s, i) => {
          if (!s.text) return null;
          const len = s.audio?.durationSec ? s.audio.durationSec * fps : Math.max(1, s.durationInFrames - 0.35 * fps);
          return [starts[i], starts[i] + len] as [number, number];
        })
        .filter(Boolean) as [number, number][],
    [project, starts, fps],
  );
  const style = project.style;
  const mix = project.mix;
  const grade = GRADE[style.grade] ?? "none";

  return (
    <AbsoluteFill style={{ backgroundColor: style.background }}>
      <AbsoluteFill style={{ filter: grade }}>
        {project.scenes.map((scene, i) => {
          const Comp = SCENES[scene.kind] ?? MediaScene;
          return (
            <Sequence key={scene.id} from={starts[i]} durationInFrames={Math.max(1, scene.durationInFrames)} name={`${i + 1}. ${scene.kind}`}>
              <SceneTransition index={i} duration={scene.durationInFrames}>
                <Comp scene={scene} index={i} project={project} asset={asset} mapboxToken={mapboxToken} />
              </SceneTransition>
            </Sequence>
          );
        })}
      </AbsoluteFill>
      {style.filmGrain && <FilmGrain />}
      {style.grade === "monochrome" && <Vignette />}

      {/* Badges + credits sit above the grade so the navy year cards keep their colour */}
      {project.scenes.map((scene, i) =>
        (scene.year && style.showYearBadges) || (scene.media?.credit && scene.kind === "media") ? (
          <Sequence key={`ov-${scene.id}`} from={starts[i]} durationInFrames={Math.max(1, scene.durationInFrames)} layout="none">
            {scene.year && style.showYearBadges && <YearBadge year={scene.year} project={project} />}
            {scene.media?.credit && scene.kind === "media" && <SourceCredit text={`${scene.media.credit}${scene.media.source ? ` · ${scene.media.source}` : ""}`} />}
          </Sequence>
        ) : null,
      )}

      {/* Captions above the grade so they stay crisp */}
      {style.captionStyle !== "none" &&
        project.scenes.map((scene, i) =>
          scene.text && scene.kind !== "quote" ? (
            <Sequence key={`cap-${scene.id}`} from={starts[i]} durationInFrames={Math.max(1, scene.durationInFrames)} layout="none">
              <Captions scene={scene} project={project} />
            </Sequence>
          ) : null,
        )}

      {/* Voiceover */}
      {project.scenes.map((scene, i) =>
        scene.audio?.src ? (
          <Sequence key={`vo-${scene.id}`} from={starts[i]} durationInFrames={Math.max(1, scene.durationInFrames)} layout="none">
            <Audio src={asset(scene.audio.src)} volume={mix.voice} />
          </Sequence>
        ) : null,
      )}

      {/* Transition SFX on chapter + title cards */}
      {mix.sfx > 0 &&
        project.scenes.map((scene, i) =>
          scene.kind === "chapter" || scene.kind === "title" || scene.kind === "map" ? (
            <Sequence key={`sfx-${scene.id}`} from={Math.max(0, starts[i] - 6)} durationInFrames={Math.round(fps * 1.5)} layout="none">
              <Audio src={asset("/sfx/whoosh.wav")} volume={mix.sfx * 0.8} />
            </Sequence>
          ) : null,
        )}

      {/* Music with auto-ducking */}
      {project.music?.src && <Music src={asset(project.music.src)} project={project} speech={speech} />}
    </AbsoluteFill>
  );
};

const Music: React.FC<{ src: string; project: Project; speech: [number, number][] }> = ({ src, project, speech }) => {
  const { durationInFrames, fps } = useVideoConfig();
  const mix = project.mix;
  return (
    <Audio
      src={src}
      loop
      volume={(f) => {
        let duck = 0;
        if (mix.ducking) {
          for (const [s, e] of speech) {
            if (f < s - 10 || f > e + 15) continue;
            duck = Math.max(duck, interpolate(f, [s - 10, s, e, e + 15], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
          }
        }
        const fadeIn = interpolate(f, [0, fps], [0, 1], { extrapolateRight: "clamp" });
        const fadeOut = interpolate(f, [durationInFrames - fps * 2, durationInFrames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return mix.music * (1 - duck * (1 - mix.duckTo)) * fadeIn * fadeOut;
      }}
    />
  );
};

const SceneTransition: React.FC<{ index: number; duration: number; children: React.ReactNode }> = ({ index, duration, children }) => {
  const frame = useCurrentFrame();
  const fadeIn = index === 0 ? 1 : interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" });
  const fadeOut = interpolate(frame, [duration - 4, duration], [1, 0.85], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ opacity: Math.min(fadeIn, fadeOut) }}>{children}</AbsoluteFill>;
};

const YearBadge: React.FC<{ year: string; project: Project }> = ({ year, project }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 5, fps, config: { damping: 16 } });
  const vertical = project.style.aspect === "9:16";
  return (
    <div
      style={{
        position: "absolute",
        top: vertical ? 220 : 70,
        left: vertical ? "50%" : 80,
        transform: `translateX(${vertical ? "-50%" : "0"}) translateY(${(1 - s) * -30}px)`,
        opacity: s,
        background: "#1f3a68",
        color: "#f4efe4",
        fontFamily: FONTS.slab,
        fontWeight: 800,
        fontSize: 64,
        padding: "10px 34px",
        border: "3px solid #c8a24a",
        letterSpacing: 4,
        boxShadow: "0 8px 30px rgba(0,0,0,0.5)",
      }}
    >
      {year}
    </div>
  );
};

const SourceCredit: React.FC<{ text: string }> = ({ text }) => (
  <div
    style={{
      position: "absolute",
      right: 40,
      top: 34,
      fontFamily: FONTS.slab,
      fontVariant: "small-caps",
      fontSize: 22,
      letterSpacing: 2,
      color: "rgba(255,255,255,0.75)",
      textShadow: "0 1px 4px rgba(0,0,0,0.9)",
      maxWidth: 700,
      textAlign: "right",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    }}
  >
    {text.toLowerCase()}
  </div>
);

const FilmGrain: React.FC = () => {
  const frame = useCurrentFrame();
  const seed = Math.floor(frame / 2);
  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "overlay", opacity: 0.22 }}>
      <svg width="100%" height="100%">
        <filter id={`grain${seed % 8}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={seed % 8} stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#grain${seed % 8})`} />
      </svg>
      {/* occasional scratch */}
      {random(`s${seed}`) > 0.85 && <div style={{ position: "absolute", top: 0, bottom: 0, left: `${random(`x${seed}`) * 100}%`, width: 2, background: "rgba(255,255,255,0.6)" }} />}
    </AbsoluteFill>
  );
};

const Vignette: React.FC = () => <AbsoluteFill style={{ pointerEvents: "none", background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.55) 100%)" }} />;

const Captions: React.FC<{ scene: Scene; project: Project }> = ({ scene, project }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const style = project.style;
  const words = useMemo(() => sceneWords(scene, fps), [scene, fps]);
  const highlight = luminance(style.accent) < 110 ? "#f2c94c" : style.accent;
  const t = frame / fps;
  const vertical = height > width;
  if (!words.length) return null;
  let idx = words.findIndex((w) => t >= w.t && t < w.t + w.d);
  if (idx < 0) idx = t < words[0].t ? 0 : words.length - 1;

  if (style.captionStyle === "kinetic") {
    const size = balanced(words.length, 3);
    const g = Math.floor(idx / size);
    const group = words.slice(g * size, g * size + size);
    const groupStart = group[0].t * fps;
    const pop = spring({ frame: frame - groupStart, fps, config: { damping: 10, stiffness: 220 } });
    return (
      <AbsoluteFill style={{ justifyContent: vertical ? "flex-end" : "flex-end", alignItems: "center", paddingBottom: vertical ? height * 0.3 : 110, pointerEvents: "none" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: "0 26px",
            maxWidth: width * 0.86,
            transform: `scale(${0.7 + pop * 0.3})`,
          }}
        >
          {group.map((w, i) => {
            const active = g * size + i === idx;
            return (
              <span
                key={i}
                style={{
                  fontFamily: headingFont(style.headingFont === "slab" ? "impact" : style.headingFont === "sans" ? "impact" : style.headingFont),
                  fontSize: vertical ? 110 : 96,
                  textTransform: "uppercase",
                  color: active ? highlight : "#fff",
                  WebkitTextStroke: "4px #000",
                  paintOrder: "stroke fill",
                  textShadow: "0 8px 0 rgba(0,0,0,0.6)",
                  lineHeight: 1.1,
                  transform: active ? "scale(1.08) rotate(-2deg)" : undefined,
                  display: "inline-block",
                }}
              >
                {w.text.replace(/[,.;:]$/, "")}
              </span>
            );
          })}
        </div>
      </AbsoluteFill>
    );
  }

  // subtitle style
  const size = balanced(words.length, vertical ? 5 : 8);
  const g = Math.floor(idx / size);
  const group = words.slice(g * size, g * size + size);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: vertical ? height * 0.22 : 70, pointerEvents: "none" }}>
      <div
        style={{
          background: "rgba(0,0,0,0.62)",
          padding: "14px 28px",
          borderRadius: 12,
          maxWidth: width * 0.8,
          textAlign: "center",
          fontFamily: FONTS.sans,
          fontWeight: 600,
          fontSize: vertical ? 54 : 46,
          lineHeight: 1.3,
          color: "#fff",
        }}
      >
        {group.map((w, i) => (
          <span key={i} style={{ color: g * size + i === idx ? highlight : "#fff" }}>
            {w.text}{" "}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** Group size that avoids a lonely last word (e.g. 9 words / max 8 -> groups of 5). */
function balanced(n: number, max: number): number {
  const groups = Math.ceil(n / max);
  return Math.max(1, Math.ceil(n / Math.max(1, groups)));
}

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  if (h.length < 6) return 255;
  return parseInt(h.slice(0, 2), 16) * 0.299 + parseInt(h.slice(2, 4), 16) * 0.587 + parseInt(h.slice(4, 6), 16) * 0.114;
}
