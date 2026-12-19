"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");

async function availablePort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolve);
  });
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  return port;
}

async function waitForServer(baseUrl, child) {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("Takiya Win server exited before becoming ready.");
    try {
      const response = await fetch(baseUrl + "/health");
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("Takiya Win server did not become ready.");
}

test("server serves every homepage asset and supported VIP deep link", { timeout: 15000 }, async t => {
  const port = await availablePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(process.cwd(), "server.js")], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port) },
    stdio: "ignore"
  });
  t.after(() => {
    if (child.exitCode === null) child.kill("SIGTERM");
  });

  await waitForServer(baseUrl, child);

  const home = await fetch(baseUrl + "/");
  assert.equal(home.status, 200);
  assert.match(home.headers.get("content-type") || "", /text\/html/i);
  const html = await home.text();

  const assets = [
    ...[...html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)].map(match => match[1]),
    ...[...html.matchAll(/<link[^>]+href=["']([^"']+\.css)["']/g)].map(match => match[1])
  ];
  assert.ok(assets.length > 0, "homepage should reference its frontend assets");

  for (const asset of [...new Set(assets)]) {
    const response = await fetch(new URL(asset, baseUrl));
    assert.equal(response.status, 200, `asset should load: ${asset}`);
    assert.match(response.headers.get("content-type") || "", /(?:javascript|css)/i, `asset should have a static content type: ${asset}`);
  }

  for (const route of ["/vip", "/vip/", "/vip/specialist", "/vip/weekly-rewards", "/vip/monthly-rewards"]) {
    const response = await fetch(baseUrl + route);
    assert.equal(response.status, 200, `VIP deep link should load: ${route}`);
    assert.match(response.headers.get("content-type") || "", /text\/html/i);
  }

  const unknown = await fetch(baseUrl + "/not-a-real-page");
  assert.equal(unknown.status, 404, "unknown paths should not silently return the homepage");
});
