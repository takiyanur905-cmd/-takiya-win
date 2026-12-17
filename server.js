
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

async function readBody(req) {
  let body = "";

  for await (const chunk of req) {
    body += chunk.toString();

    if (Buffer.byteLength(body) > 10000) {
      const error = new Error("অনুরোধ অনেক বড়");
      error.status = 413;
      throw error;
    }
  }

  try {
    return JSON.parse(body);
  } catch {
    const error = new Error("সঠিক JSON তথ্য পাঠান");
    error.status = 400;
    throw error;
  }
}

async function verifyUser(req) {
  const token = req.headers.authorization?.replace(
    /^Bearer\s+/i,
    ""
  );

  if (!token) {
    const error = new Error("আগে লগইন করুন");
    error.status = 401;
    throw error;
  }

  const response = await fetch(
    `${BASE_URL}/auth/v1/user`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`
      }
    }
  );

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

async function getWalletBalance(table, userId, token) {
  const params = new URLSearchParams({
    select: "balance",
    user_id: `eq.${userId}`
  });

  const response = await fetch(
    `${BASE_URL}/rest/v1/${table}?${params}`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`
      }
    }
  );

  if (!response.ok) {
    throw new Error(
      `${table} যাচাই ব্যর্থ: ${await response.text()}`
    );
  }

  const rows = await response.json();

  return rows.length > 0
    ? Number(rows[0].balance)
    : 0;
}

const server = http.createServer(async (req, res) => {
  res.setHeader(
    "Content-Type",
    "application/json; charset=utf-8"
  );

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
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      throw new Error(
        "Supabase Environment Variables সেট করা হয়নি"
      );
    }

    // BACKEND HEALTH CHECK
    if (pathname === "/health" && req.method === "GET") {
      return send(res, 200, {
        success: true,
        message: "Takiya Win Backend চালু আছে"
      });
    }

    // WALLET BALANCE API
    if (pathname === "/api/wallets" && req.method === "GET") {
      const { user, token } = await verifyUser(req);

      const [realBalance, demoBalance] = await Promise.all([
        getWalletBalance("real_wallets", user.id, token),
        getWalletBalance("demo_wallets", user.id, token)
      ]);

      return send(res, 200, {
        success: true,
        user_id: user.id,

        real_wallet: {
          balance: realBalance,
          currency: "BDT"
        },

        demo_wallet: {
          balance: demoBalance,
          currency: "DEMO"
        }
      });
    }

    // PAYMENT REQUEST API
    if (
      pathname === "/api/payment-requests" &&
      req.method === "POST"
    ) {
      const { user, token } = await verifyUser(req);

      const data = await readBody(req);

      const method = String(
        data.payment_method || ""
      ).toLowerCase();

      const amount = Number(data.amount);

      const phone = String(
        data.sender_number || ""
      ).trim();

      const trx = String(
        data.transaction_id || ""
      ).trim();

      if (!["bkash", "nagad", "rocket"].includes(method)) {
        throw new Error("সঠিক পেমেন্ট মাধ্যম নির্বাচন করুন");
      }

      if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !Number.isSafeInteger(amount)
      ) {
        throw new Error("সঠিক টাকার পরিমাণ দিন");
      }

      if (
        !/^01[3-9]\d{8}$/.test(phone) ||
        !trx ||
        trx.length > 100
      ) {
        throw new Error(
          "সঠিক মোবাইল নম্বর ও Transaction ID দিন"
        );
      }

      const saveResponse = await fetch(
        `${BASE_URL}/rest/v1/payment_requests`,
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
        throw new Error(
          "Payment Request: " +
          await saveResponse.text()
        );
      }

      return send(res, 201, {
        success: true,
        status: "pending",
        message:
          "পেমেন্ট তথ্য জমা হয়েছে। যাচাই বাকি।"
      });
    }

    return send(res, 404, {
      success: false,
      error: "এই API পাওয়া যায়নি",
      requested_path: pathname
    });

  } catch (error) {
    console.error("Backend Error:", error);

    return send(
      res,
      error.status || 400,
      {
        success: false,
        error: error.message || "সার্ভার সমস্যা"
      }
    );
  }
});

server.listen(PORT, () => {
  console.log(
    `Takiya Win Backend running on port ${PORT}`
  );
});
