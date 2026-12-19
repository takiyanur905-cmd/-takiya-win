"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");

test("backend health and config-check endpoints respond safely over HTTP", async (t) => {
  const port = 32000 + (process.pid % 20000);
  const child = spawn(process.execPath, ["server.js"], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), SUPABASE_SERVICE_ROLE_KEY: "test-service-secret-never-expose", SUPABASE_ANON_KEY: "test-anon-secret-never-expose", JWT_SECRET: "test-jwt-secret-never-expose" },
    stdio: ["ignore", "ignore", "pipe"]
  });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", chunk => { stderr += chunk; });

  t.after(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
  });

  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    if (child.exitCode !== null) throw new Error(`Backend exited before listening: ${stderr}`);
    try {
      const response = await fetch(`${base}/health`);
      if (response.status === 200) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, `Backend did not become ready: ${stderr}`);

  const health = await fetch(`${base}/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok" });
  assert.equal(health.headers.get("cache-control"), "no-store");
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assert.equal(health.headers.get("x-frame-options"), "DENY");

  const head = await fetch(`${base}/health`, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");

  const config = await fetch(`${base}/config-check`);
  assert.equal(config.status, 200);
  const configBody = await config.json();
  assert.deepEqual(Object.keys(configBody), ["hasSupabaseUrl"]);
  assert.equal(typeof configBody.hasSupabaseUrl, "boolean");
  assert.equal(JSON.stringify(configBody).includes("service_role"), false);
  assert.equal(JSON.stringify(configBody).includes("test-service-secret-never-expose"), false);
  assert.equal(JSON.stringify(configBody).includes("test-anon-secret-never-expose"), false);
  assert.equal(JSON.stringify(configBody).includes("test-jwt-secret-never-expose"), false);

  const configHead = await fetch(`${base}/config-check`, { method: "HEAD" });
  assert.equal(configHead.status, 200);
  assert.equal(await configHead.text(), "");

  const unsupported = await fetch(`${base}/health`, { method: "POST" });
  assert.equal(unsupported.status, 405);
  assert.equal(unsupported.headers.get("allow"), "GET, HEAD");
});
