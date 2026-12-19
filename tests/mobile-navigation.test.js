"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function element() {
  const listeners = {};
  const attributes = {};
  const classes = new Set();
  return {
    listeners, attributes, focused: 0, visible: true,
    classList: {
      toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    addEventListener(name, callback) { listeners[name] = callback; },
    setAttribute(name, value) { attributes[name] = String(value); },
    getAttribute(name) { return attributes[name] ?? null; },
    focus() { this.focused++; },
    getClientRects() { return this.visible ? [{}] : []; },
    closest() { return null; }
  };
}

function boot() {
  const toggle = element();
  const sidebar = element();
  const backdrop = element();
  const first = element();
  const last = element();
  sidebar.querySelector = () => first;
  sidebar.querySelectorAll = () => [first, last];
  sidebar.contains = item => item === first || item === last;
  const documentListeners = {};
  const document = {
    body: { style: { overflow: "auto" } },
    activeElement: first,
    getElementById(id) {
      return ({ menuToggle: toggle, siteSidebar: sidebar, sidebarBackdrop: backdrop })[id] || null;
    },
    addEventListener(name, callback) { documentListeners[name] = callback; }
  };
  const mediaListeners = {};
  const mobileQuery = {
    matches: true,
    addEventListener(name, callback) { mediaListeners[name] = callback; }
  };
  const windowListeners = {};
  const window = {
    matchMedia: () => mobileQuery,
    addEventListener(name, callback) { windowListeners[name] = callback; }
  };
  vm.runInNewContext(fs.readFileSync("js/mobile-navigation.js", "utf8"), { document, window });
  return { toggle, sidebar, backdrop, first, last, document, documentListeners, mediaListeners, mobileQuery, windowListeners };
}

test("mobile drawer starts closed with synchronized accessibility attributes", () => {
  const app = boot();
  assert.equal(app.toggle.getAttribute("aria-expanded"), "false");
  assert.equal(app.sidebar.getAttribute("aria-hidden"), "true");
  assert.equal(app.backdrop.getAttribute("aria-hidden"), "true");
  assert.equal(app.document.body.style.overflow, "auto");
});

test("opening and closing the drawer restores the pre-existing body overflow value", () => {
  const app = boot();
  app.document.body.style.overflow = "clip";
  app.toggle.listeners.click();
  assert.equal(app.document.body.style.overflow, "hidden");
  app.toggle.listeners.click();
  assert.equal(app.document.body.style.overflow, "clip");
});

test("mobile menu opens with focus and locks background scrolling", () => {
  const app = boot();
  app.toggle.listeners.click();
  assert.equal(app.toggle.getAttribute("aria-expanded"), "true");
  assert.equal(app.sidebar.getAttribute("aria-hidden"), "false");
  assert.equal(app.backdrop.getAttribute("aria-hidden"), "false");
  assert.equal(app.document.body.style.overflow, "hidden");
  assert.equal(app.first.focused, 1);
});

test("Escape closes the menu, restores scrolling, and returns focus to the toggle", () => {
  const app = boot();
  app.toggle.listeners.click();
  let prevented = false;
  app.documentListeners.keydown({ key: "Escape", preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(app.toggle.getAttribute("aria-expanded"), "false");
  assert.equal(app.sidebar.getAttribute("aria-hidden"), "true");
  assert.equal(app.backdrop.getAttribute("aria-hidden"), "true");
  assert.equal(app.document.body.style.overflow, "auto");
  assert.equal(app.toggle.focused, 1);
});

test("Tab and Shift+Tab remain trapped inside the open mobile menu", () => {
  const app = boot();
  app.toggle.listeners.click();
  app.document.activeElement = app.last;
  let prevented = false;
  app.documentListeners.keydown({ key: "Tab", shiftKey: false, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(app.first.focused, 2);

  prevented = false;
  app.document.activeElement = app.first;
  app.documentListeners.keydown({ key: "Tab", shiftKey: true, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(app.last.focused, 1);
});

test("switching to desktop closes the mobile drawer and releases scroll lock", () => {
  const app = boot();
  app.toggle.listeners.click();
  app.mobileQuery.matches = false;
  app.windowListeners.resize();
  assert.equal(app.toggle.getAttribute("aria-expanded"), "false");
  assert.equal(app.document.body.style.overflow, "auto");
});


test("backdrop click closes the drawer and restores focus to the menu toggle",()=>{
 const app=boot();
 app.toggle.listeners.click();
 app.backdrop.listeners.click();
 assert.equal(app.toggle.getAttribute("aria-expanded"),"false");
 assert.equal(app.document.body.style.overflow,"auto");
 assert.equal(app.toggle.focused,1);
 assert.equal(app.sidebar.getAttribute("aria-hidden"),"true");
});

test("selecting a sidebar navigation item closes the drawer without stealing focus",()=>{
 const app=boot();
 app.toggle.listeners.click();
 const anchor={};
 app.sidebar.listeners.click({target:{closest(selector){return selector==='a, [data-browse-category], [data-browse-provider-category]'?anchor:null;}}});
 assert.equal(app.toggle.getAttribute("aria-expanded"),"false");
 assert.equal(app.document.body.style.overflow,"auto");
 assert.equal(app.toggle.focused,0);
 assert.equal(app.sidebar.getAttribute("aria-hidden"),"true");
});

test("empty mobile menu focus list keeps keyboard focus inside the drawer",()=>{
 const app=boot();
 app.toggle.listeners.click();
 app.sidebar.querySelectorAll=()=>[];
 app.document.activeElement=null;
 let prevented=false;
 app.documentListeners.keydown({key:"Tab",shiftKey:false,preventDefault(){prevented=true;}});
 assert.equal(prevented,true);
 assert.equal(app.sidebar.focused,1);
});


test("media-query changes close the drawer and restore desktop accessibility state",()=>{
 const app=boot();
 app.toggle.listeners.click();
 app.mobileQuery.matches=false;
 app.mediaListeners.change();
 assert.equal(app.toggle.getAttribute("aria-expanded"),"false");
 assert.equal(app.document.body.style.overflow,"auto");
 assert.equal(app.sidebar.getAttribute("aria-hidden"),"false");
 assert.equal(app.backdrop.getAttribute("aria-hidden"),"true");
});


test("mobile navigation exits safely when any required drawer element is missing", () => {
  for (const missingId of ["menuToggle", "siteSidebar", "sidebarBackdrop"]) {
    const document = {
      body: { style: { overflow: "auto" } },
      getElementById(id) { return id === missingId ? null : element(); },
      addEventListener() { throw new Error("listeners must not be registered for incomplete markup"); }
    };
    const window = {
      matchMedia() { throw new Error("media query must not be read for incomplete markup"); },
      addEventListener() {}
    };
    assert.doesNotThrow(() => vm.runInNewContext(
      fs.readFileSync("js/mobile-navigation.js", "utf8"), { document, window }
    ), "missing " + missingId);
  }
});

test("opening the drawer and tabbing skips hidden focusable elements", () => {
  const app = boot();
  app.first.visible = false;
  app.toggle.listeners.click();
  assert.equal(app.first.focused, 0, "hidden first item must not receive initial focus");
  assert.equal(app.last.focused, 1, "the first visible item receives initial focus");

  app.document.activeElement = app.last;
  let prevented = false;
  app.documentListeners.keydown({
    key: "Tab",
    shiftKey: false,
    preventDefault() { prevented = true; }
  });
  assert.equal(prevented, true);
  assert.equal(app.first.focused, 0);
  assert.equal(app.last.focused, 2, "focus remains on the only visible item");
});
