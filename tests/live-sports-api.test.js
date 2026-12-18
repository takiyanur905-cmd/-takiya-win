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
