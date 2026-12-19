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
    scrollIntoView() { this.scrolled = true; },
    closest() { return null; },
    showModal() { this.open = true; },
    close() { this.open = false; }
  };
}

function boot() {
  const root = node();
  const tabs = node();
  const list = node();
  const count = node();
  root.tabs = tabs; root.list = list; root.count = count;
  const search = node();
  const promotionDialog = node();
  const promotionOpen = node();
  const documentListeners = {};
  const document = {
    getElementById(id) {
      if (id === "referenceProviderCatalog") return root;
      if (id === "providerCatalogSearch") return search;
      if (id === "providerPromotionDialog") return promotionDialog;
      if (id === "openProviderPromotionGames") return promotionOpen;
      return null;
    },
    createElement(tag) { const element = node(); element.tagName = tag.toUpperCase(); return element; },
    addEventListener(name, callback) { documentListeners[name] = callback; }
  };
  const window = { takiyaLang: "en" };
  vm.runInNewContext(fs.readFileSync("js/reference-provider-catalog.js", "utf8"), { document, window });
  return { root, tabs, list, count, search, documentListeners, window, promotionDialog, promotionOpen };
}


test("provider search matches provider codes and category names, and Escape restores the active category", () => {
  const app = boot();
  app.tabs.children.find(button => button.dataset.providerCategory === "Sports").listeners.click();
  app.search.value = "bti";
  app.search.listeners.input();
  assert.equal(app.list.children.length, 1);
  assert.equal(app.list.children[0].children[0].textContent, "BTI");
  app.search.value = "sports";
  app.search.listeners.input();
  assert.ok(app.list.children.length > 0, "category name can be searched within its own category");
  app.search.value = "no-such-provider";
  app.search.listeners.input();
  assert.equal(app.list.children[0].textContent, "No providers found.");
  app.search.listeners.keydown({ key: "Escape" });
  assert.equal(app.search.value, "");
  assert.ok(app.list.children.length > 0, "Escape restores the active category list");
  assert.ok(app.list.children.every(card => card.children[1].textContent.startsWith("Sports ·")));
});

test("provider catalog empty state is localized and its live result count resets", () => {
  const app = boot();
  app.search.value = "definitely-not-a-provider";
  app.search.listeners.input();
  assert.equal(app.count.textContent, "0 providers");
  assert.equal(app.list.children.length, 1);
  assert.equal(app.list.children[0].textContent, "No providers found.");
  assert.equal(app.list.attributes["aria-live"], "polite");
  app.window.takiyaLang = "bn";
  app.documentListeners["takiya-language-changed"]();
  assert.equal(app.count.textContent, "0 টি প্রোভাইডার");
  assert.equal(app.list.children[0].textContent, "কোনো প্রোভাইডার পাওয়া যায়নি।");
  app.search.value = "";
  app.search.listeners.input();
  assert.equal(Number.parseInt(app.count.textContent, 10), 123);
});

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
  app.documentListeners.click({target:{closest(){ return shortcut; }}});
  assert.equal(app.tabs.children.find(button=>button.attributes["aria-pressed"]==="true")?.dataset.providerCategory,"Fishing");
  assert.ok(app.list.children.some(card=>card.children.some(child=>child.textContent==="JILI GAMING")));
  assert.equal(app.root.scrolled,true);
});


test("reference top-level provider categories remain present without dropping Takiya Win legacy categories", () => {
  const app = boot();
  const tabs = app.tabs.children.map(button => button.dataset.providerCategory);
  for (const category of ["eSport", "Sports", "Cricket", "Casino", "Slot", "Fishing", "Lottery", "Horse"]) {
    assert.ok(tabs.includes(category), "missing reference provider category: " + category);
  }
  // Crash and the derived casino filters are retained as existing Takiya Win navigation,
  // but they are not substituted for any of the reference's core categories.
  for (const category of ["Crash", "Live Casino", "Casino Games"]) {
    assert.ok(tabs.includes(category), "existing Takiya Win category was removed: " + category);
  }
  const legacyProviders = [
    ["Slot", "MASCOT GAMING"],
    ["Lottery", "C93 CONNECT"]
  ];
  for (const [category, provider] of legacyProviders) {
    app.tabs.children.find(button => button.dataset.providerCategory === category).listeners.click();
    assert.ok(app.list.children.some(card => card.children[0].textContent === provider),
      "existing provider should be retained until an approved removal: " + provider);
  }
});

test("reference maintenance markers are preserved in their exact categories", () => {
  const app = boot();
  const expected = {
    eSport: ["CMD368"],
    Sports: ["CMD368", "GABSYS SPORTS"],
    Casino: ["MICRO GAMING", "CG GAME"],
    Slot: ["MICRO GAMING", "GGSOFT", "MondoPlay"]
  };
  for (const [category, providers] of Object.entries(expected)) {
    app.tabs.children.find(button => button.dataset.providerCategory === category).listeners.click();
    for (const provider of providers) {
      const card = app.list.children.find(item => item.children[0].textContent === provider);
      assert.ok(card, category + " must include maintenance provider " + provider);
      assert.equal(card.children[2].className, "provider-maintenance",
        category + " must retain the reference maintenance marker for " + provider);
    }
  }
});


test("provider promotion panel opens, closes, and routes category choices into the directory", () => {
  const app = boot();
  app.promotionOpen.listeners.click();
  assert.equal(app.promotionDialog.open, true, "promotion panel should open from its trigger");

  app.promotionDialog.listeners.click({ target: app.promotionDialog });
  assert.equal(app.promotionDialog.open, false, "backdrop click should close the promotion panel");

  const categoryButton = { dataset: { browseProviderCategory: "Cricket" } };
  app.documentListeners.click({ target: { closest: selector =>
    selector === "[data-browse-provider-category]" ? categoryButton : null
  } });
  assert.equal(
    app.tabs.children.find(button => button.attributes["aria-pressed"] === "true")?.dataset.providerCategory,
    "Cricket",
    "promotion category selection should activate the matching provider directory"
  );
  assert.ok(app.list.children.some(card => card.children[1].textContent === "Cricket · BTI"));
});


test("provider search trims whitespace, ignores case, and preserves the selected category", () => {
  const app = boot();
  app.tabs.children.find(button => button.dataset.providerCategory === "Sports").listeners.click();
  app.search.value = "  bTi  ";
  app.search.listeners.input();
  assert.equal(app.list.children.length, 1);
  assert.equal(app.list.children[0].children[0].textContent, "BTI");
  assert.equal(app.count.textContent, "1 providers");
  assert.equal(app.tabs.children.find(button => button.attributes["aria-pressed"] === "true")?.dataset.providerCategory, "Sports");
  app.search.value = "  ";
  app.search.listeners.input();
  assert.ok(app.list.children.length > 1, "blank trimmed query restores the full selected category");
  assert.ok(app.list.children.every(card => card.children[1].textContent.startsWith("Sports ·")));
});
