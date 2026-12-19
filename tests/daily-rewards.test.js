"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("js/daily-rewards.js", "utf8");
const TODAY = "2026-12-19T12:00:00";
const YESTERDAY = "2026-12-18";

class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [TODAY])); }
}

function setup({ saved = null, language = "en", storageFails = false } = {}) {
  const grid = {
    children: [], listeners: {},
    addEventListener(name, callback) { this.listeners[name] = callback; },
    replaceChildren(fragment) { this.children = fragment.children || []; }
  };
  const status = { textContent: "" };
  const languageSelect = {
    value: language, listeners: {},
    addEventListener(name, callback) { this.listeners[name] = callback; },
    change(value) { this.value = value; this.listeners.change?.(); }
  };
  const storage = new Map();
  if (saved) storage.set("takiyaDailyDemoRewards", JSON.stringify(saved));
  const localStorage = {
    getItem(key) { if (storageFails) throw new Error("storage blocked"); return storage.get(key) ?? null; },
    setItem(key, value) { if (storageFails) throw new Error("storage blocked"); storage.set(key, value); }
  };
  const document = {
    getElementById(id) { return id === "dailyRewardsGrid" ? grid : id === "checkinStatus" ? status : id === "languageSelect" ? languageSelect : null; },
    createDocumentFragment() { return { children: [], append(child) { this.children.push(child); } }; },
    createElement(tag) {
      return {
        tagName: tag.toUpperCase(), className: "", classList: { add() {} },
        dataset: {}, children: [], textContent: "", type: "",
        append(...items) { this.children.push(...items); }
      };
    }
  };
  const window = { listeners: {}, addEventListener(name, callback) { this.listeners[name] = callback; } };
  vm.runInNewContext(source, { document, window, localStorage, Date: FixedDate, JSON, Number, String, Math });
  return { grid, status, languageSelect, storage, window };
}

function claim(setupResult) {
  const button = setupResult.grid.children.flatMap(card => card.children).find(child => child.dataset?.dailyClaim !== undefined);
  assert.ok(button, "expected a claim button");
  setupResult.grid.listeners.click({ target: { closest: selector => selector === "[data-daily-claim]" ? button : null } });
}

test("daily rewards render seven days and claim once per local calendar day", () => {
  const app = setup();
  assert.equal(app.grid.children.length, 7);
  assert.match(app.grid.children[0].children[0].textContent, /Day 1/);
  claim(app);
  assert.deepEqual(JSON.parse(app.storage.get("takiyaDailyDemoRewards")), { lastClaim: "2026-12-19", day: 1 });
  assert.match(app.status.textContent, /no money or points/i);
  assert.equal(app.grid.children.flatMap(card => card.children).some(child => child.dataset?.dailyClaim !== undefined), false);
});

test("consecutive check-ins advance the streak by one day", () => {
  const app = setup({ saved: { lastClaim: YESTERDAY, day: 3 } });
  assert.match(app.grid.children[3].children[0].textContent, /Day 4/);
  claim(app);
  assert.deepEqual(JSON.parse(app.storage.get("takiyaDailyDemoRewards")), { lastClaim: "2026-12-19", day: 4 });
});

test("a missed calendar day resets the next claim to day one", () => {
  const app = setup({ saved: { lastClaim: "2026-12-17", day: 6 } });
  assert.match(app.grid.children[0].children[0].textContent, /Day 1/);
  claim(app);
  assert.deepEqual(JSON.parse(app.storage.get("takiyaDailyDemoRewards")), { lastClaim: "2026-12-19", day: 1 });
});

test("blocked local storage degrades safely and explains the limitation", () => {
  const app = setup({ storageFails: true });
  assert.match(app.status.textContent, /cannot save progress/i);
  claim(app);
  assert.match(app.status.textContent, /session only/i);
  assert.match(app.status.textContent, /could not be saved/i);
  assert.match(app.status.textContent, /no money or points/i);
  assert.equal(app.grid.children.length, 7);
});

test("changing the language rerenders the daily check-in labels", () => {
  const app = setup();
  app.languageSelect.change("bn");
  assert.match(app.grid.children[0].children[0].textContent, /দিন 1/);
  assert.match(app.grid.children[0].children[2].textContent, /আজকের চেক-ইন নিন/);
});


test("a stale claim click cannot claim twice on the same day", () => {
  const app = setup();
  const staleButton = app.grid.children.flatMap(card => card.children)
    .find(child => child.dataset?.dailyClaim !== undefined);
  assert.ok(staleButton);
  app.grid.listeners.click({ target: { closest: selector => selector === "[data-daily-claim]" ? staleButton : null } });
  const firstSave = app.storage.get("takiyaDailyDemoRewards");
  app.grid.listeners.click({ target: { closest: selector => selector === "[data-daily-claim]" ? staleButton : null } });
  assert.equal(app.storage.get("takiyaDailyDemoRewards"), firstSave);
  assert.deepEqual(JSON.parse(firstSave), { lastClaim: "2026-12-19", day: 1 });
  assert.equal(app.grid.children.flatMap(card => card.children)
    .some(child => child.dataset?.dailyClaim !== undefined), false);
});

test("malformed persisted streak data is ignored instead of trusted", () => {
  const app = setup({ saved: { lastClaim: "2026-12-18", day: 999 } });
  assert.match(app.grid.children[0].children[0].textContent, /Day 1/);
  assert.match(app.grid.children[0].children[2].textContent, /Claim today/);
  claim(app);
  assert.deepEqual(JSON.parse(app.storage.get("takiyaDailyDemoRewards")), { lastClaim: "2026-12-19", day: 1 });
});
