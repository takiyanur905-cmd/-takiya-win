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


test("currency selector restores a saved choice and emits a display-only preference event", () => {
  const listeners = {};
  const events = [];
  const stored = new Map([["takiyaDisplayCurrency", "INR"]]);
  const select = { value: "", addEventListener(name, callback) { listeners[name] = callback; } };
  const status = { textContent: "" };
  const document = {
    documentElement: { dataset: {} },
    getElementById(id) { return id === "displayCurrencySelect" ? select : id === "displayCurrencyStatus" ? status : null; },
    dispatchEvent(event) { events.push(event); }
  };
  const window = {
    takiyaLang: "bn",
    localStorage: {
      getItem(key) { return stored.get(key) || null; },
      setItem(key, value) { stored.set(key, value); }
    }
  };
  class CustomEvent { constructor(type, options) { this.type = type; this.detail = options.detail; } }

  require("node:vm").runInNewContext(script, { document, window, CustomEvent });
  assert.equal(select.value, "INR");
  assert.equal(document.documentElement.dataset.displayCurrency, "INR");
  assert.equal(events[0].type, "takiya-currency-changed");
  assert.equal(events[0].detail.displayOnly, true);

  select.value = "PHP";
  listeners.change();
  assert.equal(stored.get("takiyaDisplayCurrency"), "PHP");
  assert.equal(document.documentElement.dataset.displayCurrency, "PHP");
  assert.match(status.textContent, /শুধু প্রদর্শন পছন্দ/);
  assert.equal(events[1].detail.currency, "PHP");
  assert.equal(events[1].detail.displayOnly, true);
});

test("invalid stored currency safely falls back to USD", () => {
  const select = { value: "", addEventListener() {} };
  const document = {
    documentElement: { dataset: {} },
    getElementById(id) { return id === "displayCurrencySelect" ? select : null; },
    dispatchEvent() {}
  };
  const window = { localStorage: { getItem() { return "NOT_A_CURRENCY"; } } };
  class CustomEvent { constructor(type, options) { this.type = type; this.detail = options.detail; } }
  require("node:vm").runInNewContext(script, { document, window, CustomEvent });
  assert.equal(select.value, "USD");
  assert.equal(document.documentElement.dataset.displayCurrency, "USD");
});


test("currency selector remains usable when browser storage is unavailable", () => {
  const listeners = {};
  const events = [];
  const select = {
    value: "",
    addEventListener(name, callback) { listeners[name] = callback; }
  };
  const status = { textContent: "" };
  const document = {
    documentElement: { dataset: {} },
    getElementById(id) { return id === "displayCurrencySelect" ? select : id === "displayCurrencyStatus" ? status : null; },
    dispatchEvent(event) { events.push(event); }
  };
  const window = {
    takiyaLang: "en",
    localStorage: {
      getItem() { throw new Error("storage denied"); },
      setItem() { throw new Error("storage denied"); }
    }
  };
  class CustomEvent { constructor(type, options) { this.type = type; this.detail = options.detail; } }

  require("node:vm").runInNewContext(script, { document, window, CustomEvent });
  assert.equal(select.value, "USD");
  select.value = "BRL";
  listeners.change();
  assert.equal(select.value, "BRL");
  assert.equal(document.documentElement.dataset.displayCurrency, "BRL");
  assert.equal(events.at(-1).detail.currency, "BRL");
  assert.equal(events.at(-1).detail.displayOnly, true);
  assert.match(status.textContent, /display preference only/i);
});

test("currency script exits safely when the selector is absent", () => {
  const document = {
    documentElement: { dataset: {} },
    getElementById() { return null; },
    dispatchEvent() { throw new Error("must not dispatch without selector"); }
  };
  const window = { localStorage: { getItem() { throw new Error("must not read storage"); } } };
  class CustomEvent { constructor(type, options) { this.type = type; this.detail = options.detail; } }
  assert.doesNotThrow(() => require("node:vm").runInNewContext(script, { document, window, CustomEvent }));
});
