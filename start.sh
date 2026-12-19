#!/usr/bin/env bash
# macOS / Linux launcher (Windows users: double-click start.bat)
set -e
cd "$(dirname "$0")"
[ -f .env.local ] || cp .env.example .env.local
[ -d node_modules/next ] || npm install --no-fund --no-audit
[ -f public/music/ambient.wav ] || node scripts/setup-assets.mjs
npx next build
( sleep 4; (xdg-open http://localhost:3000 || open http://localhost:3000) >/dev/null 2>&1 ) &
npx next start -p 3000
