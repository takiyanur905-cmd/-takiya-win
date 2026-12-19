"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function element() {
  const listeners = {};
  const children = [];
  const attributes = {};
  return {
    children, listeners, attributes, dataset: {}, className: "", textContent: "",
    classList: { add() {} },
    append(...items) { children.push(...items); },
    addEventListener(name, callback) { listeners[name] = callback; },
    querySelector(selector) {
      if (selector.startsWith("[data-reference-merged-category=")) return null;
      if (selector.startsWith('option[value="')) {
        const value = selector.slice(14, -2);
        return children.find(child => child.value === value) || null;
      }
      return null;
    },
    querySelectorAll(selector) {
      if (selector === "[data-reference-merged-category]") return children.filter(child => child.dataset.referenceMergedCategory);
      if (selector === "[data-en][data-bn]") return children.filter(child => child.dataset.en !== undefined && child.dataset.bn !== undefined);
      if (selector === "option[data-en][data-bn]") return children.filter(child => child.tagName === "OPTION" && child.dataset.en !== undefined);
      return [];
    }
  };
}

function boot() {
  const grid = element();
  const select = element();
  const listeners = {};
  const document = {
    querySelector(selector) { return selector === "#categories .catalog-grid" ? grid : null; },
    getElementById(id) { return id === "gameCategory" ? select : null; },
    createElement(tag) { const node = element(); node.tagName = tag.toUpperCase(); return node; },
    addEventListener(name, callback) { listeners[name] = callback; },
    querySelectorAll(selector) {
      if (selector === "[data-reference-merged-category]") return grid.children.filter(child => child.dataset.referenceMergedCategory);
      return [];
    }
  };
  const window = { takiyaLang: "en" };
  vm.runInNewContext(fs.readFileSync("js/reference-category-merge.js", "utf8"), { document, window, Object });
  return { grid, select, listeners, window };
}

test("reference Live Casino and Casino Games remain separate categories", () => {
  const app = boot();
  assert.deepEqual(app.grid.children.map(card => card.dataset.referenceMergedCategory), ["Live Casino", "Casino Games"]);
  assert.equal(app.select.children.find(option => option.value === "live-casino")?.textContent, "Live Casino");
  assert.equal(app.select.children.find(option => option.value === "casino-games")?.textContent, "Casino Games");
  for (const card of app.grid.children) {
    assert.match(card.children[1].textContent, /no game launch is connected|no playable titles are connected/i);
    assert.equal(card.children[3].dataset.browseProviderCategory, card.dataset.referenceMergedCategory);
  }
});

test("merged reference category labels and filters update to Bengali", () => {
  const app = boot();
  app.window.takiyaLang = "bn";
  app.listeners["takiya-language-changed"]();
  assert.equal(app.grid.children[0].children[0].textContent, "🎥 লাইভ ক্যাসিনো");
  assert.equal(app.grid.children[1].children[0].textContent, "🎰 ক্যাসিনো গেমস");
  assert.equal(app.select.children.find(option => option.value === "live-casino").textContent, "লাইভ ক্যাসিনো");
  assert.equal(app.select.children.find(option => option.value === "casino-games").textContent, "ক্যাসিনো গেমস");
});
