// Netlify publishes dist/, a copy of the committed web/ build with the MP4s left out.
// They are proxied from the GitHub release by netlify/edge-functions/video.js, the same way
// site/worker.js does it on Cloudflare (web/.assetsignore keeps them out of that deploy).
import { cp, rm, readdir } from "node:fs/promises";
import { join } from "node:path";

await rm("dist", { recursive: true, force: true });
await cp("web", "dist", { recursive: true });

const video = join("dist", "video");
let dropped = 0;
for (const file of await readdir(video)) {
  if (file.endsWith(".mp4")) {
    await rm(join(video, file));
    dropped++;
  }
}

console.log(`dist/ ready: ${dropped} mp4 files left out (they are proxied from the GitHub release)`);
