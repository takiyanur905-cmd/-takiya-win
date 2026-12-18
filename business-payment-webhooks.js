"use strict";

const MAX_WEBHOOK_BODY_BYTES = 16 * 1024;
const PROVIDERS = new Set(["bkash", "nagad", "rocket"]);

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(JSON.stringify(payload));
}

async function readRawBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_WEBHOOK_BODY_BYTES) {
      const error = new Error("Webhook body too large");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function createBusinessPaymentWebhookHandler({ env = process.env, fetchImpl = fetch, adapters = {} } = {}) {
  return async function handleBusinessPaymentWebhook(req, res, provider) {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return sendJson(res, 405, { error: "Method Not Allowed" });
    }
    if (!PROVIDERS.has(provider)) return sendJson(res, 404, { error: "Unknown payment provider" });
    if (!req.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
      return sendJson(res, 415, { error: "Content-Type must be application/json" });
    }

    const supabaseUrl = env.SUPABASE_URL;
    const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      return sendJson(res, 503, { error: "Payment webhook receipt service is not configured" });
    }
    const adapter = adapters[provider];
    if (!adapter || typeof adapter.verifyAndNormalize !== "function") {
      return sendJson(res, 503, { error: "Provider webhook verification is not configured" });
    }

    let baseUrl;
    try {
      baseUrl = new URL(supabaseUrl);
      if (baseUrl.protocol !== "https:" && baseUrl.hostname !== "localhost") throw new Error("HTTPS required");
    } catch {
      return sendJson(res, 503, { error: "Supabase server configuration is invalid" });
    }

    let rawBody;
    try {
      rawBody = await readRawBody(req);
    } catch (error) {
      return sendJson(res, error.statusCode || 400, { error: error.message });
    }

    let event;
    try {
      event = await adapter.verifyAndNormalize({ headers: req.headers, rawBody });
    } catch {
      return sendJson(res, 401, { error: "Provider webhook signature verification failed" });
    }
    if (!event || event.verified !== true) {
      return sendJson(res, 401, { error: "Provider webhook signature verification failed" });
    }
    if (typeof event.eventId !== "string" || event.eventId.trim().length < 1 ||
        event.eventId.length > 200 || typeof event.eventType !== "string" ||
        event.eventType.trim().length < 1 || event.eventType.length > 120) {
      return sendJson(res, 400, { error: "Verified webhook event metadata is invalid" });
    }

    const url = new URL("/rest/v1/business_payment_provider_events", baseUrl);
    url.searchParams.set("on_conflict", "provider,provider_event_id");
    let response;
    try {
      response = await fetchImpl(url, {
        method: "POST",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
          Prefer: "resolution=ignore-duplicates,return=representation"
        },
        body: JSON.stringify({
          provider,
          provider_event_id: event.eventId,
          event_type: event.eventType,
          signature_verified: true
        })
      });
    } catch {
      return sendJson(res, 503, { error: "Could not store verified provider event receipt" });
    }
    if (!response.ok) {
      return sendJson(res, 503, { error: "Could not store verified provider event receipt" });
    }
    let rows;
    try {
      rows = await response.json();
    } catch {
      return sendJson(res, 503, { error: "Provider event receipt response was invalid" });
    }
    const stored = Array.isArray(rows) && rows.length > 0;
    return sendJson(res, 200, { received: true, duplicate: !stored, receiptStored: stored });
  };
}

module.exports = { createBusinessPaymentWebhookHandler };
