"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const html = fs.readFileSync("index.html", "utf8");
const alias = fs.readFileSync("index", "utf8");
const server = fs.readFileSync("server.js", "utf8");

test("homepage aliases stay byte-identical", () => {
  assert.equal(alias, html);
});

test("all HTML ids are unique", () => {
  const ids = [...html.matchAll(/\\bid=["']([^"']+)["']/g)].map(match => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual([...new Set(duplicates)], []);
});

test("all in-page links resolve to an existing element", () => {
  const ids = new Set([...html.matchAll(/\\bid=["']([^"']+)["']/g)].map(match => match[1]));
  const links = [...html.matchAll(/href=["']([^"']*#[^"']*)["']/g)].map(match => match[1]);
  const unresolved = links.filter(link => {
    if (/^(?:https?:)?\\/\\//i.test(link) || /^(?:mailto|tel):/i.test(link)) return false;
    const hash = link.slice(link.indexOf("#") + 1).split("?")[0];
    try { return Boolean(hash) && !ids.has(decodeURIComponent(hash)); }
    catch { return true; }
  });
  assert.deepEqual(unresolved, []);
});

test("page and game launch controls point to real elements", () => {
  const ids = new Set([...html.matchAll(/\\bid=["']([^"']+)["']/g)].map(match => match[1]));
  const pageTargets = [...html.matchAll(/data-open-page=["']([^"']+)["']/g)].map(match => match[1]);
  const gameTargets = [...html.matchAll(/data-open-game=["']([^"']+)["']/g)].map(match => match[1]);
  assert.ok(pageTargets.length > 0, "expected page navigation controls");
  assert.ok(gameTargets.length > 0, "expected game launch controls");
  assert.deepEqual([...new Set([...pageTargets, ...gameTargets].filter(target => !ids.has(target)))], []);
});

test("every local JS and CSS asset referenced by the homepage is served by the app", () => {
  const assets = [...html.matchAll(/(?:src|href)=["'](\\/(?:js|games|css)\\/[^"'?#]+)["']/g)]
    .map(match => match[1]);
  for (const asset of new Set(assets)) {
    assert.ok(fs.existsSync("." + asset), "missing asset: " + asset);
    assert.ok(server.includes("'" + asset + "'") || server.includes('"' + asset + '"'),
      "asset is not in the server allowlist: " + asset);
  }
});
