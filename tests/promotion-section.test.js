"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const html = fs.readFileSync("index.html", "utf8");
const providerScript = fs.readFileSync("js/reference-provider-catalog.js", "utf8");
const start = html.indexOf('<section class="panel" id="promotion">');
const end = html.indexOf('<section class="panel" id="referral">', start);
assert.ok(start >= 0 && end > start, "promotion section must exist before referral");
const section = html.slice(start, end);

test("promotion page shows only verified announcements and an honest empty state", () => {
  assert.match(section, /No announcements yet/);
  assert.match(section, /There are no verified announcements to show right now/);
  assert.match(section, /Official updates/);
  assert.match(section, /No cash bonuses, wagering offers or paid promotions are provided/);
});

test("promotion game-library link resolves to the existing hot-games section", () => {
  assert.match(section, /href="#hotGames"/);
  assert.match(html, /<section[^>]*id="hotGames"/);
});

test("provider promotion dialog exposes reference categories without inventing game tiles", () => {
  assert.match(section, /id="openProviderPromotionGames"/);
  assert.match(section, /<dialog id="providerPromotionDialog"/);
  for (const category of ["eSport", "Sports", "Cricket", "Casino", "Slot", "Fishing", "Lottery", "Horse", "Crash"]) {
    assert.match(section, new RegExp('data-browse-provider-category="' + category + '"'));
  }
  assert.match(section, /verified provider game feed is not connected/i);
  assert.match(providerScript, /promotionDialog\.showModal\(\)/);
  assert.match(providerScript, /data-close-provider-promotion/);
  assert.match(html, /provider-promotion-dialog/);
  assert.match(html, /js\/reference-provider-catalog\.js/);
});

test("promotion feed does not expose an unverified claim or payment action", () => {
  const feedStart = section.indexOf('class="promotion-feed"');
  const feedEnd = section.indexOf('<div class="promotion-game-entry">');
  const feed = section.slice(feedStart, feedEnd);
  assert.doesNotMatch(feed, /claim|deposit|withdraw|cash bonus|wager/i);
  assert.doesNotMatch(feed, /<button\b/i);
});


test("announcement dialog supports manual access, persistent auto-dismiss, and verified announcement events", () => {
  const vm = require("node:vm");
  const listeners = {};
  const stored = new Map();
  function element() {
    return {
      open: false, hidden: false, textContent: "", attributes: {}, handlers: {}, focusCount: 0,
      setAttribute(name, value) { this.attributes[name] = String(value); },
      removeAttribute(name) { delete this.attributes[name]; },
      addEventListener(name, callback) { this.handlers[name] = callback; },
      focus() { this.focusCount += 1; },
      showModal() { this.open = true; },
      close() { this.open = false; this.handlers.close?.(); }
    };
  }
  const trigger = element();
  const dialog = element();
  const closeButton = element();
  const dismissButton = element();
  const updatesLink = element();
  const emptyState = element();
  const messagePanel = element();
  messagePanel.hidden = true;
  const messageTitle = element();
  const messageBody = element();
  dialog.querySelector = selector => selector === "a" ? updatesLink : null;
  const nodes = {
    openAnnouncementPopup: trigger,
    announcementDialog: dialog,
    closeAnnouncementPopup: closeButton,
    dismissAnnouncementPopup: dismissButton,
    announcementDialogEmpty: emptyState,
    announcementDialogContent: messagePanel,
    announcementMessageTitle: messageTitle,
    announcementMessageBody: messageBody
  };
  const document = {
    getElementById(id) { return nodes[id] || null; },
    addEventListener(name, callback) { listeners[name] = callback; }
  };
  const window = { localStorage: {
    getItem(key) { return stored.get(key) || null; },
    setItem(key, value) { stored.set(key, value); }
  }};
  vm.runInNewContext(fs.readFileSync("js/announcement-popup.js", "utf8"), { document, window });
  listeners.DOMContentLoaded();

  trigger.handlers.click();
  assert.equal(dialog.open, true, "manual announcement access should always work");
  closeButton.handlers.click();
  assert.equal(dialog.open, false);
  assert.equal(trigger.attributes["aria-expanded"], "false");

  dismissButton.handlers.click();
  assert.equal(stored.get("takiyaAnnouncementAutoDismissed"), "true");
  assert.equal(dialog.open, false);

  listeners["takiya-announcement-ready"]({ detail: {
    verified: true, title: "Verified update", message: "A verified announcement."
  }});
  assert.equal(dialog.open, false, "dismissed users should not see automatic popups");
  assert.equal(messageTitle.textContent, "Verified update", "verified content remains available manually");
  assert.equal(emptyState.hidden, true);
  assert.equal(messagePanel.hidden, false);

  trigger.handlers.click();
  assert.equal(dialog.open, true, "manual access must remain available after opting out");

  stored.delete("takiyaAnnouncementAutoDismissed");
  dialog.close();
  listeners["takiya-announcement-ready"]({ detail: {
    verified: false, title: "Unverified", message: "Must not display."
  }});
  assert.equal(dialog.open, false, "unverified announcements must never auto-open");
  listeners["takiya-announcement-ready"]({ detail: {
    verified: true, title: "Another update", message: "Trusted update text."
  }});
  assert.equal(dialog.open, true, "verified announcements may auto-open when not dismissed");
  assert.equal(messageTitle.textContent, "Another update");
  assert.equal(messageBody.textContent, "Trusted update text.");
});


test("announcement popup remains usable when localStorage reads and writes throw", () => {
  const vm = require("node:vm");
  const listeners = {};
  function element() {
    return {
      open: false, hidden: false, textContent: "", attributes: {}, handlers: {},
      setAttribute(name, value) { this.attributes[name] = String(value); },
      removeAttribute(name) { delete this.attributes[name]; },
      addEventListener(name, callback) { this.handlers[name] = callback; },
      focus() {},
      showModal() { this.open = true; },
      close() { this.open = false; this.handlers.close?.(); }
    };
  }
  const trigger = element();
  const dialog = element();
  const closeButton = element();
  const dismissButton = element();
  dialog.querySelector = () => null;
  const nodes = {
    openAnnouncementPopup: trigger,
    announcementDialog: dialog,
    closeAnnouncementPopup: closeButton,
    dismissAnnouncementPopup: dismissButton
  };
  const document = {
    getElementById(id) { return nodes[id] || null; },
    addEventListener(name, callback) { listeners[name] = callback; }
  };
  const window = { localStorage: {
    getItem() { throw new Error("storage unavailable"); },
    setItem() { throw new Error("storage unavailable"); }
  }};
  vm.runInNewContext(fs.readFileSync("js/announcement-popup.js", "utf8"), { document, window });
  listeners.DOMContentLoaded();

  trigger.handlers.click();
  assert.equal(dialog.open, true, "manual opening must work when storage cannot be read");
  dismissButton.handlers.click();
  assert.equal(dialog.open, false, "dismiss must close even when storage cannot be written");
  trigger.handlers.click();
  assert.equal(dialog.open, true, "manual opening must remain available after failed persistence");
});
