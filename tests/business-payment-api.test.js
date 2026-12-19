"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { createBusinessPaymentRecordHandler } = require("../business-payment-api");

function makeRequest({ method = "POST", headers = {}, body = {} } = {}) {
  return Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
    method,
    headers: { "content-type": "application/json", ...headers }
  });
}

function makeResponse() {
  return {
    headers: {},
    statusCode: null,
    body: "",
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    writeHead(status, headers = {}) {
      this.statusCode = status;
      for (const [name, value] of Object.entries(headers)) this.headers[name.toLowerCase()] = value;
    },
    end(value = "") { this.body = value; }
  };
}

const enabledEnv = {
  BUSINESS_PAYMENT_RECORDS_ENABLED: "true",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "public-test-key",
  SUPABASE_SERVICE_ROLE_KEY: "server-only-test-key"
};

const validBody = {
  provider: "bkash",
  action: "payment",
  amount: "125.50",
  idempotency_key: "test-idempotency-key-001",
  description: "Business service payment"
};

test("record endpoint is disabled unless explicitly enabled", async () => {
  let calls = 0;
  const handler = createBusinessPaymentRecordHandler({
    env: { ...enabledEnv, BUSINESS_PAYMENT_RECORDS_ENABLED: "false" },
    fetchImpl: async () => { calls++; throw new Error("must not call network"); }
  });
  const res = makeResponse();
  await handler(makeRequest({ headers: { authorization: "Bearer test-user-token" }, body: validBody }), res);
  assert.equal(res.statusCode, 503);
  assert.equal(calls, 0);
});

test("record endpoint rejects requests without a user session", async () => {
  const handler = createBusinessPaymentRecordHandler({ env: enabledEnv });
  const res = makeResponse();
  await handler(makeRequest({ body: validBody }), res);
  assert.equal(res.statusCode, 401);
});

test("record endpoint rejects invalid amount before calling Supabase", async () => {
  let calls = 0;
  const handler = createBusinessPaymentRecordHandler({
    env: enabledEnv,
    fetchImpl: async () => { calls++; throw new Error("must not call network"); }
  });
  const res = makeResponse();
  await handler(makeRequest({
    headers: { authorization: "Bearer test-user-token" },
    body: { ...validBody, amount: "-5" }
  }), res);
  assert.equal(res.statusCode, 400);
  assert.equal(calls, 0);
});

test("payment amounts retain exact decimal precision without floating-point rounding", async () => {
  const exactAmount = "9999999999999999.99";
  let insertedAmount = null;
  const handler = createBusinessPaymentRecordHandler({
    env: enabledEnv,
    fetchImpl: async (url, options = {}) => {
      if (String(url).includes("/auth/v1/user")) {
        return { ok: true, json: async () => ({ id: "11111111-2222-4333-8444-555555555555" }) };
      }
      if (String(url).includes("/rpc/consume_business_payment_rate_limit")) {
        return { ok: true, json: async () => true };
      }
      if (!options.method) return { ok: true, json: async () => [] };
      insertedAmount = JSON.parse(options.body).amount;
      return { ok: true, status: 201, json: async () => [{ id: "exact-amount", amount: insertedAmount, status: "created" }] };
    }
  });
  const res = makeResponse();
  await handler(makeRequest({
    headers: { authorization: "Bearer verified-user-token" },
    body: { ...validBody, amount: exactAmount }
  }), res);
  assert.equal(res.statusCode, 201);
  assert.equal(insertedAmount, exactAmount);
});

test("authenticated record is created in created state, never marked paid", async () => {
  const calls = [];
  const userId = "11111111-2222-4333-8444-555555555555";
  const record = {
    id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    status: "created",
    provider: "bkash",
    action: "payment",
    amount: "125.50",
    currency: "BDT",
    description: validBody.description
  };
  const handler = createBusinessPaymentRecordHandler({
    env: enabledEnv,
    fetchImpl: async (url, options = {}) => {
      calls.push({ url: String(url), options });
      if (String(url).includes("/auth/v1/user")) {
        return { ok: true, json: async () => ({ id: userId }) };
      }
      if (String(url).includes("/rpc/consume_business_payment_rate_limit")) {
        assert.deepEqual(JSON.parse(options.body), { p_user_id: userId, p_limit: 8, p_window_seconds: 900 });
        return { ok: true, json: async () => true };
      }
      if (!options.method) return { ok: true, json: async () => [] };
      return { ok: true, status: 201, json: async () => [record] };
    }
  });
  const res = makeResponse();
  await handler(makeRequest({
    headers: { authorization: "Bearer verified-user-token" },
    body: validBody
  }), res);

  assert.equal(res.statusCode, 201);
  const payload = JSON.parse(res.body);
  assert.equal(payload.transaction.status, "created");
  assert.equal(payload.reused, false);
  assert.equal(calls.length, 4);
  assert.equal(calls[1].url.includes("/rpc/consume_business_payment_rate_limit"), true);
  assert.equal(calls[3].options.method, "POST");
  assert.equal(calls[3].options.headers.Authorization, `Bearer ${enabledEnv.SUPABASE_SERVICE_ROLE_KEY}`);
  const inserted = JSON.parse(calls[3].options.body);
  assert.equal(inserted.user_id, userId);
  assert.equal(inserted.currency, "BDT");
  assert.equal(inserted.status, "created");
  assert.equal("provider_transaction_id" in inserted, false);
});

