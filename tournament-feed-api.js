"use strict";

const MAX_EVENTS = 100;
const MAX_TEXT = 160;
const STATUSES = new Set(["ongoing", "upcoming", "completed"]);

function cleanText(value) {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_TEXT)
    : "";
}

function normalizeTournament(event) {
  if (!event || typeof event !== "object" || Array.isArray(event)) return null;
  const id = cleanText(String(event.id || ""));
  const title = cleanText(event.title);
  const game = cleanText(event.game);
  const status = cleanText(event.status).toLowerCase();
  if (!id || !title || !game || !STATUSES.has(status)) return null;
  const startTime = typeof event.startTime === "string" && Number.isFinite(Date.parse(event.startTime))
    ? new Date(event.startTime).toISOString() : null;
  const endTime = typeof event.endTime === "string" && Number.isFinite(Date.parse(event.endTime))
    ? new Date(event.endTime).toISOString() : null;
  return {
    id, title, game, status, startTime, endTime,
    description: cleanText(event.description),
    result: status === "completed" ? cleanText(event.result) : ""
  };
}

function createTournamentFeedHandler({ env = process.env, fetchImpl = fetch } = {}) {
  return async function handleTournamentFeed(req, res) {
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
      return send(405, { status: "error", events: [], message: "Method Not Allowed" });
    }
    const rawUrl = env.TOURNAMENT_FEED_URL;
    const token = env.TOURNAMENT_FEED_TOKEN;
    if (!rawUrl || !token) {
      return send(503, { status: "unconfigured", events: [], message: "Tournament feed is not configured." });
    }
    let feedUrl;
    try {
      feedUrl = new URL(rawUrl);
      if (feedUrl.protocol !== "https:") throw new Error("HTTPS required");
    } catch {
      return send(503, { status: "unconfigured", events: [], message: "Tournament provider URL must use HTTPS." });
    }
    try {
      const upstream = await fetchImpl(feedUrl, {
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000)
      });
      if (!upstream.ok) return send(502, { status: "unavailable", events: [], message: "Tournament provider is temporarily unavailable." });
      if (!(upstream.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
        return send(502, { status: "unavailable", events: [], message: "Tournament provider returned an unsupported response." });
      }
      const payload = await upstream.json();
      const sourceEvents = Array.isArray(payload) ? payload : payload && Array.isArray(payload.events) ? payload.events : null;
      if (!sourceEvents) return send(502, { status: "unavailable", events: [], message: "Tournament provider response format is invalid." });
      const events = sourceEvents.slice(0, MAX_EVENTS).map(normalizeTournament).filter(Boolean);
      return send(200, { status: "connected", events });
    } catch {
      return send(502, { status: "unavailable", events: [], message: "Tournament information could not be loaded." });
    }
  };
}

module.exports = { createTournamentFeedHandler, normalizeTournament };
