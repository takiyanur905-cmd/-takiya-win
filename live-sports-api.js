"use strict";

const MAX_EVENTS = 100;
const MAX_TEXT = 120;

function cleanText(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\\u0000-\\u001f\\u007f]/g, "").trim().slice(0, MAX_TEXT);
}

function normalizeEvent(event) {
  if (!event || typeof event !== "object" || Array.isArray(event)) return null;
  const id = cleanText(String(event.id || ""));
  const sport = cleanText(event.sport);
  const competition = cleanText(event.competition);
  const home = cleanText(event.home);
  const away = cleanText(event.away);
  const status = cleanText(event.status);
  if (!id || !sport || !competition || !home || !away || !status) return null;

  const startTime = typeof event.startTime === "string" && Number.isFinite(Date.parse(event.startTime))
    ? new Date(event.startTime).toISOString()
    : null;
  const score = cleanText(event.score);
  return { id, sport, competition, home, away, status, startTime, score };
}

function createLiveSportsHandler({ env = process.env, fetchImpl = fetch } = {}) {
  return async function handleLiveSports(req, res) {
    const send = (status, payload) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      });
      res.end(req.method === "HEAD" ? undefined : JSON.stringify(payload));
    };

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.setHeader("Allow", "GET, HEAD");
      return send(405, { status: "error", error: "Method Not Allowed" });
    }

    const rawUrl = env.LIVE_SPORTS_FEED_URL;
    const token = env.LIVE_SPORTS_FEED_TOKEN;
    if (!rawUrl || !token) {
      return send(503, { status: "unconfigured", events: [], message: "Live sports data provider is not configured." });
    }

    let feedUrl;
    try {
      feedUrl = new URL(rawUrl);
      if (feedUrl.protocol !== "https:") throw new Error("HTTPS required");
    } catch {
      return send(503, { status: "unconfigured", events: [], message: "Live sports provider URL must use HTTPS." });
    }

    try {
      const upstream = await fetchImpl(feedUrl, {
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000)
      });
      if (!upstream.ok) return send(502, { status: "unavailable", events: [], message: "Live sports provider is temporarily unavailable." });
      const contentType = upstream.headers.get("content-type") || "";
      if (!contentType.toLowerCase().includes("application/json")) {
        return send(502, { status: "unavailable", events: [], message: "Live sports provider returned an unsupported response." });
      }
      const payload = await upstream.json();
      const sourceEvents = Array.isArray(payload) ? payload : payload && Array.isArray(payload.events) ? payload.events : null;
      if (!sourceEvents) return send(502, { status: "unavailable", events: [], message: "Live sports provider response format is invalid." });
      const events = sourceEvents.slice(0, MAX_EVENTS).map(normalizeEvent).filter(Boolean);
      return send(200, { status: "connected", events });
    } catch {
      return send(502, { status: "unavailable", events: [], message: "Live sports data could not be loaded." });
    }
  };
}

module.exports = { createLiveSportsHandler, normalizeEvent };