test("matching idempotency key reuses the existing record", async () => {
  const existing = {
    id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    status: "created",
    provider: "bkash",
    action: "payment",
    amount: "125.50",
    description: validBody.description
  };
  let insertAttempted = false;
  const handler = createBusinessPaymentRecordHandler({
    env: enabledEnv,
    fetchImpl: async (url, options = {}) => {
      if (String(url).includes("/auth/v1/user")) {
        return { ok: true, json: async () => ({ id: "11111111-2222-4333-8444-555555555555" }) };
      }
      if (String(url).includes("/rpc/consume_business_payment_rate_limit")) {
        return { ok: true, json: async () => true };
      }
      if (options.method === "POST") insertAttempted = true;
      return { ok: true, json: async () => [existing] };
    }
  });
  const res = makeResponse();
  await handler(makeRequest({
    headers: { authorization: "Bearer verified-user-token" },
    body: validBody
  }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).reused, true);
  assert.equal(insertAttempted, false);
});

test("idempotency key cannot be reused with different payment details", async () => {
  const existing = {
    id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    status: "created",
    provider: "bkash",
    action: "payment",
    amount: "125.50",
    description: "A different description"
  };
  const handler = createBusinessPaymentRecordHandler({
    env: enabledEnv,
    fetchImpl: async (url) => {
      if (String(url).includes("/auth/v1/user")) {
        return { ok: true, json: async () => ({ id: "11111111-2222-4333-8444-555555555555" }) };
      }
      if (String(url).includes("/rpc/consume_business_payment_rate_limit")) {
        return { ok: true, json: async () => true };
      }
      return { ok: true, json: async () => [existing] };
    }
  });
  const res = makeResponse();
  await handler(makeRequest({
    headers: { authorization: "Bearer verified-user-token" },
    body: validBody
  }), res);
  assert.equal(res.statusCode, 409);
});

test("rate-limited account cannot create or look up payment records", async () => {
  let transactionRequests = 0;
  const handler = createBusinessPaymentRecordHandler({
    env: enabledEnv,
    fetchImpl: async (url) => {
      if (String(url).includes("/auth/v1/user")) {
        return { ok: true, json: async () => ({ id: "11111111-2222-4333-8444-555555555555" }) };
      }
      if (String(url).includes("/rpc/consume_business_payment_rate_limit")) {
        return { ok: true, json: async () => false };
      }
      transactionRequests++;
      throw new Error("transaction request must not run after rate limit");
    }
  });
  const res = makeResponse();
  await handler(makeRequest({
    headers: { authorization: "Bearer verified-user-token" },
    body: validBody
  }), res);
  assert.equal(res.statusCode, 429);
  assert.equal(res.headers["retry-after"], "900");
  assert.equal(transactionRequests, 0);
});

test("rate limiter failure blocks payment record creation", async () => {
  let transactionRequests = 0;
  const handler = createBusinessPaymentRecordHandler({
    env: enabledEnv,
    fetchImpl: async (url) => {
      if (String(url).includes("/auth/v1/user")) {
        return { ok: true, json: async () => ({ id: "11111111-2222-4333-8444-555555555555" }) };
      }
      if (String(url).includes("/rpc/consume_business_payment_rate_limit")) {
        return { ok: false, status: 500, json: async () => ({}) };
      }
      transactionRequests++;
      throw new Error("transaction request must not run when rate limiter fails");
    }
  });
  const res = makeResponse();
  await handler(makeRequest({
    headers: { authorization: "Bearer verified-user-token" },
    body: validBody
  }), res);
  assert.equal(res.statusCode, 503);
  assert.equal(transactionRequests, 0);
});


test("invalid provider, action, idempotency key, and description are rejected before Supabase access", async () => {
  let calls = 0;
  const handler = createBusinessPaymentRecordHandler({
    env: enabledEnv,
    fetchImpl: async () => { calls++; throw new Error("invalid requests must not reach Supabase"); }
  });
  const invalidBodies = [
    { ...validBody, provider: "unknown" },
    { ...validBody, action: "refund" },
    { ...validBody, idempotency_key: "short" },
    { ...validBody, description: "x".repeat(161) }
  ];

  for (const body of invalidBodies) {
    const res = makeResponse();
    await handler(makeRequest({
      headers: { authorization: "Bearer verified-user-token" },
      body
    }), res);
    assert.equal(res.statusCode, 400);
  }
  assert.equal(calls, 0);
});

test("record endpoint rejects malformed and oversized JSON bodies", async () => {
  const handler = createBusinessPaymentRecordHandler({ env: enabledEnv });
  const malformed = Object.assign(Readable.from([Buffer.from("{broken")]), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer verified-user-token"
    }
  });
  const malformedRes = makeResponse();
  await handler(malformed, malformedRes);
  assert.equal(malformedRes.statusCode, 400);

  const oversized = Object.assign(Readable.from([Buffer.alloc(17 * 1024, 65)]), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer verified-user-token"
    }
  });
  const oversizedRes = makeResponse();
  await handler(oversized, oversizedRes);
  assert.equal(oversizedRes.statusCode, 413);
});

test("record endpoint rejects unsupported methods and content types", async () => {
  let calls = 0;
  const handler = createBusinessPaymentRecordHandler({
    env: enabledEnv,
    fetchImpl: async () => { calls++; throw new Error("request must not reach Supabase"); }
  });
  const methodRes = makeResponse();
  await handler(makeRequest({ method: "GET" }), methodRes);
  assert.equal(methodRes.statusCode, 405);
  assert.equal(methodRes.headers.allow, "POST");

  const typeRes = makeResponse();
  await handler(makeRequest({
    headers: {
      "content-type": "text/plain",
      authorization: "Bearer verified-user-token"
    },
    body: validBody
  }), typeRes);
  assert.equal(typeRes.statusCode, 415);
  assert.equal(calls, 0);
});
