"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function node(id, href = "") {
  const attributes = {};
  const classes = new Set();
  return {
    id, href, dataset: {}, attributes, classes,
    classList: {
      toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    setAttribute(name, value) { attributes[name] = String(value); },
    removeAttribute(name) { delete attributes[name]; }
  };
}

function boot(url = "https://takiya.test/") {
  const pages = ["home", "categories", "referenceProviderCatalog", "hotGames", "liveSports", "promotion", "referral", "dailyRewards", "vip", "tournament", "account", "wallet", "games", "about", "download", "contact", "supportChatPanel", "privacy", "terms", "responsibleGaming", "certifiedBy"].map(id => node(id));
  const links = [
    node("homeLink", "https://takiya.test/"),
    node("gamesLink", "https://takiya.test/#games"),
    node("vipLink", "https://takiya.test/vip/weekly-rewards"),
    node("externalLink", "https://example.com/"),
    ...["about", "download", "contact", "privacy", "terms", "responsibleGaming", "certifiedBy"]
      .map(id => node(id + "Link", "https://takiya.test/#" + id))
  ];
  const main = { querySelectorAll: selector => selector === ":scope > .panel[id]" ? pages : [] };
  const listeners = {};
  const dispatched = [];
  const historyCalls = [];
  const document = {
    querySelector: selector => selector === "main" ? main : null,
    querySelectorAll: selector => selector === "#siteSidebar a[href]" ? links : [],
    addEventListener(name, fn) { listeners[name] = fn; },
    dispatchEvent(event) { dispatched.push(event); }
  };
  const location = new URL(url);
  const windowListeners = {};
  const window = {
    location,
    history: { pushState(state, title, next) { historyCalls.push({ state, next }); } },
    addEventListener(name, fn) { windowListeners[name] = fn; },
    scrollTo(options) { this.lastScroll = options; }
  };
  class CustomEvent {
    constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
  }
  vm.runInNewContext(fs.readFileSync("js/page-navigation.js", "utf8"), {
    document, window, URL, URLSearchParams, CustomEvent
  });
  return { pages, links, listeners, dispatched, historyCalls, windowListeners, window, document };
}

function clickTarget({ link = null, page = null, category = null, provider = null, game = null } = {}) {
  return {
    closest(selector) {
      if (selector === "a[href]") return link;
      if (selector === "[data-open-page]") return page;
      if (selector === "[data-browse-category]") return category;
      if (selector === "[data-browse-provider-category]") return provider;
      if (selector === "[data-open-game]") return game;
      return null;
    }
  };
}

test("initial route selects only the requested panel and emits the matching page event", () => {
  const app = boot("https://takiya.test/?vip=monthly");
  assert.equal(app.pages.find(page => page.id === "vip").attributes["aria-hidden"], "false");
  assert.equal(app.pages.filter(page => page.attributes["aria-hidden"] === "false").length, 1);
  assert.ok(app.dispatched.some(event => event.type === "takiya-vip-page-change" && event.detail.page === "monthly"));
  assert.ok(app.dispatched.some(event => event.type === "takiya-page-shown" && event.detail.page === "vip"));
});

test("same-origin hash links and page buttons navigate while external links remain untouched", () => {
  const app = boot();
  let prevented = 0;
  app.listeners.click({ target: clickTarget({ link: app.links[1] }), preventDefault() { prevented++; } });
  assert.equal(prevented, 1);
  assert.equal(app.pages.find(page => page.id === "games").attributes["aria-hidden"], "false");
  assert.equal(app.historyCalls.at(-1).next, "/#games");
  assert.equal(app.links[1].attributes["aria-current"], "page");

  const pageButton = node("openVip");
  pageButton.dataset.openPage = "vip";
  app.listeners.click({ target: clickTarget({ page: pageButton }), preventDefault() { prevented++; } });
  assert.equal(app.pages.find(page => page.id === "vip").attributes["aria-hidden"], "false");
  assert.equal(app.historyCalls.at(-1).next, "/?vip=specialist");

  app.listeners.click({ target: clickTarget({ link: app.links[3] }), preventDefault() { prevented++; } });
  assert.equal(prevented, 2, "external navigation must not be intercepted");
});

test("category and provider browse controls open their corresponding catalog pages", () => {
  const app = boot();
  const category = node("category"); category.dataset.browseCategory = "math";
  app.listeners.click({ target: clickTarget({ category }), preventDefault() {} });
  assert.equal(app.pages.find(page => page.id === "games").attributes["aria-hidden"], "false");

  const provider = node("provider"); provider.dataset.browseProviderCategory = "Slot";
  app.listeners.click({ target: clickTarget({ provider }), preventDefault() {} });
  assert.equal(app.pages.find(page => page.id === "referenceProviderCatalog").attributes["aria-hidden"], "false");
});

