"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const html = fs.readFileSync("index.html", "utf8");
const script = fs.readFileSync("js/currency-preference.js", "utf8");

test("reference display currencies are available without implying payment support", () => {
  const start = html.indexOf('id="displayCurrencySelect"');
  assert.ok(start >= 0, "display currency selector must exist");
  const end = html.indexOf("</select>", start);
  const select = html.slice(start, end);
  for (const code of ["USD", "BRL", "IDR", "INR", "MYR", "NPR", "PHP", "THB"]) {
    assert.match(select, new RegExp('value="' + code + '"'));
  }
  assert.match(html, /display preference only|শুধু প্রদর্শনের পছন্দ/i);
  assert.match(html, /demo balances and payments are unchanged|ডেমো ব্যালেন্স বা পেমেন্ট পরিবর্তন হয় না/i);
});

test("currency preference is persisted safely and does not alter wallet amounts", () => {
  assert.match(script, /takiyaDisplayCurrency/);
  assert.match(script, /SUPPORTED\.has\(saved\)/);
  assert.match(script, /localStorage\.setItem\(STORAGE_KEY, currency\)/);
  assert.match(script, /displayOnly: true/);
  assert.doesNotMatch(script, /cashDemoBalance|rewardPointsBalance|wallet_balances|convert_takiya_rewards/);
});
