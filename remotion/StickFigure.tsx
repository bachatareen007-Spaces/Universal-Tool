import React from "react";
import { interpolate, random } from "remotion";
import type { Emotion, Gesture } from "../lib/types";

interface Props {
  frame: number;
  fps: number;
  emotion: Emotion;
  gesture: Gesture;
  /** 0..1 mouth openness from lip-sync. */
  talk: number;
  color?: string;
  accent?: string;
  flip?: boolean;
  seed?: string;
  size?: number;
}

/** Expressive SVG stick figure: emotions, blinking, lip-sync and gestures. */
export const StickFigure: React.FC<Props> = ({
  frame,
  fps,
  emotion,
  gesture,
  talk,
  color = "#1b1b1b",
  accent = "#f5b700",
  flip,
  seed = "a",
  size = 520,
}) => {
  const t = frame / fps;
  const bob = Math.sin(t * 2.2 + random(seed) * 6) * 4;
  const enter = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const blinkPhase = (t + random(seed + "b") * 3) % 3.4;
  const blink = blinkPhase > 3.25 ? 0.1 : 1;
  const sw = 7;

  // ----- arms (shoulder at 100,150) -----
  const sh = { x: 100, y: 150 };
  const arm = (angleDeg: number, elbowDeg: number, len = 52) => {
    const a = (angleDeg * Math.PI) / 180;
    const ex = sh.x + Math.cos(a) * len;
    const ey = sh.y + Math.sin(a) * len;
    const b = ((angleDeg + elbowDeg) * Math.PI) / 180;
    const hx = ex + Math.cos(b) * len * 0.9;
    const hy = ey + Math.sin(b) * len * 0.9;
    return `M${sh.x},${sh.y} L${ex},${ey} L${hx},${hy}`;
  };
  const wave = Math.sin(t * 9) * 25;
  const pump = Math.abs(Math.sin(t * 6)) * 20;
  let left = arm(130, -35, 46);
  let right = arm(50, 35, 46);
  switch (gesture) {
    case "point":
      right = arm(-10, -5, 58);
      left = arm(130, -35, 46);
      break;
    case "wave":
      right = arm(-60 + wave * 0.3, -40 + wave);
      break;
    case "shrug":
      left = arm(200, -80);
      right = arm(-20, 80);
      break;
    case "think":
      right = arm(80, -150, 50);
      break;
    case "celebrate":
      left = arm(-120 - pump, 10);
      right = arm(-60 + pump, -10);
      break;
    case "facepalm":
      right = arm(60, -160, 50);
      break;
    default: {
      const sway = Math.sin(t * 2) * 4;
      left = arm(130 + sway, -35, 46);
      right = arm(50 - sway, 35, 46);
    }
  }

  // ----- face -----
  const eyeY = 62;
  const eyes = (() => {
    if (emotion === "happy")
      return (
        <>
          <path d="M80,64 q6,-8 12,0" stroke={color} strokeWidth={5} fill="none" strokeLinecap="round" />
          <path d="M108,64 q6,-8 12,0" stroke={color} strokeWidth={5} fill="none" strokeLinecap="round" />
        </>
      );
    const r = emotion === "surprised" || emotion === "scared" ? 7 : 5;
    return (
      <>
        <ellipse cx={86} cy={eyeY} rx={r} ry={r * blink} fill={color} />
        <ellipse cx={114} cy={eyeY} rx={r} ry={r * blink} fill={color} />
      </>
    );
  })();
  const brows = (() => {
    switch (emotion) {
      case "angry":
        return (
          <>
            <path d="M76,48 L94,55" stroke={color} strokeWidth={5} strokeLinecap="round" />
            <path d="M124,48 L106,55" stroke={color} strokeWidth={5} strokeLinecap="round" />
          </>
        );
      case "sad":
      case "scared":
        return (
          <>
            <path d="M78,54 L94,48" stroke={color} strokeWidth={4} strokeLinecap="round" />
            <path d="M122,54 L106,48" stroke={color} strokeWidth={4} strokeLinecap="round" />
          </>
        );
      case "surprised":
        return (
          <>
            <path d="M78,46 q8,-6 16,0" stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" />
            <path d="M106,46 q8,-6 16,0" stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" />
          </>
        );
      case "thinking":
        return <path d="M106,48 L122,44" stroke={color} strokeWidth={4} strokeLinecap="round" />;
      default:
        return null;
    }
  })();
  const open = Math.max(0, Math.min(1, talk));
  const mouth = (() => {
    const cy = 86;
    if (emotion === "surprised" || emotion === "scared")
      return <ellipse cx={100} cy={cy} rx={7 + open * 2} ry={8 + open * 5} fill={color} />;
    const curve = emotion === "happy" ? 10 : emotion === "sad" || emotion === "angry" ? -8 : 2;
    if (open > 0.08) {
      return (
        <path
          d={`M86,${cy} Q100,${cy + curve + open * 14} 114,${cy} Q100,${cy + curve * 0.3 - 2} 86,${cy} Z`}
          fill={color}
        />
      );
    }
    return <path d={`M86,${cy} Q100,${cy + curve} 114,${cy}`} stroke={color} strokeWidth={5} fill="none" strokeLinecap="round" />;
  })();

  const legSwing = gesture === "celebrate" ? Math.sin(t * 12) * 8 : 0;

  return (
    <svg
      width={size}
      height={size * 1.4}
      viewBox="0 0 200 280"
      style={{
        overflow: "visible",
        transform: `translateY(${bob + (1 - enter) * 60}px) scaleX(${flip ? -1 : 1})`,
        opacity: enter,
      }}
    >
      {/* head */}
      <circle cx={100} cy={70} r={40} fill="#fff" stroke={color} strokeWidth={sw} />
      {eyes}
      {brows}
      {mouth}
      {emotion === "sad" && <path d="M120,70 q3,10 0,14 q-3,-4 0,-14" fill="#5aa9ff" opacity={0.8} />}
      {emotion === "thinking" && (
        <g opacity={0.9}>
          <circle cx={160} cy={30} r={6} fill="none" stroke={accent} strokeWidth={4} />
          <circle cx={176} cy={10} r={10} fill="none" stroke={accent} strokeWidth={4} />
        </g>
      )}
      {/* body */}
      <path d="M100,110 L100,200" stroke={color} strokeWidth={sw} strokeLinecap="round" />
      <path d={left} stroke={color} strokeWidth={sw} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d={right} stroke={color} strokeWidth={sw} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {/* legs */}
      <path d={`M100,200 L${78 - legSwing},270`} stroke={color} strokeWidth={sw} strokeLinecap="round" />
      <path d={`M100,200 L${122 + legSwing},270`} stroke={color} strokeWidth={sw} strokeLinecap="round" />
    </svg>
  );
};
