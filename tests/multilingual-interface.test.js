"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function boot(savedLanguage = "en") {
  const listeners = {};
  const dispatched = [];
  const select = {
    value: "",
    attributes: {},
    addEventListener(name, callback) { listeners[name] = callback; },
    setAttribute(name, value) { this.attributes[name] = String(value); }
  };
  const label = { textContent: "" };
  const nav = { attributes: {}, setAttribute(name, value) { this.attributes[name] = String(value); } };
  const title = {
    dataset: { en: "Home", bn: "হোম" },
    textContent: ""
  };
  const placeholder = {
    dataset: { enPlaceholder: "Search games", bnPlaceholder: "গেম খুঁজুন" },
    placeholder: ""
  };
  const aria = {
    dataset: { enAriaLabel: "Open menu", bnAriaLabel: "মেনু খুলুন" },
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = String(value); }
  };
  const document = {
    documentElement: { lang: "en", dir: "ltr" },
    querySelectorAll(selector) {
      if (selector === "[data-en]") return [title];
      if (selector === "[data-en-placeholder]") return [placeholder];
      if (selector === "[data-en-aria-label]") return [aria];
      return [];
    },
    querySelector(selector) { return selector === "aside.site-sidebar[aria-label]" ? nav : null; },
    getElementById(id) { return ({ languageSelect: select, languageLabel: label })[id] || null; },
    addEventListener(name, callback) { listeners["document:" + name] = callback; },
    dispatchEvent(event) { dispatched.push(event.type); }
  };
  const store = new Map([["takiya-language", savedLanguage]]);
  const localStorage = {
    getItem(key) { return store.get(key) ?? null; },
    setItem(key, value) { store.set(key, String(value)); }
  };
  class Event { constructor(type) { this.type = type; } }
  const window = {};
  vm.runInNewContext(fs.readFileSync("js/multilingual-interface.js", "utf8"), {
    document, window, localStorage, Event
  });
  return { select, label, nav, title, placeholder, aria, document, window, store, listeners, dispatched };
}

test("saved Arabic locale restores RTL direction and localized navigation labels", () => {
  const app = boot("ar");
  assert.equal(app.select.value, "ar");
  assert.equal(app.document.documentElement.lang, "ar");
  assert.equal(app.document.documentElement.dir, "rtl");
  assert.equal(app.label.textContent, "اللغة");
  assert.equal(app.nav.attributes["aria-label"], "التنقل الرئيسي");
});

test("language changes update text, placeholders, accessible labels, and notify the app", () => {
  const app = boot("en");
  app.select.value = "bn";
  app.listeners.change();
  assert.equal(app.document.documentElement.lang, "bn");
  assert.equal(app.document.documentElement.dir, "ltr");
  assert.equal(app.title.textContent, "হোম");
  assert.equal(app.placeholder.placeholder, "গেম খুঁজুন");
  assert.equal(app.aria.attributes["aria-label"], "মেনু খুলুন");
  assert.equal(app.label.textContent, "ভাষা");
  assert.equal(app.store.get("takiya-language"), "bn");
  assert.deepEqual(app.dispatched, ["takiya-language-changed"]);
});

test("unsupported saved language falls back to English and localizes known game messages", () => {
  const app = boot("xx");
  assert.equal(app.select.value, "en");
  assert.equal(app.document.documentElement.lang, "en");
  assert.equal(app.window.localizeTakiya("অভিনন্দন! সঠিক উত্তর।"), "Congratulations! Correct answer.");
  assert.equal(app.window.localizeTakiya("unmapped text"), "unmapped text");
});

test("invalid language selection safely falls back to English and synchronizes selector accessibility", () => {
  const app = boot("bn");
  app.select.value = "xx";
  app.listeners.change();
  assert.equal(app.select.value, "xx");
  assert.equal(app.document.documentElement.lang, "en");
  assert.equal(app.document.documentElement.dir, "ltr");
  assert.equal(app.title.textContent, "Home");
  assert.equal(app.label.textContent, "Language");
  assert.equal(app.select.attributes["aria-label"], "Language");
  assert.equal(app.nav.attributes["aria-label"], "Main navigation");
  assert.equal(app.store.get("takiya-language"), "en");
  assert.deepEqual(app.dispatched, ["takiya-language-changed"]);
});

test("Arabic and Urdu use RTL while other supported languages use LTR", () => {
  const arabic = boot("ur");
  assert.equal(arabic.document.documentElement.dir, "rtl");
  const hindi = boot("hi");
  assert.equal(hindi.document.documentElement.dir, "ltr");
});

test("all 16 advertised languages load a localized game message and the correct text direction", () => {
  const languages = ["en", "bn", "hi", "ur", "ne", "si", "ar", "fr", "es", "pt", "ru", "ms", "id", "th", "fil", "zh"];
  for (const language of languages) {
    const app = boot(language);
    assert.equal(app.select.value, language, "language should be accepted: " + language);
    assert.equal(app.document.documentElement.lang, language);
    assert.equal(app.document.documentElement.dir, ["ar", "ur"].includes(language) ? "rtl" : "ltr");
    assert.equal(typeof app.title.textContent, "string");
    assert.ok(app.title.textContent.length > 0, "homepage title should be available: " + language);
    const message = app.window.localizeTakiya("Congratulations! Correct answer.");
    assert.equal(typeof message, "string");
    assert.ok(message.length > 0, "game message should be available: " + language);
    if (language !== "en") {
      assert.notEqual(message, "Congratulations! Correct answer.", "game message should be translated: " + language);
    }
  }
});


test("all homepage text, placeholder, and accessible-label entries include Bengali translations", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const checks = [
    { name: "visible text", pattern: /<[^>]* data-en="([^"]*)"[^>]*>/g, bengali: / data-bn="([^"]+)"/ },
    { name: "input placeholders", pattern: /<[^>]* data-en-placeholder="([^"]*)"[^>]*>/g, bengali: / data-bn-placeholder="([^"]+)"/ },
    { name: "accessible labels", pattern: /<[^>]* data-en-aria-label="([^"]*)"[^>]*>/g, bengali: / data-bn-aria-label="([^"]+)"/ }
  ];

  for (const check of checks) {
    const entries = [...html.matchAll(check.pattern)];
    assert.ok(entries.length > 0, "homepage should include " + check.name);
    for (const entry of entries) {
      assert.ok(entry[1].trim(), check.name + " English value should not be empty");
      const translated = entry[0].match(check.bengali);
      assert.ok(translated && translated[1].trim(), check.name + " should include a Bengali translation for: " + entry[1]);
    }
  }
});
