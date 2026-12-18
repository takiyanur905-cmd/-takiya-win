const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT) || 3000;
const HTML_FILE = path.join(__dirname, "index");

const server = http.createServer((req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  const pathname = new URL(req.url, `http://${req.headers.host || "localhost"}`).pathname;

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8", "Allow": "GET, HEAD" });
    return res.end("Method Not Allowed");
  }

  if (pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ status: "ok" }));
  }

  if (pathname === "/config-check") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({
      hasSupabaseUrl: Boolean(process.env.SUPABASE_URL)
    }));
  }

  if (pathname !== "/" && pathname !== "/index" && pathname !== "/index.html") {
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
