"use strict";

const MAX_BODY_BYTES = 16 * 1024;
const PAYMENT_PROVIDERS = new Set(["bkash", "nagad", "rocket"]);
const PAYMENT_ACTIONS = new Set(["send_money", "cash_out", "payment"]);
const SELECT_FIELDS = "id,status,provider,action,amount,currency,description,created_at";

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("Request body too large");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Invalid JSON body");
    error.statusCode = 400;
    throw error;
  }
}

function validAmount(value) {
  const raw = typeof value === "number" ? String(value) : value;
  if (typeof raw !== "string" || !/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  if (/^0+$/.test(whole) && !/[1-9]/.test(fraction)) return null;
  return `${whole}.${fraction.padEnd(2, "0")}`;
}

function createBusinessPaymentRecordHandler({
  env = process.env,
  fetchImpl = fetch
} = {}) {
  return async function handleBusinessPaymentRecord(req, res) {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return sendJson(res, 405, { error: "Method Not Allowed" });
    }

    if (!req.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
      return sendJson(res, 415, { error: "Content-Type must be application/json" });
    }

    const supabaseUrl = env.SUPABASE_URL;
    const anonKey = env.SUPABASE_ANON_KEY;
    const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
    if (env.BUSINESS_PAYMENT_RECORDS_ENABLED !== "true" || !supabaseUrl || !anonKey || !serviceRoleKey) {
      return sendJson(res, 503, { error: "Business payment record service is not configured" });
    }

    const authorization = req.headers.authorization || "";
    const tokenMatch = authorization.match(/^Bearer\s+([^\s]+)$/i);
    if (!tokenMatch) {
      return sendJson(res, 401, { error: "Authentication required" });
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      return sendJson(res, error.statusCode || 400, { error: error.message });
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return sendJson(res, 400, { error: "A JSON object is required" });
    }

    const provider = typeof body.provider === "string" ? body.provider.toLowerCase() : "";
    const action = typeof body.action === "string" ? body.action.toLowerCase() : "";
    const amount = validAmount(body.amount);
    const idempotencyKey = body.idempotency_key;
    const description = body.description === undefined ? "" : body.description;

    if (!PAYMENT_PROVIDERS.has(provider) || !PAYMENT_ACTIONS.has(action) || !amount ||
        typeof idempotencyKey !== "string" || idempotencyKey.length < 16 ||
        idempotencyKey.length > 128 || typeof description !== "string" ||
        description.length > 160) {
      return sendJson(res, 400, { error: "Invalid provider, action, amount, idempotency_key, or description" });
    }

    let baseUrl;
    try {
      baseUrl = new URL(supabaseUrl);
      if (baseUrl.protocol !== "https:" && baseUrl.hostname !== "localhost") throw new Error("HTTPS required");
    } catch {
      return sendJson(res, 503, { error: "Supabase server configuration is invalid" });
    }

    const authUrl = new URL("/auth/v1/user", baseUrl);
    let authResponse;
    try {
      authResponse = await fetchImpl(authUrl, {
        headers: { apikey: anonKey, Authorization: `Bearer ${tokenMatch[1]}` }
      });
    } catch {
      return sendJson(res, 502, { error: "Could not verify account with Supabase" });
    }
    if (!authResponse.ok) {
      return sendJson(res, 401, { error: "Invalid or expired session" });
    }

    let user;
    try {
      user = await authResponse.json();
    } catch {
      return sendJson(res, 502, { error: "Supabase returned an invalid account response" });
    }
    if (!user || typeof user.id !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user.id)) {
      return sendJson(res, 401, { error: "Authenticated account could not be identified" });
    }

    const restUrl = new URL("/rest/v1/business_payment_transactions", baseUrl);
    const query = new URLSearchParams({
      select: SELECT_FIELDS,
      user_id: `eq.${user.id}`,
      idempotency_key: `eq.${idempotencyKey}`,
      limit: "1"
    });
    const restHeaders = {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json"
    };

    const rateLimitUrl = new URL("/rest/v1/rpc/consume_business_payment_rate_limit", baseUrl);
    let rateLimitResponse;
    try {
      rateLimitResponse = await fetchImpl(rateLimitUrl, {
        method: "POST",
        headers: restHeaders,
        body: JSON.stringify({
          p_user_id: user.id,
          p_limit: 8,
          p_window_seconds: 900
        })
      });
    } catch {
      return sendJson(res, 503, { error: "Payment record rate limiter is unavailable" });
    }
    if (!rateLimitResponse.ok) {
      return sendJson(res, 503, { error: "Payment record rate limiter is not configured" });
    }
    let rateLimitAllowed;
    try {
      rateLimitAllowed = await rateLimitResponse.json();
    } catch {
      return sendJson(res, 503, { error: "Payment record rate limiter returned an invalid response" });
    }
    if (rateLimitAllowed !== true) {
      res.setHeader("Retry-After", "900");
      return sendJson(res, 429, { error: "Too many payment record requests. Try again later." });
    }

    async function findExisting() {
      const url = new URL(restUrl);
      url.search = query.toString();
      const response = await fetchImpl(url, { headers: restHeaders });
      if (!response.ok) throw new Error("Could not check idempotency record");
      const rows = await response.json();
      return Array.isArray(rows) ? rows[0] || null : null;
    }

    try {
      const existing = await findExisting();
      if (existing) {
        const sameRequest = existing.provider === provider && existing.action === action &&
          validAmount(existing.amount) === amount && existing.description === description;
        if (!sameRequest) {
          return sendJson(res, 409, { error: "Idempotency key was already used for a different request" });
        }
        return sendJson(res, 200, { transaction: existing, reused: true });
      }

      const insertResponse = await fetchImpl(restUrl, {
        method: "POST",
        headers: { ...restHeaders, Prefer: "return=representation" },
        body: JSON.stringify({
          user_id: user.id,
          provider,
          action,
          amount,
          currency: "BDT",
          idempotency_key: idempotencyKey,
          description,
          status: "created"
        })
      });

      if (insertResponse.status === 409) {
        const racedExisting = await findExisting();
        if (racedExisting && racedExisting.provider === provider &&
            racedExisting.action === action && validAmount(racedExisting.amount) === amount && racedExisting.description === description) {
          return sendJson(res, 200, { transaction: racedExisting, reused: true });
        }
        return sendJson(res, 409, { error: "Idempotency key conflict" });
      }
      if (!insertResponse.ok) {
        return sendJson(res, 502, { error: "Could not create business payment record" });
      }

      const rows = await insertResponse.json();
      if (!Array.isArray(rows) || !rows[0]) {
        return sendJson(res, 502, { error: "Supabase did not confirm the created record" });
      }
      return sendJson(res, 201, { transaction: rows[0], reused: false });
    } catch {
      return sendJson(res, 502, { error: "Business payment record service is temporarily unavailable" });
    }
  };
}

module.exports = { createBusinessPaymentRecordHandler };
