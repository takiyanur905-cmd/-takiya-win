"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("VIP page title and active panel follow route and language changes", () => {
  const listeners = {};
  const makeNode = dataset => ({
    dataset: { ...dataset },
    hidden: false,
    attributes: {},
    classes: new Set(),
    classList: {
      toggle(name, enabled) { if (enabled) this.owner.classes.add(name); else this.owner.classes.delete(name); },
      owner: null
    },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; }
  });
  const panels = ["levels", "weekly", "monthly"].map(name => makeNode({ vipPanel: name }));
  const links = ["levels", "weekly", "monthly"].map(name => {
    const link = makeNode({ vipPageLink: name });
    link.classList.owner = link;
    return link;
  });
  panels.forEach(panel => { panel.classList.owner = panel; });
  const pageTitle = { textContent: "", dataset: {} };
  const vip = {
    querySelectorAll(selector) {
      if (selector === "[data-vip-panel]") return panels;
      if (selector === "[data-vip-page-link]") return links;
      return [];
    },
    querySelector(selector) {
      return selector === "[data-vip-page-title]" ? pageTitle : null;
    }
  };
  const document = {
    title: "",
    documentElement: { lang: "en" },
    getElementById(id) { return id === "vip" ? vip : null; },
    addEventListener(name, callback) { listeners[name] = callback; }
  };
  const window = { location: { pathname: "/vip/weekly-rewards", search: "" } };
  const code = fs.readFileSync(require.resolve("../js/vip-section.js"), "utf8");
  vm.runInNewContext(code, { document, window, URLSearchParams });
  listeners.DOMContentLoaded();
  assert.equal(pageTitle.textContent, "Weekly Rewards");
  assert.equal(document.title, "Weekly Rewards | Takiya Win");
  assert.equal(panels[1].hidden, false);
  assert.equal(links[1].attributes["aria-current"], "page");

  document.documentElement.lang = "bn";
  listeners["takiya-language-changed"]();
  assert.equal(pageTitle.textContent, "সাপ্তাহিক পুরস্কার");
  assert.equal(document.title, "সাপ্তাহিক পুরস্কার | Takiya Win");

  listeners["takiya-vip-page-change"]({ detail: { page: "monthly" } });
  assert.equal(pageTitle.textContent, "মাসিক পুরস্কার");
  assert.equal(panels[2].hidden, false);
  assert.equal(links[2].attributes["aria-current"], "page");
  assert.equal(panels[0].hidden, true);
  assert.equal(panels[1].hidden, true);
  assert.equal(links[0].attributes["aria-current"], undefined);
  assert.equal(links[1].attributes["aria-current"], undefined);

  listeners["takiya-vip-page-change"]({ detail: { page: "not-a-vip-page" } });
  assert.equal(pageTitle.textContent, "VIP বিশেষাধিকার");
  assert.equal(panels[0].hidden, false);
  assert.equal(panels[1].hidden, true);
  assert.equal(panels[2].hidden, true);
  assert.equal(links[0].attributes["aria-current"], "page");
  assert.equal(links[2].attributes["aria-current"], undefined);
});


test("VIP deep links resolve every supported path and query route", () => {
  const cases = [
    ["/vip", "", "levels"],
    ["/vip/", "", "levels"],
    ["/vip/specialist", "", "levels"],
    ["/vip/weekly-rewards", "", "weekly"],
    ["/vip/monthly-rewards", "", "monthly"],
    ["/", "?vip=specialist", "levels"],
    ["/", "?vip=weekly", "weekly"],
    ["/", "?vip=monthly", "monthly"],
    ["/vip/weekly-rewards", "?vip=monthly", "monthly"]
  ];

  for (const [pathname, search, expected] of cases) {
    const listeners = {};
    const panels = ["levels", "weekly", "monthly"].map(name => ({
      dataset: { vipPanel: name }, hidden: false
    }));
    const links = ["levels", "weekly", "monthly"].map(name => ({
      dataset: { vipPageLink: name }, attributes: {}, classes: new Set(),
      classList: { toggle(name, enabled) { if (enabled) this.owner.classes.add(name); else this.owner.classes.delete(name); } },
      setAttribute(name, value) { this.attributes[name] = value; },
      removeAttribute(name) { delete this.attributes[name]; }
    }));
    links.forEach(link => { link.classList.owner = link; });
    const title = { textContent: "", dataset: {} };
    const vip = {
      querySelectorAll(selector) {
        return selector === "[data-vip-panel]" ? panels : links;
      },
      querySelector() { return title; }
    };
    const document = {
      title: "", documentElement: { lang: "en" },
      getElementById(id) { return id === "vip" ? vip : null; },
      addEventListener(name, callback) { listeners[name] = callback; }
    };
    vm.runInNewContext(fs.readFileSync(require.resolve("../js/vip-section.js"), "utf8"), {
      document, window: { location: { pathname, search } }, URLSearchParams
    });
    listeners.DOMContentLoaded();
    assert.equal(panels.find(panel => !panel.hidden).dataset.vipPanel, expected, pathname + search);
    assert.equal(links.find(link => link.attributes["aria-current"] === "page").dataset.vipPageLink, expected);
  }
});

test("VIP script exits cleanly when the VIP section is not present", () => {
  const listeners = {};
  const document = {
    getElementById() { return null; },
    addEventListener(name, callback) { listeners[name] = callback; }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve("../js/vip-section.js"), "utf8"), {
    document, window: { location: { pathname: "/", search: "" } }, URLSearchParams
  });
  listeners.DOMContentLoaded();
  assert.deepEqual(Object.keys(listeners), ["DOMContentLoaded"]);
});
