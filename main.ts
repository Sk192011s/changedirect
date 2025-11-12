// main.ts — simple Deno Deploy video proxy (no token)
addEventListener("fetch", (event) => {
  event.respondWith(handleRequest(event.request));
});

async function handleRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);

  // Root message
  if (url.pathname === "/") {
    return new Response("Deno video proxy is running", {
      status: 200,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  // Only allow /video endpoint
  if (url.pathname !== "/video") {
    return new Response("Not found", { status: 404 });
  }

  // Get ?src=
  const src = url.searchParams.get("src");
  if (!src) {
    return new Response("Missing src parameter", { status: 400 });
  }

  // Only allow HTTPS sources
  if (!src.startsWith("https://")) {
    return new Response("Invalid src (must start with https://)", { status: 400 });
  }

  // Pass Range header (for video seeking)
  const range = req.headers.get("range");
  const upstreamHeaders: Record<string, string> = {};
  if (range) upstreamHeaders["range"] = range;

  // Fetch the real video file from original source
  const upstreamResp = await fetch(src, {
    headers: upstreamHeaders,
    method: "GET",
  });

  // If the upstream returns error
  if (!upstreamResp.ok && upstreamResp.status !== 206) {
    return new Response(`Upstream error: ${upstreamResp.status}`, {
      status: 502,
    });
  }

  // Prepare headers for browser
  const headers = new Headers();

  // Keep content type from original file
  const ct = upstreamResp.headers.get("content-type") || "video/mp4";
  headers.set("Content-Type", ct);

  // Keep content length, range info
  const cl = upstreamResp.headers.get("content-length");
  if (cl) headers.set("Content-Length", cl);

  const acceptRanges = upstreamResp.headers.get("accept-ranges");
  if (acceptRanges) headers.set("Accept-Ranges", acceptRanges);

  const contentRange = upstreamResp.headers.get("content-range");
  if (contentRange) headers.set("Content-Range", contentRange);

  // Disable caching
  headers.set("Cache-Control", "no-store");

  // Allow video playback on your site
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Range");

  // Stream response body
  return new Response(upstreamResp.body, {
    status: upstreamResp.status,
    headers,
  });
}
