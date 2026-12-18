"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createLiveSportsHandler, normalizeEvent } = require("../live-sports-api");

function response() {
  return {
    status: 0, headers: {}, body: "",
    writeHead(status, headers) { this.status = status; this.headers = { ...this.headers, ...headers }; },
    setHeader(name, value) { this.headers[name] = value; },
    end(body) { this.body = body || ""; }
  };
}
function request(method = "GET") { return Object.assign(new EventEmitter(), { method }); }

test("normalizes only complete event records and strips control characters", () => {
  const event = normalizeEvent({
    id: "match-1", sport: "Football", competition: "League",
    home: "Home\u0000 FC", away: "Away FC", status: "Live",
    score: "1-0", startTime: "2026-12-18T10:00:00Z"
  });
  assert.equal(event.home, "Home FC");
  assert.equal(event.score, "1-0");
  assert.equal(event.startTime, "2026-12-18T10:00:00.000Z");
  assert.equal(normalizeEvent({ id: "incomplete" }), null);
});

test("fails closed when provider credentials are absent", async () => {
  const res = response();
  await createLiveSportsHandler({ env: {} })(request(), res);
  assert.equal(res.status, 503);
  assert.equal(JSON.parse(res.body).status, "unconfigured");
});

test("rejects non-HTTPS provider URLs", async () => {
  const res = response();
  await createLiveSportsHandler({ env: { LIVE_SPORTS_FEED_URL: "http://example.com/feed", LIVE_SPORTS_FEED_TOKEN: "secret" } })(request(), res);
  assert.equal(res.status, 503);
});

test("returns normalized verified provider events", async () => {
  let requestOptions;
  const fetchImpl = async (url, options) => {
    requestOptions = options;
    return { ok: true, headers: { get: () => "application/json" }, json: async () => ({ events: [{
      id: "m1", sport: "Football", competition: "League", home: "A", away: "B", status: "Live", score: "2-1"
    }] }) };
  };
  const res = response();
  await createLiveSportsHandler({
    env: { LIVE_SPORTS_FEED_URL: "https://sports.example/feed", LIVE_SPORTS_FEED_TOKEN: "secret" },
    fetchImpl
  })(request(), res);
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(res.body).events[0].score, "2-1");
  assert.equal(requestOptions.headers.Authorization, "Bearer secret");
});

test("rejects invalid provider payloads and unsupported methods", async () => {
  const handler = createLiveSportsHandler({
    env: { LIVE_SPORTS_FEED_URL: "https://sports.example/feed", LIVE_SPORTS_FEED_TOKEN: "secret" },
    fetchImpl: async () => ({ ok: true, headers: { get: () => "text/html" }, json: async () => ({}) })
  });
  const bad = response();
  await handler(request(), bad);
  assert.equal(bad.status, 502);
  const method = response();
  await handler(request("POST"), method);
  assert.equal(method.status, 405);
  assert.equal(method.headers.Allow, "GET, HEAD");
});

test("sanitizes provider text, rejects incomplete rows, and caps feed size", async () => {
  const rows = Array.from({ length: 105 }, (_, index) => ({
    id: String(index), sport: "Football", competition: "League",
    home: index === 0 ? "Home\u0000 FC" : "Home", away: "Away", status: "Live"
  }));
  rows.push({ id: "bad", sport: "Football" });
  const res = response();
  await createLiveSportsHandler({
    env: { LIVE_SPORTS_FEED_URL: "https://sports.example/feed", LIVE_SPORTS_FEED_TOKEN: "secret" },
    fetchImpl: async () => ({
      ok: true, headers: { get: () => "application/json" },
      json: async () => ({ events: rows })
    })
  })(request(), res);
  const events = JSON.parse(res.body).events;
  assert.equal(events.length, 100);
  assert.equal(events[0].home, "Home FC");
  assert.equal(events.some(event => event.id === "bad"), false);
  assert.equal(res.headers["Cache-Control"], "no-store");
});

test("fails closed on provider network errors", async () => {
  const res = response();
  await createLiveSportsHandler({
    env: { LIVE_SPORTS_FEED_URL: "https://sports.example/feed", LIVE_SPORTS_FEED_TOKEN: "secret" },
    fetchImpl: async () => { throw new Error("network failure"); }
  })(request(), res);
  assert.equal(res.status, 502);
  assert.equal(JSON.parse(res.body).status, "unavailable");
});

test("HEAD returns headers without a response body", async () => {
  let requested = false;
  const res = response();
  await createLiveSportsHandler({
    env: { LIVE_SPORTS_FEED_URL: "https://sports.example/feed", LIVE_SPORTS_FEED_TOKEN: "secret" },
    fetchImpl: async () => {
      requested = true;
      return { ok: true, headers: { get: () => "application/json" }, json: async () => ({ events: [] }) };
    }
  })(request("HEAD"), res);
  assert.equal(requested, true);
  assert.equal(res.status, 200);
  assert.equal(res.body, "");
  assert.match(res.headers["Content-Type"], /application\/json/);
});

test("rejects malformed JSON and upstream server errors without exposing provider details", async () => {
  const env = { LIVE_SPORTS_FEED_URL: "https://sports.example/feed", LIVE_SPORTS_FEED_TOKEN: "secret" };
  for (const fetchImpl of [
    async () => ({ ok: false, headers: { get: () => "application/json" } }),
    async () => ({ ok: true, headers: { get: () => "application/json" }, json: async () => { throw new Error("private upstream detail"); } }),
    async () => ({ ok: true, headers: { get: () => "application/json" }, json: async () => ({ unexpected: [] }) })
  ]) {
    const res = response();
    await createLiveSportsHandler({ env, fetchImpl })(request(), res);
    assert.equal(res.status, 502);
    assert.equal(JSON.parse(res.body).status, "unavailable");
    assert.equal(res.body.includes("private upstream detail"), false);
  }
});

test("truncates provider fields and discards invalid timestamps", () => {
  const event = normalizeEvent({
    id: "event", sport: "S".repeat(200), competition: "League",
    home: "Home", away: "Away", status: "Live",
    score: "1".repeat(200), startTime: "not-a-date"
  });
  assert.equal(event.sport.length, 120);
  assert.equal(event.score.length, 120);
  assert.equal(event.startTime, null);
});