test("back and forward navigation restore the route without pushing duplicate history", () => {
  const app = boot("https://takiya.test/#games");
  const before = app.historyCalls.length;
  app.window.location.hash = "#vip";
  app.window.location.search = "?vip=weekly";
  app.windowListeners.popstate();
  assert.equal(app.pages.find(page => page.id === "vip").attributes["aria-hidden"], "false");
  assert.equal(app.historyCalls.length, before);
  assert.ok(app.dispatched.some(event => event.type === "takiya-vip-page-change" && event.detail.page === "weekly"));
});

test("malformed hashes and unknown page targets safely fall back to home", () => {
  const app = boot("https://takiya.test/#%E0%A4%A");
  assert.equal(app.pages.find(page => page.id === "home").attributes["aria-hidden"], "false");
  const badPage = node("bad"); badPage.dataset.openPage = "not-a-page";
  app.listeners.click({ target: clickTarget({ page: badPage }), preventDefault() {} });
  assert.equal(app.historyCalls.length, 0);
  assert.equal(app.pages.find(page => page.id === "home").attributes["aria-hidden"], "false");
});



test("invalid VIP query links fall back to the specialist route", () => {
  const app = boot();
  const invalidVipLink = node("invalidVipLink", "https://takiya.test/?vip=unknown");
  let prevented = false;
  app.listeners.click({
    target: clickTarget({ link: invalidVipLink }),
    preventDefault() { prevented = true; }
  });
  assert.equal(prevented, true);
  assert.equal(app.pages.find(page => page.id === "vip").attributes["aria-hidden"], "false");
  assert.equal(app.historyCalls.at(-1).next, "/?vip=specialist");
  assert.ok(app.dispatched.some(event =>
    event.type === "takiya-vip-page-change" && event.detail.page === "specialist"
  ));
});

test("all supported VIP deep links select the VIP panel without rewriting browser history", () => {
  const routes = [
    ["https://takiya.test/vip", "specialist"],
    ["https://takiya.test/vip/specialist", "specialist"],
    ["https://takiya.test/vip/weekly-rewards", "weekly"],
    ["https://takiya.test/vip/monthly-rewards", "monthly"],
    ["https://takiya.test/?vip=specialist", "specialist"],
    ["https://takiya.test/?vip=weekly", "weekly"],
    ["https://takiya.test/?vip=monthly", "monthly"]
  ];
  for (const [url, expected] of routes) {
    const app = boot(url);
    assert.equal(app.pages.find(page => page.id === "vip").attributes["aria-hidden"], "false", url);
    assert.equal(app.historyCalls.length, 0, "initial deep-link loading must not push history");
    assert.ok(app.dispatched.some(event =>
      event.type === "takiya-vip-page-change" && event.detail.page === expected
    ), url);
  }
});

test("VIP path links update the selected VIP subpage and preserve the matching URL", () => {
  const app = boot();
  let prevented = false;
  app.listeners.click({
    target: clickTarget({ link: app.links[2] }),
    preventDefault() { prevented = true; }
  });
  assert.equal(prevented, true);
  assert.equal(app.pages.find(page => page.id === "vip").attributes["aria-hidden"], "false");
  assert.equal(app.historyCalls.at(-1).next, "/?vip=weekly");
  assert.ok(app.dispatched.some(event =>
    event.type === "takiya-vip-page-change" && event.detail.page === "weekly"
  ));
});

test("remaining information pages navigate to the correct panel and update page state", () => {
  const targets = ["about", "download", "contact", "privacy", "terms", "responsibleGaming", "certifiedBy"];
  for (const target of targets) {
    const app = boot();
    const pageButton = node("open-" + target);
    pageButton.dataset.openPage = target;
    let prevented = false;
    app.listeners.click({
      target: clickTarget({ page: pageButton }),
      preventDefault() { prevented = true; }
    });
    assert.equal(prevented, true, target + " navigation should be handled");
    assert.equal(app.pages.find(page => page.id === target).attributes["aria-hidden"], "false", target);
    assert.equal(app.pages.filter(page => page.attributes["aria-hidden"] === "false").length, 1, target);
    assert.equal(app.historyCalls.at(-1).next, "/#" + target, target + " URL");
    assert.ok(app.dispatched.some(event => event.type === "takiya-page-shown" && event.detail.page === target), target + " page event");
  }
});


test("information-page sidebar and footer hash links navigate to their matching panels", () => {
  const targets = ["about", "download", "contact", "privacy", "terms", "responsibleGaming", "certifiedBy"];
  for (const target of targets) {
    const app = boot();
    const link = app.links.find(item => item.href.endsWith("#" + target));
    assert.ok(link, "expected a test link for " + target);
    let prevented = false;
    app.listeners.click({
      target: clickTarget({ link }),
      preventDefault() { prevented = true; }
    });
    assert.equal(prevented, true, target + " hash link should be handled");
    assert.equal(app.pages.find(page => page.id === target).attributes["aria-hidden"], "false", target);
    assert.equal(app.historyCalls.at(-1).next, "/#" + target, target + " route");
    assert.equal(link.attributes["aria-current"], "page", target + " active navigation state");
  }
});


