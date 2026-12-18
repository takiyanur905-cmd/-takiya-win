"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createTournamentFeedHandler, normalizeTournament } = require("../tournament-feed-api");

function response() {
  return {
    status: 0, headers: {}, body: "",
    writeHead(status, headers) { this.status = status; this.headers = { ...this.headers, ...headers }; },
    setHeader(name, value) { this.headers[name] = value; },
    end(body) { this.body = body || ""; }
  };
}
function request(method = "GET") { return Object.assign(new EventEmitter(), { method }); }

test("accepts only complete tournament records with known statuses", () => {
  const event = normalizeTournament({
    id: "cup-1", title: "Takiya Cup", game: "Quick Math", status: "completed",
    result: "Winner: Player A", startTime: "2026-12-18T10:00:00Z"
  });
  assert.equal(event.status, "completed");
  assert.equal(event.result, "Winner: Player A");
  assert.equal(normalizeTournament({ id: "x", title: "Unknown", game: "Game", status: "cancelled" }), null);
});

test("fails closed until a secure provider is configured", async () => {
  const res = response();
  await createTournamentFeedHandler({ env: {} })(request(), res);
  assert.equal(res.status, 503);
  assert.equal(JSON.parse(res.body).status, "unconfigured");
});

test("normalizes provider data and hides results for non-completed events", async () => {
  const res = response();
  await createTournamentFeedHandler({
    env: { TOURNAMENT_FEED_URL: "https://events.example/feed", TOURNAMENT_FEED_TOKEN: "secret" },
    fetchImpl: async () => ({
      ok: true, headers: { get: () => "application/json" },
      json: async () => ({ events: [
        { id: "a", title: "Open", game: "Quick Math", status: "upcoming", result: "not published" },
        { id: "b", title: "Final", game: "Quick Challenge", status: "completed", result: "Winner A" }
      ] })
    })
  })(request(), res);
  assert.equal(res.status, 200);
  const events = JSON.parse(res.body).events;
  assert.equal(events[0].result, "");
  assert.equal(events[1].result, "Winner A");
});

test("rejects unsupported methods and non-JSON provider responses", async () => {
  const handler = createTournamentFeedHandler({
    env: { TOURNAMENT_FEED_URL: "https://events.example/feed", TOURNAMENT_FEED_TOKEN: "secret" },
    fetchImpl: async () => ({ ok: true, headers: { get: () => "text/html" } })
  });
  const invalid = response();
  await handler(request(), invalid);
  assert.equal(invalid.status, 502);
  const method = response();
  await handler(request("POST"), method);
  assert.equal(method.status, 405);
  assert.equal(method.headers.Allow, "GET, HEAD");
});
