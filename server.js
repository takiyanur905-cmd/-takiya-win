const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT) || 3000;
const HTML_FILE = path.join(__dirname, "index.html");
const { createBusinessPaymentRecordHandler } = require("./business-payment-api");
const { createBusinessPaymentWebhookHandler } = require("./business-payment-webhooks");
const { createLiveSportsHandler } = require("./live-sports-api");
const { createTournamentFeedHandler } = require("./tournament-feed-api");
const { createZiniPayHandlers } = require("./zinipay-api");
const { handleCreate: handleZiniPayCreate, handleVerify: handleZiniPayVerify } = createZiniPayHandlers();
const handleBusinessPaymentRecord = createBusinessPaymentRecordHandler();
const handleBusinessPaymentWebhook = createBusinessPaymentWebhookHandler();
const handleLiveSports = createLiveSportsHandler();
const handleTournamentFeed = createTournamentFeedHandler();

const server = http.createServer((req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  let pathname;
  try {
    // Do not trust the client-controlled Host header when parsing request paths.
    pathname = new URL(req.url, "http://localhost").pathname;
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end(req.method === "HEAD" ? undefined : "Bad Request");
  }

  if (pathname === "/api/tournaments") {
    return handleTournamentFeed(req, res);
  }

  if (pathname === "/api/live-sports") {
    return handleLiveSports(req, res);
  }

  if (pathname === "/api/business-payment-records") {
    return handleBusinessPaymentRecord(req, res);
  }

  if (pathname === "/api/zinipay/create") {
    return handleZiniPayCreate(req, res);
  }

  if (pathname === "/api/zinipay/verify") {
    return handleZiniPayVerify(req, res);
  }

  const webhookMatch = pathname.match(/^\/api\/payment-webhooks\/(bkash|nagad|rocket)$/);
  if (webhookMatch) {
    return handleBusinessPaymentWebhook(req, res, webhookMatch[1]);
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8", "Allow": "GET, HEAD" });
    return res.end("Method Not Allowed");
  }

  if (pathname === "/health") {
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    });
    return res.end(req.method === "HEAD" ? undefined : JSON.stringify({ status: "ok" }));
  }

  if (pathname === "/config-check") {
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    });
    return res.end(req.method === "HEAD" ? undefined : JSON.stringify({
      hasSupabaseUrl: Boolean(process.env.SUPABASE_URL)
    }));
  }

  // Serve only the known static assets used by the modular homepage.
  if (pathname === "/css/style.css" || ["/js/game-library-filters.js", "/js/game-provider-info.js", "/js/mobile-navigation.js", "/js/multilingual-interface.js", "/js/daily-rewards.js", "/js/supabase-auth-score.js", "/js/home-banner-carousel.js", "/js/game-launch-controls.js", "/js/reference-provider-catalog.js", "/js/reference-category-merge.js", "/js/page-navigation.js", "/js/tournament-page.js", "/js/live-sports.js", "/js/vip-section.js", "/games/word-scramble.js", "/games/number-pattern.js", "/games/general-knowledge-quiz.js", "/games/science-explorer.js", "/games/quick-math.js", "/games/quick-challenge.js"].includes(pathname)) {
    const assetPath = path.join(__dirname, pathname.slice(1));
    const contentType = pathname.endsWith(".css")
      ? "text/css; charset=utf-8"
      : "text/javascript; charset=utf-8";
    fs.readFile(assetPath, (error, asset) => {
      if (error) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end(req.method === "HEAD" ? undefined : "Not Found");
      }
      res.writeHead(200, {
        "Content-Type": contentType,
        "Cache-Control": "no-cache"
      });
      if (req.method === "HEAD") return res.end();
      res.end(asset);
    });
    return;
  }

  const vipRoutes = ["/vip", "/vip/", "/vip/specialist", "/vip/weekly-rewards", "/vip/monthly-rewards"];
  if (pathname !== "/" && pathname !== "/index" && pathname !== "/index.html" && !vipRoutes.includes(pathname)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Not Found");
  }

  fs.readFile(HTML_FILE, (error, html) => {
    if (error) {
      console.error("Could not read website HTML:", error);
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Website file could not be loaded.");
    }

    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache"
    });
    if (req.method === "HEAD") return res.end();
    res.end(html);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Takiya Win server running on port ${PORT}`);
});
