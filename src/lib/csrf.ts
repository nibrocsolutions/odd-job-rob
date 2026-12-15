export function rejectCrossSite(request: Request): Response | null {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return null;
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  if (site == null) {
    const origin = request.headers.get("origin");
    if (origin && origin !== "null") return null;
  }
  return new Response("Blocked", { status: 403 });
}

export function requestOrigin(request: Request): string | null {
  const site = request.headers.get("sec-fetch-site");
  if (site != null && site !== "same-origin" && site !== "none") return null;
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}
