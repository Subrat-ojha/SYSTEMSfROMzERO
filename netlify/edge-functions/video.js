// Netlify port of site/worker.js.
//
// The MP4s are not part of the deploy: they live on the "videos" release of the public repo.
// GitHub answers range requests but labels every download application/octet-stream and as an
// attachment, and Safari (macOS and iOS) won't play a video labelled that way. So this function
// fetches the video from GitHub, passes the browser's Range header through, and answers with the
// right type. Posters (.jpg) and captions (.vtt) stay in the deploy, so they are served by the
// static assets and <track> gets them from the site's own origin.
//
// A remade video replaces its release file under the same URL, so nothing here is cached.

const RELEASE = "https://github.com/arunav-bhattacharya/systems-from-zero/releases/download/videos/";

export default async function handler(request) {
  const url = new URL(request.url);
  const name = url.pathname.split("/").pop();
  // Posters and captions fall through to the static assets.
  if (!name.endsWith(".mp4") || !/^[a-z0-9-]+\.mp4$/.test(name)) return;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }

  let range = request.headers.get("Range");
  // GitHub's storage refuses suffix ranges ("the last N bytes"), which some players use to read
  // the end of an MP4. Ask for one byte to learn the size, then turn the suffix into a real range.
  const suffix = /^bytes=-(\d+)$/.exec((range || "").trim());
  if (suffix) {
    const probe = await fetch(RELEASE + name, { headers: { Range: "bytes=0-0" }, redirect: "follow" });
    const total = Number((probe.headers.get("Content-Range") || "").split("/")[1]);
    if (!total) return new Response("Video unavailable", { status: 502 });
    range = `bytes=${Math.max(0, total - Number(suffix[1]))}-${total - 1}`;
  }

  const upstream = await fetch(RELEASE + name, {
    method: request.method,
    headers: range ? { Range: range } : {},
    redirect: "follow",
  });

  if (upstream.status === 416) {
    const headers = { "Accept-Ranges": "bytes" };
    const contentRange = upstream.headers.get("Content-Range");
    if (contentRange) headers["Content-Range"] = contentRange;
    return new Response(null, { status: 416, headers });
  }
  if (upstream.status !== 200 && upstream.status !== 206) {
    return new Response(upstream.status === 404 ? "No such video" : "Video unavailable", {
      status: upstream.status === 404 ? 404 : 502,
    });
  }

  const headers = new Headers();
  headers.set("Content-Type", "video/mp4");
  headers.set("Accept-Ranges", "bytes");
  // A remade video keeps its URL, so let browsers keep a copy for an hour, not a day.
  headers.set("Cache-Control", "public, max-age=3600");
  for (const h of ["Content-Length", "Content-Range", "ETag", "Last-Modified"]) {
    const value = upstream.headers.get(h);
    if (value) headers.set(h, value);
  }

  return new Response(request.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    headers,
  });
}
