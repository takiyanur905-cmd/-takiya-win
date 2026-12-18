"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { createBusinessPaymentWebhookHandler } = require("../business-payment-webhooks");

function request({ method = "POST", body = { event: "test" }, headers = {} } = {}) {
  return Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
    method,
    headers: { "content-type": "application/json", ...headers }
  });
}
function response() {
  return {
    headers: {}, statusCode: null, body: "",
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    writeHead(s, h = {}) { this.statusCode = s; for (const [k, v] of Object.entries(h)) this.headers[k.toLowerCase()] = v; },
    end(v = "") { this.body = v; }
  };
}
const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "server-only-test-key" };

test("provider webhook fails closed when no official verifier is configured", async () => {
  let calls = 0;
  const handler = createBusinessPaymentWebhookHandler({ env, fetchImpl: async () => { calls++; throw new Error("must not call"); } });
  const res = response();
  await handler(request(), res, "bkash");
  assert.equal(res.statusCode, 503);
  assert.equal(calls, 0);
});

test("invalid provider signature is rejected and no receipt is stored", async () => {
  let calls = 0;
  const handler = createBusinessPaymentWebhookHandler({
    env, adapters: { bkash: { verifyAndNormalize: async () => ({ verified: false }) } },
    fetchImpl: async () => { calls++; throw new Error("must not call"); }
  });
  const res = response();
  await handler(request(), res, "bkash");
  assert.equal(res.statusCode, 401);
  assert.equal(calls, 0);
});

test("verified callback stores only a sanitized audit receipt", async () => {
  let stored;
  const handler = createBusinessPaymentWebhookHandler({
    env,
    adapters: { nagad: { verifyAndNormalize: async ({ rawBody }) => {
      assert.equal(rawBody.toString(), JSON.stringify({ event: "test" }));
      return { verified: true, eventId: "evt-1001", eventType: "payment.updated" };
    } } },
    fetchImpl: async (url, options) => {
      assert.equal(String(url).includes("/rest/v1/business_payment_provider_events"), true);
      assert.equal(options.method, "POST");
      assert.equal(options.headers.Prefer, "resolution=ignore-duplicates,return=representation");
      stored = JSON.parse(options.body);
      return { ok: true, json: async () => [{ id: 1 }] };
    }
  });
  const res = response();
  await handler(request(), res, "nagad");
  assert.equal(res.statusCode, 200);
  assert.deepEqual(stored, {
    provider: "nagad", provider_event_id: "evt-1001",
    event_type: "payment.updated", signature_verified: true
  });
  assert.equal("status" in stored, false);
  assert.equal("amount" in stored, false);
  assert.equal("rawBody" in stored, false);
  assert.deepEqual(JSON.parse(res.body), { received: true, duplicate: false, receiptStored: true });
});

test("duplicate provider event is acknowledged without creating a second receipt", async () => {
  const handler = createBusinessPaymentWebhookHandler({
    env,
    adapters: { rocket: { verifyAndNormalize: async () => ({ verified: true, eventId: "evt-repeat", eventType: "transfer.notice" }) } },
    fetchImpl: async () => ({ ok: true, json: async () => [] })
  });
  const res = response();
  await handler(request(), res, "rocket");
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { received: true, duplicate: true, receiptStored: false });
});

test("oversized provider webhook is rejected before verification", async () => {
  let verified = false;
  const handler = createBusinessPaymentWebhookHandler({
    env, adapters: { bkash: { verifyAndNormalize: async () => { verified = true; return { verified: true, eventId: "e", eventType: "x" }; } } }
  });
  const req = Object.assign(Readable.from([Buffer.alloc(17 * 1024, 65)]), {
    method: "POST", headers: { "content-type": "application/json" }
  });
  const res = response();
  await handler(req, res, "bkash");
  assert.equal(res.statusCode, 413);
  assert.equal(verified, false);
});


test("webhook rejects unsupported methods before reading or verifying a callback", async () => {
  let verified = false;
  const handler = createBusinessPaymentWebhookHandler({
    env,
    adapters: { bkash: { verifyAndNormalize: async () => { verified = true; return { verified: true, eventId: "e", eventType: "x" }; } } }
  });
  const req = request({ method: "GET" });
  const res = response();
  await handler(req, res, "bkash");
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.allow, "POST");
  assert.equal(verified, false);
});

test("verified adapter output with missing event identifiers is rejected", async () => {
  let stored = false;
  const handler = createBusinessPaymentWebhookHandler({
    env,
    adapters: { bkash: { verifyAndNormalize: async () => ({ verified: true, eventId: "  ", eventType: "payment.updated" }) } },
    fetchImpl: async () => { stored = true; throw new Error("must not store"); }
  });
  const res = response();
  await handler(request(), res, "bkash");
  assert.equal(res.statusCode, 400);
  assert.equal(stored, false);
});

test("database receipt failure returns a retryable server error", async () => {
  const handler = createBusinessPaymentWebhookHandler({
    env,
    adapters: { nagad: { verifyAndNormalize: async () => ({ verified: true, eventId: "evt-db-fail", eventType: "payment.updated" }) } },
    fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({}) })
  });
  const res = response();
  await handler(request(), res, "nagad");
  assert.equal(res.statusCode, 503);
  assert.deepEqual(JSON.parse(res.body), { error: "Could not store verified provider event receipt" });
});
