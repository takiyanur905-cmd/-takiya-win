"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
const server = fs.readFileSync("server.js", "utf8");
const script = fs.readFileSync("js/support-widget.js", "utf8");

test("reference support widget is visible but does not pretend live chat is connected", () => {
  assert.match(html, /id="referenceSupportWidget"/);
  assert.match(html, /id="startSupportChat"/);
  assert.match(html, /id="supportChatPanel"[^>]*hidden/);
  assert.match(html, /Offline · No agent connected/);
  assert.match(html, /messages are not sent to an agent/);
  assert.match(html, /id="supportChatMessage"[^>]*disabled/);
  assert.match(html, /Human Assist · Unavailable/);
  assert.match(html, /Send · Unavailable/);
  assert.match(html, /src="\/js\/support-widget\.js"/);
  assert.ok(server.includes('"/js/support-widget.js"'));
});

test("support widget opens, closes, and routes deposit help without sending messages", () => {
  function element() {
    return {
      hidden: false,
      textContent: "",
      attributes: {},
      listeners: {},
      focusCount: 0,
      scrollCount: 0,
      addEventListener(name, callback) { this.listeners[name] = callback; },
      setAttribute(name, value) { this.attributes[name] = value; },
      focus() { this.focusCount++; },
      scrollIntoView() { this.scrollCount++; }
    };
  }
  const launcher = element();
  const panel = element();
  panel.hidden = true;
  const close = element();
  const notice = element();
  const wallet = element();
  const contact = element();
  const documentListeners = {};
  const nodes = {
    startSupportChat: launcher,
    supportChatPanel: panel,
    endSupportChat: close,
    supportChatNotice: notice,
    wallet,
    contact
  };
  const fakeDocument = {
    getElementById(id) { return nodes[id] || null; },
    addEventListener(name, callback) { documentListeners[name] = callback; }
  };
  vm.runInNewContext(script, { document: fakeDocument, window: { takiyaLang: "en" } });

  launcher.listeners.click();
  assert.equal(panel.hidden, false);
  assert.equal(launcher.attributes["aria-expanded"], "true");
  assert.equal(close.focusCount, 1);

  close.listeners.click();
  assert.equal(panel.hidden, true);
  assert.equal(launcher.attributes["aria-expanded"], "false");
  assert.equal(launcher.focusCount, 1);

  const topic = { dataset: { supportTopic: "deposit" } };
  documentListeners.click({ target: { closest: selector => selector === "[data-support-topic]" ? topic : null } });
  assert.match(notice.textContent, /Payment\/deposit service is not connected/);
  assert.equal(wallet.scrollCount, 1);
  assert.equal(contact.scrollCount, 0);
});
