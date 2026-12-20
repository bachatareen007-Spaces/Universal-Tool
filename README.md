# Universal Video Making Tool

Paste any YouTube link + your script → get a finished video in the same style, with free voiceover, copyright-free music, auto-fetched visuals, subtitles and a YouTube upload pack. Runs locally on `http://localhost:3000`, **no paid API keys required**.

## Quick start (Windows)

1. Install [Node.js 20+](https://nodejs.org/).
2. Double-click **`start.bat`**. First run installs everything, builds the studio and opens your browser.
3. The **demo project** ("Why Ants Survive Any Fall") is preloaded: open *3 · Preview & Export* and press play.

macOS / Linux: `./start.sh`. Developers: `npm install && npm run dev`.

## The 3-step studio

| Tab | What you do |
| --- | --- |
| **1 · Style & Script** | Paste a reference YouTube URL → **Analyze Video Style** (transcript, words per minute, cut pace, hook pattern, captions, archetype). If YouTube blocks the fetch, open *“Or paste reference transcript / style notes”*, or click one of the 4 presets: **Stick-Figure Explainer**, **Archival History Documentary**, **Modern Travel / Infrastructure**, **Fast Viral Short**. Paste your script, click **Clean Pasted Script** (strips `[0:00 – 1:15]`, `[VISUAL: …]`, `NARRATOR:` and turns section titles into `# Chapter` headers), then **⚡ 1-Click Build, Fetch Visuals & Preview →**. |
| **2 · Scenes, Voice & Music** | Every scene has **Swap Media** (search Wikimedia Commons, Openverse, Pexels, Pixabay or upload your own `.mp4`/`.jpg`), **Duplicate**, **Delete**, reorder, re-voice, stick-figure emotion/gesture, diagram data, map route, and an optional **fal.ai video** toggle (off by default; it never spends credits unless you press Generate). Pick a voice + speed, **Generate All Voiceovers**, choose music, set Voice/Music/SFX volume and auto-ducking. |
| **3 · Preview & Export** | Live Remotion preview, **Export 1080p MP4**, **Fast Draft Preview** (half-res, quick), **Open Output Folder**, `.srt` subtitles, `chapters.txt`, and the **YouTube pack** (title, description, tags, chapters, music & media credits) with 1-click copy. |

## Script syntax

```text
# Chapter Title                         → chapter card (+ YouTube chapter)
Normal paragraphs                       → narrated scenes, split by the style's cut pace
[map: London 51.507 -0.128, Paris 48.857 2.352]   → animated route (next paragraph is narrated over it)
> "Quote text" — Author                 → quote card
[year: 1914]                            → navy year badge (also auto-detected in archival style)
[stick: happy wave]                     → stick-figure emotion + gesture
[diagram: auto]                         → comparison / bar / physics diagram for the next paragraph
[media: pyramids of giza]               → custom visual search words
```

## Free by default

- **Voice:** Microsoft Edge neural TTS (no key) with English, Hindi and Urdu voices. Optional OpenAI, ElevenLabs or fal.ai TTS in Settings.
- **Music:** 4 built-in tracks synthesised by `scripts/setup-assets.mjs` (original, CC0), Jamendo search (free `JAMENDO_CLIENT_ID`), or upload `.mp3`/`.wav`. Music is automatically ducked under the narration.
- **Visuals:** Wikimedia Commons + Openverse need no key. Free Pexels / Pixabay keys add stock photos **and videos**. Without any visual, scenes fall back to animated typography.
- **Maps:** offline animated grid map by default; add `MAPBOX_ACCESS_TOKEN` for real map backgrounds.

All keys live in `.env.local` (edit from the **Settings** tab).

## Where files go

- `episodes/<project>/` project.json, downloaded media, voiceovers, music
- `output/<project>/` `video-1080p.mp4`, `draft-preview.mp4`, `subtitles.srt`, `chapters.txt`, `youtube-*.txt`, `credits.txt`, `render.log`

## Notes

- The first MP4 export downloads Remotion's headless Chrome (~100 MB) once. Offline machines can set `REMOTION_BROWSER_EXECUTABLE` to an existing Chrome headless shell.
- `npm run render:test` renders the demo end-to-end (`-- --draft` for a quick half-res render).
- `npm run typecheck`, `npm run build`.
- Remotion is free for individuals and small teams; check the [Remotion license](https://www.remotion.dev/license) if you use it in a larger company.
