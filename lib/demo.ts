import { recomputeDurations, scriptToScenes } from "./script";
import { BUILTIN_TRACKS, DEFAULT_MIX, DEFAULT_VOICE, STYLE_PRESETS } from "./styles";
import type { Project } from "./types";

export const DEMO_SCRIPT = `# The Big Question
Why does a tiny ant survive a fall that would hurt a human? It sounds impossible, but the answer is surprisingly simple.

# Size Changes Everything
Imagine shrinking yourself down to the size of an ant. Your weight drops much faster than your surface area. Air resistance wins, and you float down gently.

An ant weighs 3 milligrams while a person weighs 70000000 milligrams.

> Nature uses the laws of physics, not luck. — A curious scientist

# A Journey Across the World
[map: London 51.507 -0.128, Cairo 30.044 31.236, Mumbai 19.076 72.877]
From London to Cairo to Mumbai, every insect on the planet plays by these same rules.

# The Takeaway
So next time you see an ant fall, don't panic. Small creatures live in a completely different physical world. Thanks for watching!`;

export function buildDemoProject(): Project {
  const style = { ...STYLE_PRESETS["stick-figure"] };
  const now = new Date().toISOString();
  const project: Project = {
    id: "demo",
    title: "Why Ants Survive Any Fall",
    createdAt: now,
    updatedAt: now,
    fps: 30,
    style,
    script: DEMO_SCRIPT,
    scenes: scriptToScenes(DEMO_SCRIPT, style, 30, "Why Ants Survive Any Fall"),
    voice: { ...DEFAULT_VOICE, voice: "en-US-AndrewNeural" },
    music: { id: BUILTIN_TRACKS[0].id, title: BUILTIN_TRACKS[0].title, src: BUILTIN_TRACKS[0].src, credit: "Universal Video Tool (procedural, royalty-free)", license: "CC0" },
    mix: { ...DEFAULT_MIX },
  };
  return recomputeDurations(project);
}
