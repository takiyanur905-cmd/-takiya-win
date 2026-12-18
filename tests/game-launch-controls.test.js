"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function element(dataset = {}) {
  const listeners = {};
  const attributes = {};
  const classes = new Set(["hidden"]);
  return {
    id: dataset.id || "",
    dataset,
    value: "",
    listeners,
    attributes,
    dispatched: [],
    focused: false,
    focusCount: 0,
    classList: {
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    addEventListener(name, callback) { listeners[name] = callback; },
    dispatchEvent(event) { this.dispatched.push(event.type); },
    setAttribute(name, value) { attributes[name] = String(value); },
    focus(options) { this.focused = true; this.focusCount += 1; this.focusOptions = options; },
    click() { listeners.click?.(); }
  };
}

function boot() {
  const game = element({ id: "quickMathGame", gameCategory: "math" });
  const button = element({ openGame: "quickMathGame" });
  const provider = element();
  const category = element();
  const search = element();
  const sort = element();
  const nodes = {
    quickMathGame: game,
    gameCategory: category,
    gameProvider: provider,
    gameSearch: search,
    gameSort: sort
  };
  const documentListeners = {};
  const document = {
    querySelectorAll(selector) {
      return selector === "[data-open-game]" ? [button] : [];
    },
    getElementById(id) { return nodes[id] || null; },
    addEventListener(name, callback) { documentListeners[name] = callback; }
  };
  class Event {
    constructor(type, options) { this.type = type; this.bubbles = options?.bubbles; }
  }
  vm.runInNewContext(fs.readFileSync("js/game-launch-controls.js", "utf8"), {
    document, Event
  });
  return { button, game, provider, category, search, sort, documentListeners };
}

test("launching a game clears stale provider, search, and sort filters before focusing it", () => {
  const app = boot();
  app.provider.value = "old-provider";
  app.category.value = "casino";
  app.search.value = "old search";
  app.sort.value = "az";

  app.button.click();

  assert.equal(app.provider.value, "all");
  assert.equal(app.category.value, "math");
  assert.equal(app.search.value, "");
  assert.equal(app.sort.value, "default");
  assert.deepEqual(app.provider.dispatched, ["change"]);
  assert.deepEqual(app.category.dispatched, ["change"]);
  assert.deepEqual(app.search.dispatched, ["input"]);
  assert.deepEqual(app.sort.dispatched, ["change"]);
  assert.equal(app.game.classList.contains("hidden"), false);
  assert.equal(app.game.focused, false, "focus waits until the games page is shown");

  app.documentListeners["takiya-page-shown"]({ detail: { page: "home" } });
  assert.equal(app.game.focused, false);
  app.documentListeners["takiya-page-shown"]({ detail: { page: "games" } });
  assert.equal(app.game.focused, true);
  assert.equal(app.game.attributes.tabindex, "-1");
  assert.equal(app.game.focusOptions.preventScroll, true);
});

test("a missing game target does not change filters or leave a pending focus", () => {
  const app = boot();
  app.button.dataset.openGame = "missingGame";
  app.provider.value = "keep-provider";
  app.category.value = "keep-category";
  app.search.value = "keep-search";
  app.sort.value = "keep-sort";

  app.button.click();
  app.documentListeners["takiya-page-shown"]({ detail: { page: "games" } });

  assert.equal(app.provider.value, "keep-provider");
  assert.equal(app.category.value, "keep-category");
  assert.equal(app.search.value, "keep-search");
  assert.equal(app.sort.value, "keep-sort");
  assert.equal(app.game.focused, false);
});


test("pending game focus ignores malformed page events and runs only once", () => {
  const app = boot();
  app.button.click();

  assert.doesNotThrow(() => app.documentListeners["takiya-page-shown"]({}));
  assert.equal(app.game.focusCount, 0, "a malformed event must not consume pending focus");

  app.documentListeners["takiya-page-shown"]({ detail: { page: "games" } });
  app.documentListeners["takiya-page-shown"]({ detail: { page: "games" } });
  assert.equal(app.game.focusCount, 1, "pending focus should be consumed after the games page is shown");
});
