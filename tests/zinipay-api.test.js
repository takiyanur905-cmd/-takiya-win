"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { createZiniPayHandlers } = require("../zinipay-api");

const userId = "11111111-2222-4333-8444-555555555555";
const transactionId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const env = {
  BUSINESS_PAYMENT_ZINIPAY_ENABLED: "true",
  ZINIPAY_API_KEY: "server-only-zinipay-test-key",
  ZINIPAY_API_BASE_URL: "https://api.zinipay.com",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "public-test-key",
  SUPABASE_SERVICE_ROLE_KEY: "server-only-supabase-key",
  TAKIYA_PUBLIC_URL: "https://takiya.example"
};
const body = { amount: "250.00", idempotency_key: "zinipay-idempotency-001" };

function request({ method = "POST", headers = {}, body: data = body } = {}) {
  return Object.assign(Readable.from([Buffer.from(JSON.stringify(data))]), {
    method, headers: { "content-type": "application/json", ...headers }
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
function authResponse() { return { ok: true, json: async () => ({ id: userId, email: "member@example.com", user_metadata: { full_name: "Takiya Member" } }) }; }
function rateResponse() { return { ok: true, json: async () => true }; }
function jsonResponse(payload, status = 200) { return { ok: status >= 200 && status < 300, status, json: async () => payload }; }

test("ZiniPay is disabled unless every production setting is explicitly configured", async () => {
  let calls = 0;
  const handlers = createZiniPayHandlers({ env: { ...env, BUSINESS_PAYMENT_ZINIPAY_ENABLED: "false" }, fetchImpl: async () => { calls++; throw new Error("must not call"); } });
  const res = response();
  await handlers.handleCreate(request({ headers: { authorization: "Bearer session-token" } }), res);
  assert.equal(res.statusCode, 503);
  assert.equal(calls, 0);
});

test("ZiniPay remains disabled when no explicit merchant API base URL is configured", async () => {
  let calls = 0;
  const handlers = createZiniPayHandlers({
    env: { ...env, ZINIPAY_API_BASE_URL: undefined },
    fetchImpl: async () => { calls++; throw new Error("must not call"); }
  });
  const res = response();
  await handlers.handleCreate(request({ headers: { authorization: "Bearer session-token" } }), res);
  assert.equal(res.statusCode, 503);
  assert.equal(calls, 0);
});

test("invoice creation requires an authenticated user", async () => {
  const handlers = createZiniPayHandlers({ env, fetchImpl: async () => { throw new Error("must not call"); } });
  const res = response();
  await handlers.handleCreate(request(), res);
  assert.equal(res.statusCode, 401);
});

test("invoice creation persists a pending record and returns only the trusted hosted checkout URL", async () => {
  const calls = [];
  const transaction = { id: transactionId, user_id: userId, provider: "zinipay", action: "payment", amount: "250.00", status: "created" };
  const handlers = createZiniPayHandlers({
    env,
    fetchImpl: async (url, options = {}) => {
      const path = new URL(url).pathname;
      calls.push({ path, url: String(url), options });
      if (path === "/auth/v1/user") return authResponse();
      if (path === "/rest/v1/rpc/consume_business_payment_rate_limit") return rateResponse();
      if (path === "/rest/v1/business_payment_transactions" && !options.method) return jsonResponse([]);
      if (path === "/rest/v1/business_payment_transactions" && options.method === "POST") return jsonResponse([transaction], 201);
      if (path === "/v1/payment/create") return jsonResponse({ status: true, payment_url: "https://secure.zinipay.com/payment/INV-123" });
      if (path === "/rest/v1/business_payment_transactions" && options.method === "PATCH") return jsonResponse([{ ...transaction, status: "pending", provider_reference: "INV-123" }]);
      throw new Error("Unexpected request " + path);
    }
  });
  const res = response();
  await handlers.handleCreate(request({ headers: { authorization: "Bearer verified-user-session" } }), res);
  assert.equal(res.statusCode, 201);
  const payload = JSON.parse(res.body);
  assert.equal(payload.invoice_id, "INV-123");
  assert.equal(payload.payment_url, "https://secure.zinipay.com/payment/INV-123");
  assert.equal(payload.reused, false);
  const insert = calls.find(x => x.path === "/rest/v1/business_payment_transactions" && x.options.method === "POST");
  const inserted = JSON.parse(insert.options.body);
  assert.equal(inserted.provider, "zinipay");
  assert.equal(inserted.status, "created");
  assert.equal(inserted.amount, "250.00");
  const create = calls.find(x => x.path === "/v1/payment/create");
  assert.equal(create.options.headers["zini-api-key"], env.ZINIPAY_API_KEY);
  assert.equal(JSON.parse(create.options.body).amount, 250);
  assert.equal(JSON.parse(create.options.body).metadata.takiya_transaction_id, transactionId);
  assert.equal(JSON.stringify(create.options.body).includes(env.ZINIPAY_API_KEY), false);
});

test("invoice creation rejects a payment URL outside the official hosted checkout domain", async () => {
  let patched;
  const transaction = { id: transactionId, user_id: userId, provider: "zinipay", action: "payment", amount: "250.00", status: "created" };
  const handlers = createZiniPayHandlers({
    env,
    fetchImpl: async (url, options = {}) => {
      const path = new URL(url).pathname;
      if (path === "/auth/v1/user") return authResponse();
      if (path.includes("consume_business_payment_rate_limit")) return rateResponse();
      if (path === "/rest/v1/business_payment_transactions" && !options.method) return jsonResponse([]);
      if (path === "/rest/v1/business_payment_transactions" && options.method === "POST") return jsonResponse([transaction], 201);
      if (path === "/v1/payment/create") return jsonResponse({ status: true, payment_url: "https://evil.example/payment/INV-123" });
      if (options.method === "PATCH") { patched = JSON.parse(options.body); return jsonResponse([{ ...transaction, ...patched }]); }
      throw new Error("Unexpected request " + path);
    }
  });
  const res = response();
  await handlers.handleCreate(request({ headers: { authorization: "Bearer session" } }), res);
  assert.equal(res.statusCode, 502);
  assert.equal(patched.status, "failed");
});

test("verification keeps pending invoices uncredited", async () => {
  const transaction = { id: transactionId, user_id: userId, provider: "zinipay", provider_reference: "INV-123", amount: "250.00", status: "pending" };
  let patched = false;
  const handlers = createZiniPayHandlers({
    env,
    fetchImpl: async (url, options = {}) => {
      const path = new URL(url).pathname;
      if (path === "/auth/v1/user") return authResponse();
      if (path === "/rest/v1/rpc/consume_business_payment_rate_limit") return rateResponse();
      if (path === "/rest/v1/business_payment_transactions") return jsonResponse([transaction]);
      if (path === "/v1/payment/verify") return jsonResponse({ invoice_id: "INV-123", amount: 250, status: "PENDING" });
      if (options.method === "PATCH") patched = true;
      throw new Error("Unexpected request " + path);
    }
  });
  const res = response();
  await handlers.handleVerify(request({ headers: { authorization: "Bearer session" }, body: { invoice_id: "INV-123" } }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).status, "PENDING");
  assert.equal(patched, false);
});

test("verified completed invoice is the only path that marks a payment succeeded", async () => {
  const transaction = { id: transactionId, user_id: userId, provider: "zinipay", provider_reference: "INV-123", amount: "250.00", status: "pending" };
  let patch;
  const handlers = createZiniPayHandlers({
    env,
    now: () => new Date("2026-12-18T12:00:00.000Z"),
    fetchImpl: async (url, options = {}) => {
      const path = new URL(url).pathname;
      if (path === "/auth/v1/user") return authResponse();
      if (path === "/rest/v1/rpc/consume_business_payment_rate_limit") return rateResponse();
      if (path === "/rest/v1/business_payment_transactions" && !options.method) return jsonResponse([transaction]);
      if (path === "/v1/payment/verify") return jsonResponse({ invoice_id: "INV-123", amount: 250, status: "COMPLETED", payment_method: "bkash", transaction_id: "ZINI-TXN-99" });
      if (path === "/rest/v1/business_payment_transactions" && options.method === "PATCH") {
        patch = JSON.parse(options.body);
        return jsonResponse([{ ...transaction, ...patch }]);
      }
      throw new Error("Unexpected request " + path);
    }
  });
  const res = response();
  await handlers.handleVerify(request({ headers: { authorization: "Bearer session" }, body: { invoice_id: "INV-123" } }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).status, "COMPLETED");
  assert.equal(patch.status, "succeeded");
  assert.equal(patch.provider_transaction_id, "ZINI-TXN-99");
  assert.equal(patch.verified_at, "2026-12-18T12:00:00.000Z");
});

test("amount mismatch from provider never marks the transaction succeeded", async () => {
  const transaction = { id: transactionId, user_id: userId, provider: "zinipay", provider_reference: "INV-123", amount: "250.00", status: "pending" };
  let patched = false;
  const handlers = createZiniPayHandlers({
    env,
    fetchImpl: async (url, options = {}) => {
      const path = new URL(url).pathname;
      if (path === "/auth/v1/user") return authResponse();
      if (path === "/rest/v1/rpc/consume_business_payment_rate_limit") return rateResponse();
      if (path === "/rest/v1/business_payment_transactions") return jsonResponse([transaction]);
      if (path === "/v1/payment/verify") return jsonResponse({ invoice_id: "INV-123", amount: 1, status: "COMPLETED", transaction_id: "ZINI-TXN-99" });
      if (options.method === "PATCH") patched = true;
      throw new Error("Unexpected request " + path);
    }
  });
  const res = response();
  await handlers.handleVerify(request({ headers: { authorization: "Bearer session" }, body: { invoice_id: "INV-123" } }), res);
  assert.equal(res.statusCode, 409);
  assert.equal(patched, false);
});


test("invoice verification is rate-limited before database or provider lookup", async () => {
  let downstreamCalls = 0;
  const handlers = createZiniPayHandlers({
    env,
    fetchImpl: async (url) => {
      const path = new URL(url).pathname;
      if (path === "/auth/v1/user") return authResponse();
      if (path === "/rest/v1/rpc/consume_business_payment_rate_limit") return { ok: true, json: async () => false };
      downstreamCalls++;
      throw new Error("invoice lookup must not run after rate limit");
    }
  });
  const res = response();
  await handlers.handleVerify(request({
    headers: { authorization: "Bearer session" },
    body: { invoice_id: "INV-123" }
  }), res);
  assert.equal(res.statusCode, 429);
  assert.equal(res.headers["retry-after"], "900");
  assert.equal(downstreamCalls, 0);
});
