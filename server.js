
const http = require("http");

const PORT = process.env.PORT || 10000;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const FRONTEND_URL = process.env.FRONTEND_URL || "*";

const BASE_URL = SUPABASE_URL
  ? SUPABASE_URL.replace(/\/+$/, "")
  : "";

function send(res, status, data) {
  res.writeHead(status);
  res.end(JSON.stringify(data));
}

async function verifyUser(req) {
  const token = req.headers.authorization?.replace(
    /^Bearer\s+/i, ""
  );

  if (!token) {
    const error = new Error("আগে লগইন করুন");
    error.status = 401;
    throw error;
  }

  const response = await fetch(`${BASE_URL}/auth/v1/user`, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    const error = new Error("লগইন যাচাই করা যায়নি");
    error.status = 401;
    throw error;
  }

  return {
    user: await response.json(),
    token
  };
}

async function getDemoBalance(userId, token) {
  const params = new URLSearchParams({
    select: "balance",
    user_id: `eq.${userId}`
  });

  const response = await fetch(
    `${BASE_URL}/rest/v1/demo_wallets?${params}`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`
      }
    }
  );

  if (!response.ok) {
    throw new Error("Demo Wallet পড়া যায়নি");
  }

  const rows = await response.json();

  return rows.length ? Number(rows[0].balance) : 0;
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", FRONTEND_URL);
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, OPTIONS"
  );
  res.setHeader("Vary", "Origin");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const pathname = new URL(
    req.url,
    "http://localhost"
  ).pathname.replace(/\/+$/, "") || "/";

  try {
    // HEALTH CHECK - Supabase ছাড়াও কাজ করবে
    if (pathname === "/health" && req.method === "GET") {
      return send(res, 200, {
        success: true,
        message: "Takiya Win Backend চালু আছে"
      });
    }

    // Supabase configuration check
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      throw new Error(
        "Supabase Environment Variables সেট করা হয়নি"
      );
    }

    // DEMO WALLET API
    if (pathname === "/api/demo-wallet" && req.method === "GET") {
      const { user, token } = await verifyUser(req);
      const balance = await getDemoBalance(user.id, token);

      return send(res, 200, {
        success: true,
        wallet: {
          type: "demo_coins",
          balance: balance,
          currency: "DEMO"
        }
      });
    }

    // PAYMENT API NOT ENABLED
    if (pathname === "/api/payment-requests") {
      return send(res, 403, {
        success: false,
        error: "Payment API এখনো অনুমোদিতভাবে চালু করা হয়নি"
      });
    }

    return send(res, 404, {
      success: false,
      error: "API পাওয়া যায়নি"
    });

  } catch (error) {
    console.error("Backend Error:", error);

    return send(res, error.status || 500, {
      success: false,
      error: error.message || "Server error"
    });
  }
});

server.listen(PORT, () => {
  console.log(
    `Takiya Win Backend running on port ${PORT}`
  );
});