test("hashchange navigation restores known pages, clears stale sidebar state, and ignores unknown hashes", () => {
  const app = boot("https://takiya.test/#about");
  const aboutLink = app.links.find(link => link.href.endsWith("#about"));
  assert.equal(aboutLink.attributes["aria-current"], "page");

  app.window.location.hash = "#wallet";
  app.windowListeners.hashchange();
  assert.equal(app.pages.find(page => page.id === "wallet").attributes["aria-hidden"], "false");
  assert.equal(app.pages.filter(page => page.attributes["aria-hidden"] === "false").length, 1);
  assert.equal(aboutLink.attributes["aria-current"], undefined);
  assert.ok(app.dispatched.some(event => event.type === "takiya-page-shown" && event.detail.page === "wallet"));

  app.window.location.hash = "#unknown-page";
  app.windowListeners.hashchange();
  assert.equal(app.pages.find(page => page.id === "home").attributes["aria-hidden"], "false");
  assert.equal(app.pages.filter(page => page.attributes["aria-hidden"] === "false").length, 1);
});

test("all remaining product panels navigate through page controls and keep one active panel", () => {
  const targets = [
    "categories", "referenceProviderCatalog", "hotGames", "liveSports",
    "promotion", "referral", "dailyRewards", "tournament",
    "account", "wallet", "games", "supportChatPanel"
  ];
  for (const target of targets) {
    const app = boot();
    const trigger = node("open-" + target);
    trigger.dataset.openPage = target;
    let prevented = false;
    app.listeners.click({
      target: clickTarget({ page: trigger }),
      preventDefault() { prevented = true; }
    });
    assert.equal(prevented, true, target + " click should be handled");
    assert.equal(app.pages.find(page => page.id === target).attributes["aria-hidden"], "false", target);
    assert.equal(app.pages.filter(page => page.attributes["aria-hidden"] === "false").length, 1, target);
    assert.equal(app.historyCalls.at(-1).next, "/#" + target, target + " route");
    assert.ok(app.dispatched.some(event =>
      event.type === "takiya-page-shown" && event.detail.page === target
    ), target + " should emit page-shown event");
  }
});


test("navigation initializes safely when main content is missing or has no page panels", () => {
  for (const main of [null, { querySelectorAll: () => [] }]) {
    const listeners = {};
    const document = {
      querySelector: selector => selector === "main" ? main : null,
      querySelectorAll: () => [],
      addEventListener(name, callback) { listeners[name] = callback; }
    };
    const window = {
      location: new URL("https://takiya.test/"),
      history: { pushState() { throw new Error("history must not be touched"); } },
      addEventListener() {},
      scrollTo() { throw new Error("page must not scroll without panels"); }
    };
    assert.doesNotThrow(() => vm.runInNewContext(
      fs.readFileSync("js/page-navigation.js", "utf8"),
      { document, window, URL, URLSearchParams, CustomEvent: class {} }
    ));
    assert.deepEqual(Object.keys(listeners), [], "no navigation listeners should be installed");
  }
});

test("percent-encoded Unicode hashes resolve to the matching page ID", () => {
  const app = boot("https://takiya.test/#%E0%A6%96%E0%A7%87%E0%A6%B2%E0%A6%BE");
  const unicodePage = node("খেলা");
  app.pages.push(unicodePage);
  // Reboot with the Unicode panel present before navigation initializes.
  const pages = [unicodePage, ...app.pages.filter(page => page.id !== "খেলা")];
  const main = { querySelectorAll: selector => selector === ":scope > .panel[id]" ? pages : [] };
  const listeners = {};
  const document = {
    querySelector: selector => selector === "main" ? main : null,
    querySelectorAll: () => [],
    addEventListener(name, callback) { listeners[name] = callback; },
    dispatchEvent() {}
  };
  const window = {
    location: new URL("https://takiya.test/#%E0%A6%96%E0%A7%87%E0%A6%B2%E0%A6%BE"),
    history: { pushState() {} },
    addEventListener(name, callback) { listeners["window:" + name] = callback; },
    scrollTo() {}
  };
  vm.runInNewContext(fs.readFileSync("js/page-navigation.js", "utf8"), {
    document, window, URL, URLSearchParams, CustomEvent: class {}
  });
  assert.equal(unicodePage.attributes["aria-hidden"], "false");
  assert.equal(pages.filter(page => page.attributes["aria-hidden"] === "false").length, 1);
});
