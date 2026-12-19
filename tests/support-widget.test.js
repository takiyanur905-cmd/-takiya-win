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

test("support widget opens, closes, routes topics, and localizes notices without sending messages", () => {
  function element() {
    return {
      hidden: false, textContent: "", attributes: {}, listeners: {},
      focusCount: 0, scrollCount: 0,
      addEventListener(name, callback) { this.listeners[name] = callback; },
      setAttribute(name, value) { this.attributes[name] = value; },
      focus() { this.focusCount++; },
      scrollIntoView() { this.scrollCount++; }
    };
  }
  const launcher=element(), panel=element(), close=element(), notice=element();
  panel.hidden=true;
  const wallet=element(), contact=element(), documentListeners={};
  const nodes={startSupportChat:launcher,supportChatPanel:panel,endSupportChat:close,supportChatNotice:notice,wallet,contact};
  const fakeDocument={getElementById(id){return nodes[id]||null;},addEventListener(name,callback){documentListeners[name]=callback;}};
  const fakeWindow={takiyaLang:"en"};
  vm.runInNewContext(script,{document:fakeDocument,window:fakeWindow});

  launcher.listeners.click();
  assert.equal(panel.hidden,false);
  assert.equal(launcher.attributes["aria-expanded"],"true");
  assert.equal(close.focusCount,1);
  documentListeners.keydown({key:"Escape"});
  assert.equal(panel.hidden,true);
  assert.equal(launcher.attributes["aria-expanded"],"false");
  assert.equal(launcher.focusCount,1);
  launcher.listeners.click();
  assert.equal(panel.hidden,false);
  close.listeners.click();
  assert.equal(panel.hidden,true);
  assert.equal(launcher.attributes["aria-expanded"],"false");
  assert.equal(launcher.focusCount,2);

  const route=topic=>documentListeners.click({target:{closest:selector=>selector==="[data-support-topic]"?{dataset:{supportTopic:topic}}:null}});
  route("deposit");
  assert.match(notice.textContent,/Payment\/deposit service is not connected/);
  assert.equal(wallet.scrollCount,1);
  fakeWindow.takiyaLang="bn";
  documentListeners["takiya-language-changed"]();
  assert.match(notice.textContent,/পেমেন্ট\/ডিপোজিট সেবা/);
  route("contact");
  assert.match(notice.textContent,/যাচাইকৃত সাপোর্ট যোগাযোগ/);
  assert.equal(contact.scrollCount,1);
  fakeWindow.takiyaLang="en";
  documentListeners["takiya-language-changed"]();
  assert.match(notice.textContent,/verified support contact has not been published/);
});
test("support widget exits safely when any required element is missing", () => {
  const required = ["startSupportChat", "supportChatPanel", "endSupportChat", "supportChatNotice"];
  for (const missing of required) {
    const listeners = {};
    const document = {
      getElementById(id) { return id === missing ? null : { addEventListener(name, callback) { listeners[id + ":" + name] = callback; } }; },
      addEventListener(name, callback) { listeners["document:" + name] = callback; }
    };
    assert.doesNotThrow(() => vm.runInNewContext(script, { document, window: { takiyaLang: "en" } }), missing);
    assert.deepEqual(Object.keys(listeners), [], missing + " should stop initialization");
  }
});

test("unknown support topics use the safe contact fallback without sending a message", () => {
  function node() {
    return { hidden: true, textContent: "", attributes: {}, listeners: {}, scrollCount: 0,
      addEventListener(name, callback) { this.listeners[name] = callback; },
      setAttribute(name, value) { this.attributes[name] = value; },
      focus() {}, scrollIntoView() { this.scrollCount++; } };
  }
  const launcher=node(), panel=node(), close=node(), notice=node(), wallet=node(), contact=node();
  const nodes={startSupportChat:launcher,supportChatPanel:panel,endSupportChat:close,supportChatNotice:notice,wallet,contact};
  const document={getElementById(id){return nodes[id]||null;},addEventListener(name,callback){this[name]=callback;}};
  const window={takiyaLang:"en"};
  vm.runInNewContext(script,{document,window});
  document.click({target:{closest:selector=>selector==="[data-support-topic]"?{dataset:{supportTopic:"unexpected"}}:null}});
  assert.match(notice.textContent,/verified support contact has not been published/);
  assert.equal(contact.scrollCount,1);
  assert.equal(wallet.scrollCount,0);
});
