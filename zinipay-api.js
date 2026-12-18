"use strict";

const MAX_BODY_BYTES = 16 * 1024;
const API_BASE = "https://api.zinipay.com";
const PAYMENT_HOST = "secure.zinipay.com";
const SELECT_FIELDS = "id,user_id,status,provider,action,amount,currency,idempotency_key,provider_reference,provider_transaction_id,description,created_at";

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
  if (typeof raw !== "string" || !/^(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/.test(raw)) return null;
  const amount = Number(raw);
  return Number.isFinite(amount) && amount > 0 ? amount.toFixed(2) : null;
}

function createZiniPayHandlers({ env = process.env, fetchImpl = fetch, now = () => new Date() } = {}) {
  const config = () => {
    if (env.BUSINESS_PAYMENT_ZINIPAY_ENABLED !== "true" ||
        !env.ZINIPAY_API_KEY || !env.SUPABASE_URL ||
        !env.SUPABASE_ANON_KEY || !env.SUPABASE_SERVICE_ROLE_KEY ||
        !env.TAKIYA_PUBLIC_URL) return null;
    try {
      const base = new URL(env.ZINIPAY_API_BASE_URL || API_BASE);
      const publicUrl = new URL(env.TAKIYA_PUBLIC_URL);
      const supabaseUrl = new URL(env.SUPABASE_URL);
      if (base.protocol !== "https:" || publicUrl.protocol !== "https:" ||
          (supabaseUrl.protocol !== "https:" && supabaseUrl.hostname !== "localhost")) return null;
      return { base, publicUrl, supabaseUrl };
    } catch {
      return null;
    }
  };

  async function authenticate(req, cfg) {
    const match = String(req.headers.authorization || "").match(/^Bearer\s+([^\s]+)$/i);
    if (!match) return { error: 401, message: "Authentication required" };
    let response;
    try {
      response = await fetchImpl(new URL("/auth/v1/user", cfg.supabaseUrl), {
        headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${match[1]}` }
      });
    } catch {
      return { error: 502, message: "Could not verify account with Supabase" };
    }
    if (!response.ok) return { error: 401, message: "Invalid or expired session" };
    let user;
    try { user = await response.json(); } catch {
      return { error: 502, message: "Supabase returned an invalid account response" };
    }
    if (!user || typeof user.id !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user.id)) {
      return { error: 401, message: "Authenticated account could not be identified" };
    }
    return { user };
  }

  function dbHeaders() {
    return {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json"
    };
  }

  async function consumeRateLimit(userId, cfg) {
    const response = await fetchImpl(new URL("/rest/v1/rpc/consume_business_payment_rate_limit", cfg.supabaseUrl), {
      method: "POST",
      headers: dbHeaders(),
      body: JSON.stringify({ p_user_id: userId, p_limit: 8, p_window_seconds: 900 })
    });
    if (!response.ok) throw new Error("Rate limiter unavailable");
    return await response.json() === true;
  }

  async function findTransaction(cfg, query) {
    const url = new URL("/rest/v1/business_payment_transactions", cfg.supabaseUrl);
    url.search = new URLSearchParams({ select: SELECT_FIELDS, limit: "1", ...query }).toString();
    const response = await fetchImpl(url, { headers: dbHeaders() });
    if (!response.ok) throw new Error("Payment record lookup failed");
    const rows = await response.json();
    return Array.isArray(rows) ? rows[0] || null : null;
  }

  async function updateTransaction(cfg, id, userId, values, expectedStatus) {
    const url = new URL("/rest/v1/business_payment_transactions", cfg.supabaseUrl);
    url.search = new URLSearchParams({
      id: `eq.${id}`, user_id: `eq.${userId}`, status: `eq.${expectedStatus}`
    }).toString();
    const response = await fetchImpl(url, {
      method: "PATCH",
      headers: { ...dbHeaders(), Prefer: "return=representation" },
      body: JSON.stringify(values)
    });
    if (!response.ok) throw new Error("Payment record update failed");
    const rows = await response.json();
    return Array.isArray(rows) ? rows[0] || null : null;
  }

  function paymentUrl(invoiceId) {
    return `https://${PAYMENT_HOST}/payment/${encodeURIComponent(invoiceId)}`;
  }

  async function handleCreate(req, res) {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return sendJson(res, 405, { error: "Method Not Allowed" });
    }
    if (!req.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
      return sendJson(res, 415, { error: "Content-Type must be application/json" });
    }
    const cfg = config();
    if (!cfg) return sendJson(res, 503, { error: "ZiniPay payment service is not configured" });
    let body;
    try { body = await readJsonBody(req); } catch (error) {
      return sendJson(res, error.statusCode || 400, { error: error.message });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return sendJson(res, 400, { error: "A JSON object is required" });
    }
    const amount = validAmount(body.amount);
    const idempotencyKey = body.idempotency_key;
    if (!amount || typeof idempotencyKey !== "string" ||
        idempotencyKey.length < 16 || idempotencyKey.length > 128) {
      return sendJson(res, 400, { error: "Enter a valid amount and idempotency key" });
    }

    const auth = await authenticate(req, cfg);
    if (auth.error) return sendJson(res, auth.error, { error: auth.message });
    const user = auth.user;
    try {
      if (!await consumeRateLimit(user.id, cfg)) {
        res.setHeader("Retry-After", "900");
        return sendJson(res, 429, { error: "Too many payment requests. Try again later." });
      }

      const existing = await findTransaction(cfg, {
        user_id: `eq.${user.id}`, provider: "eq.zinipay",
        idempotency_key: `eq.${idempotencyKey}`
      });
      if (existing) {
        if (Number(existing.amount).toFixed(2) !== amount || existing.action !== "payment") {
          return sendJson(res, 409, { error: "Idempotency key was already used for a different payment" });
        }
        if (existing.status === "pending" && existing.provider_reference) {
          return sendJson(res, 200, {
            transaction_id: existing.id,
            invoice_id: existing.provider_reference,
            payment_url: paymentUrl(existing.provider_reference),
            reused: true
          });
        }
        if (existing.status === "succeeded") {
          return sendJson(res, 409, { error: "This payment request has already been completed" });
        }
        return sendJson(res, 409, { error: "This payment request cannot be restarted. Create a new request." });
      }

      const restUrl = new URL("/rest/v1/business_payment_transactions", cfg.supabaseUrl);
      const insert = await fetchImpl(restUrl, {
        method: "POST",
        headers: { ...dbHeaders(), Prefer: "return=representation" },
        body: JSON.stringify({
          user_id: user.id, provider: "zinipay", action: "payment",
          amount, currency: "BDT", idempotency_key: idempotencyKey,
          description: "Takiya Win wallet deposit", status: "created"
        })
      });
      if (insert.status === 409) return sendJson(res, 409, { error: "Payment request already exists. Retry with the same key." });
      if (!insert.ok) return sendJson(res, 503, { error: "Could not create a secure payment record" });
      const inserted = await insert.json();
      const transaction = Array.isArray(inserted) ? inserted[0] : null;
      if (!transaction?.id) return sendJson(res, 503, { error: "Payment record was not confirmed" });

      const redirect = new URL("/?payment=zinipay&result=success", cfg.publicUrl);
      const cancel = new URL("/?payment=zinipay&result=cancel", cfg.publicUrl);
      const metadata = { takiya_transaction_id: transaction.id, takiya_user_id: user.id };
      const createResponse = await fetchImpl(new URL("/v1/payment/create", cfg.base), {
        method: "POST",
        headers: { "Content-Type": "application/json", "zini-api-key": env.ZINIPAY_API_KEY },
        body: JSON.stringify({
          cus_name: typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.slice(0, 80) : undefined,
          cus_email: typeof user.email === "string" ? user.email : undefined,
          amount: Number(amount),
          metadata,
          redirect_url: redirect.toString(),
          cancel_url: cancel.toString()
        }),
        signal: AbortSignal.timeout(12000)
      });
      if (!createResponse.ok) {
        await updateTransaction(cfg, transaction.id, user.id, { status: "failed", failure_code: "provider_create_failed" }, "created").catch(() => null);
        return sendJson(res, 502, { error: "ZiniPay could not create the payment invoice" });
      }
      let providerPayload;
      try { providerPayload = await createResponse.json(); } catch {
        await updateTransaction(cfg, transaction.id, user.id, { status: "failed", failure_code: "invalid_provider_response" }, "created").catch(() => null);
        return sendJson(res, 502, { error: "ZiniPay returned an invalid response" });
      }
      if (providerPayload?.status !== true || typeof providerPayload.payment_url !== "string") {
        await updateTransaction(cfg, transaction.id, user.id, { status: "failed", failure_code: "invoice_not_created" }, "created").catch(() => null);
        return sendJson(res, 502, { error: "ZiniPay did not confirm invoice creation" });
      }
      let hosted;
      try { hosted = new URL(providerPayload.payment_url); } catch {
        await updateTransaction(cfg, transaction.id, user.id, { status: "failed", failure_code: "invalid_payment_url" }, "created").catch(() => null);
        return sendJson(res, 502, { error: "ZiniPay returned an invalid payment URL" });
      }
      const invoiceId = hosted.pathname.split("/").filter(Boolean).pop();
      if (hosted.protocol !== "https:" || hosted.hostname !== PAYMENT_HOST ||
          !hosted.pathname.startsWith("/payment/") || !invoiceId ||
          !/^[A-Za-z0-9_-]{1,200}$/.test(invoiceId)) {
        await updateTransaction(cfg, transaction.id, user.id, { status: "failed", failure_code: "untrusted_payment_url" }, "created").catch(() => null);
        return sendJson(res, 502, { error: "ZiniPay returned an untrusted payment URL" });
      }
      const pending = await updateTransaction(cfg, transaction.id, user.id, {
        provider_reference: invoiceId, status: "pending"
      }, "created");
      if (!pending) return sendJson(res, 503, { error: "Invoice created but payment record could not be updated. Contact support before retrying." });
      return sendJson(res, 201, {
        transaction_id: transaction.id, invoice_id: invoiceId,
        payment_url: hosted.toString(), reused: false
      });
    } catch {
      return sendJson(res, 503, { error: "ZiniPay service is temporarily unavailable. No payment confirmation was recorded." });
    }
  }

  async function handleVerify(req, res) {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return sendJson(res, 405, { error: "Method Not Allowed" });
    }
    if (!req.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
      return sendJson(res, 415, { error: "Content-Type must be application/json" });
    }
    const cfg = config();
    if (!cfg) return sendJson(res, 503, { error: "ZiniPay payment service is not configured" });
    let body;
    try { body = await readJsonBody(req); } catch (error) {
      return sendJson(res, error.statusCode || 400, { error: error.message });
    }
    const invoiceId = body?.invoice_id;
    if (typeof invoiceId !== "string" || !/^[A-Za-z0-9_-]{1,200}$/.test(invoiceId)) {
      return sendJson(res, 400, { error: "A valid invoice_id is required" });
    }
    const auth = await authenticate(req, cfg);
    if (auth.error) return sendJson(res, auth.error, { error: auth.message });
    const user = auth.user;
    try {
      if (!await consumeRateLimit(user.id, cfg)) {
        res.setHeader("Retry-After", "900");
        return sendJson(res, 429, { error: "Too many payment verification requests. Try again later." });
      }
      const transaction = await findTransaction(cfg, {
        user_id: `eq.${user.id}`, provider: "eq.zinipay",
        provider_reference: `eq.${invoiceId}`
      });
      if (!transaction) return sendJson(res, 404, { error: "Payment invoice was not found for this account" });
      if (transaction.status === "succeeded") {
        return sendJson(res, 200, { status: "COMPLETED", verified: true, transaction_id: transaction.id });
      }
      if (transaction.status !== "pending") {
        return sendJson(res, 409, { error: "This payment is not in a verifiable pending state" });
      }

      const verifyResponse = await fetchImpl(new URL("/v1/payment/verify", cfg.base), {
        method: "POST",
        headers: { "Content-Type": "application/json", "zini-api-key": env.ZINIPAY_API_KEY },
        body: JSON.stringify({ invoice_id: invoiceId }),
        signal: AbortSignal.timeout(12000)
      });
      if (!verifyResponse.ok) return sendJson(res, 502, { error: "Could not verify payment with ZiniPay" });
      const result = await verifyResponse.json();
      if (result?.invoice_id !== invoiceId || !["PENDING", "COMPLETED", "FAILED"].includes(result?.status)) {
        return sendJson(res, 502, { error: "ZiniPay returned an invalid verification response" });
      }
      if (!Number.isFinite(Number(result.amount)) ||
          Number(result.amount).toFixed(2) !== Number(transaction.amount).toFixed(2)) {
        return sendJson(res, 409, { error: "Verified payment amount does not match this invoice" });
      }
      if (result.status === "PENDING") {
        return sendJson(res, 200, { status: "PENDING", verified: false, transaction_id: transaction.id });
      }
      if (result.status === "FAILED") {
        await updateTransaction(cfg, transaction.id, user.id, {
          status: "failed", failure_code: "provider_reported_failed"
        }, "pending");
        return sendJson(res, 200, { status: "FAILED", verified: true, transaction_id: transaction.id });
      }
      if (typeof result.transaction_id !== "string" || !result.transaction_id.trim() ||
          result.transaction_id.length > 200) {
        return sendJson(res, 502, { error: "ZiniPay completion response is missing a transaction reference" });
      }
      const updated = await updateTransaction(cfg, transaction.id, user.id, {
        status: "succeeded",
        provider_transaction_id: result.transaction_id,
        verified_at: now().toISOString()
      }, "pending");
      if (!updated) {
        const latest = await findTransaction(cfg, { id: `eq.${transaction.id}`, user_id: `eq.${user.id}` });
        if (latest?.status === "succeeded") {
          return sendJson(res, 200, { status: "COMPLETED", verified: true, transaction_id: transaction.id });
        }
        return sendJson(res, 503, { error: "Verified payment could not be safely recorded. Contact support." });
      }
      return sendJson(res, 200, {
        status: "COMPLETED", verified: true, transaction_id: transaction.id,
        payment_method: typeof result.payment_method === "string" ? result.payment_method : null
      });
    } catch {
      return sendJson(res, 503, { error: "Payment verification is temporarily unavailable" });
    }
  }

  return { handleCreate, handleVerify };
}

module.exports = { createZiniPayHandlers };
