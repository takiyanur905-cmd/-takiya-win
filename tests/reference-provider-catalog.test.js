"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function node(dataset = {}) {
  const listeners = {};
  const attributes = {};
  const classes = new Set();
  const children = [];
  return {
    dataset: { ...dataset }, attributes, listeners, children,
    textContent: "", className: "",
    classList: {
      add(name) { classes.add(name); },
      toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    addEventListener(name, callback) { listeners[name] = callback; },
    setAttribute(name, value) { attributes[name] = String(value); },
    append(...items) { children.push(...items); },
    replaceChildren(...items) { children.splice(0, children.length, ...items); },
    querySelector(selector) {
      if (selector === "[data-provider-tabs]") return this.tabs;
      if (selector === "[data-provider-list]") return this.list;
      if (selector === "[data-provider-count]") return this.count;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === "button") return children.filter(child => child.tagName === "BUTTON");
      return [];
    },
    scrollIntoView() { this.scrolled = true; }
  };
}

function boot() {
  const root = node();
  const tabs = node();
  const list = node();
  const count = node();
  root.tabs = tabs; root.list = list; root.count = count;
  const search = node();
  const documentListeners = {};
  const document = {
    getElementById(id) { return id === "referenceProviderCatalog" ? root : id === "providerCatalogSearch" ? search : null; },
    createElement(tag) { const element = node(); element.tagName = tag.toUpperCase(); return element; },
    addEventListener(name, callback) { documentListeners[name] = callback; }
  };
  const window = { takiyaLang: "en" };
  vm.runInNewContext(fs.readFileSync("js/reference-provider-catalog.js", "utf8"), { document, window });
  return { root, tabs, list, count, search, documentListeners, window };
}

test("reference provider catalog retains the reference categories and filters JILI", () => {
  const app = boot();
  const tabNames = app.tabs.children.map(button => button.dataset.providerCategory);
  for (const category of ["Crash", "eSport", "Sports", "Cricket", "Casino", "Slot", "Fishing", "Lottery", "Horse", "Live Casino", "Casino Games"]) {
    assert.ok(tabNames.includes(category), "missing reference category: " + category);
  }
  assert.ok(Number.parseInt(app.count.textContent, 10) > 0);
  assert.ok(app.list.children.some(card => card.children.some(child => child.textContent === "JILI GAMING")));

  const slotTab = app.tabs.children.find(button => button.dataset.providerCategory === "Slot");
  slotTab.listeners.click();
  app.search.value = "jili";
  app.search.listeners.input();
  assert.equal(app.list.children.length, 1, "JILI appears once in the Slot category");
  assert.ok(app.list.children.every(card => card.children.some(child => child.textContent === "JILI GAMING")));
});

test("provider catalog labels and maintenance state update with language", () => {
  const app = boot();
  app.window.takiyaLang = "bn";
  app.documentListeners["takiya-language-changed"]();
  assert.equal(app.tabs.children[0].textContent, "সব");
  const slotTab = app.tabs.children.find(button => button.dataset.providerCategory === "Slot");
  slotTab.listeners.click();
  const maintenance = app.list.children.find(card => card.children.some(child => child.textContent === "MICRO GAMING"));
  assert.ok(maintenance, "maintenance provider remains listed");
  assert.equal(maintenance.children[2].textContent, "মেইনটেন্যান্স");
});

test("All view preserves providers that belong to more than one reference category", () => {
  const app = boot();
  const jiliCards = app.list.children.filter(card =>
    card.children.some(child => child.textContent === "JILI GAMING")
  );
  assert.equal(jiliCards.length, 2, "JILI should remain listed in both Slot and Fishing");
  const categories = jiliCards.map(card => card.children[1].textContent);
  assert.ok(categories.includes("Slot · JILI"));
  assert.ok(categories.includes("Fishing · JILI"));
  assert.equal(Number.parseInt(app.count.textContent, 10), 123, "All view should count category placements, not unique provider codes");
});


test("sidebar provider shortcuts select the requested catalog category and scroll to it",()=>{
  const app=boot();
  const shortcut={dataset:{browseProviderCategory:"Fishing"}};
  app.documentListeners.click({target:{closest(selector){
    return selector==="[data-browse-provider-category]" ? shortcut : null;
  }}});
  assert.equal(app.tabs.children.find(button=>button.classList.contains("is-active"))?.dataset.providerCategory,"Fishing");
  assert.ok(app.list.children.some(card=>card.children.some(child=>child.textContent==="JILI GAMING")));
  assert.equal(app.root.scrolled,true);
});
