// Exit code 1 when the production build is missing or older than the source files.
import fs from "node:fs";
import path from "node:path";
const id = ".next/BUILD_ID";
if (!fs.existsSync(id)) process.exit(1);
let newest = 0;
const walk = (d) => {
  if (!fs.existsSync(d)) return;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f);
    else newest = Math.max(newest, fs.statSync(f).mtimeMs);
  }
};
["app", "components", "lib", "remotion"].forEach(walk);
process.exit(newest > fs.statSync(id).mtimeMs ? 1 : 0);
