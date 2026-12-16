
const http = require("http");

const PORT = process.env.PORT || 10000;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

const server = http.createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", process.env.FRONTEND_URL || "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const pathname = new URL(req.url, "http://localhost").pathname.replace(/\/+$/, "") || "/";

  // Backend health check
  if (pathname === "/health" && req.method === "GET") {
    res.writeHead(200);
    return res.end(JSON.stringify({
      success: true,
      message: "Takiya Win Backend চালু আছে"
    }));
  }

  // Payment request API
  if (pathname !== "/api/payment-requests" || req.method !== "POST") {
    res.writeHead(404);
    return res.end(JSON.stringify({
      error: "এই API পাওয়া যায়নি",
      requested_path: pathname
    }));
  }

  try {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      throw new Error("Render-এর Supabase Environment Variables সেট করা হয়নি");
    }

    const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");

    if (!token) {
      res.writeHead(401);
      return res.end(JSON.stringify({ error: "আগে লগইন করুন" }));
    }

    let body = "";

    for await (const chunk of req) {
      body += chunk;
      if (body.length > 10000) {
        throw new Error("অনুরোধ অনেক বড়");
      }
    }

    const data = JSON.parse(body);

    const method = String(data.payment_method || "").toLowerCase();
    const amount = Number(data.amount);
    const phone = String(data.sender_number || "").trim();
    const trx = String(data.transaction_id || "").trim();

    if (!["bkash", "nagad", "rocket"].includes(method)) {
      throw new Error("সঠিক পেমেন্ট মাধ্যম নির্বাচন করুন");
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("সঠিক টাকার পরিমাণ দিন");
    }

    if (!/^01[3-9]\d{8}$/.test(phone) || !trx) {
      throw new Error("সঠিক মোবাইল নম্বর ও Transaction ID দিন");
    }

    const authResponse = await fetch(
      `${SUPABASE_URL}/auth/v1/user`,
      {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`
        }
      }
    );

    if (!authResponse.ok) {
      res.writeHead(401);
      return res.end(JSON.stringify({
        error: "লগইন যাচাই করা যায়নি"
      }));
    }

    const user = await authResponse.json();

    const saveResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/payment_requests`,
      {
        method: "POST",
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify({
          user_id: user.id,
          payment_method: method,
          amount: amount,
          sender_number: phone,
          transaction_id: trx
        })
      }
    );

    if (!saveResponse.ok) {
      const error = await saveResponse.text();
      throw new Error("Supabase: " + error);
    }

    res.writeHead(201);
    return res.end(JSON.stringify({
      success: true,
      status: "pending",
      message: "পেমেন্ট তথ্য জমা হয়েছে। যাচাই বাকি।"
    }));

  } catch (error) {
    res.writeHead(400);
    return res.end(JSON.stringify({
      error: error.message
    }));
  }
});

server.listen(PORT, () => {
  console.log(`Takiya Win Backend running on port ${PORT}`);
});
