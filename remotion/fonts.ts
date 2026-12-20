import { useEffect, useState } from "react";
import { continueRender, delayRender } from "remotion";
import type { HeadingFont } from "../lib/types";

// Open-source fonts copied to public/fonts by scripts/setup-assets.mjs (works offline).
const FILES: [family: string, file: string, weight: string][] = [
  ["UVT Slab", "roboto-slab-latin-400-normal.woff2", "400"],
  ["UVT Slab", "roboto-slab-latin-700-normal.woff2", "700"],
  ["UVT Slab", "roboto-slab-latin-800-normal.woff2", "800"],
  ["UVT Sans", "inter-latin-400-normal.woff2", "400"],
  ["UVT Sans", "inter-latin-600-normal.woff2", "600"],
  ["UVT Sans", "inter-latin-800-normal.woff2", "800"],
  ["UVT Impact", "anton-latin-400-normal.woff2", "400"],
  ["UVT Hand", "patrick-hand-latin-400-normal.woff2", "400"],
];

export const FONTS = {
  slab: `"UVT Slab", "Roboto Slab", Rockwell, Georgia, serif`,
  sans: `"UVT Sans", Inter, "Segoe UI", Arial, sans-serif`,
  impact: `"UVT Impact", Anton, Impact, "Arial Black", sans-serif`,
  hand: `"UVT Hand", "Patrick Hand", "Comic Sans MS", cursive`,
};

export function headingFont(f: HeadingFont): string {
  return FONTS[f] ?? FONTS.sans;
}

const cache = new Map<string, Promise<void>>();

function loadAll(base: string): Promise<void> {
  if (typeof document === "undefined" || typeof FontFace === "undefined") return Promise.resolve();
  let p = cache.get(base);
  if (!p) {
    p = Promise.all(
      FILES.map(async ([family, file, weight]) => {
        try {
          const face = new FontFace(family, `url(${base}/fonts/${file}) format("woff2")`, { weight });
          await face.load();
          document.fonts.add(face);
        } catch {
          /* fall back to system fonts in the stack */
        }
      }),
    ).then(() => undefined);
    cache.set(base, p);
  }
  return p;
}

/** Blocks rendering until the fonts are loaded (never fails the render). */
export function useFonts(base: string) {
  const [handle] = useState(() => delayRender("Loading fonts", { timeoutInMilliseconds: 20000 }));
  useEffect(() => {
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        continueRender(handle);
      }
    };
    const t = setTimeout(finish, 8000);
    loadAll(base).finally(() => {
      clearTimeout(t);
      finish();
    });
  }, [base, handle]);
}
