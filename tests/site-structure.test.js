"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const html = fs.readFileSync("index.html", "utf8");
const alias = fs.readFileSync("index", "utf8");
const server = fs.readFileSync("server.js", "utf8");

test("homepage aliases stay byte-identical", () => {
  assert.equal(alias, html);
});

test("all HTML ids are unique", () => {
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual([...new Set(duplicates)], []);
});

test("all in-page links resolve to an existing element", () => {
  const ids = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]));
  const links = [...html.matchAll(/href=["']([^"']*#[^"']*)["']/g)].map(match => match[1]);
  const unresolved = links.filter(link => {
    if (/^(?:https?:)?\/\//i.test(link) || /^(?:mailto|tel):/i.test(link)) return false;
    const hash = link.slice(link.indexOf("#") + 1).split("?")[0];
    try { return Boolean(hash) && !ids.has(decodeURIComponent(hash)); }
    catch { return true; }
  });
  assert.deepEqual(unresolved, []);
});

test("page and game launch controls point to real elements", () => {
  const ids = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]));
  const pageTargets = [...html.matchAll(/data-open-page=["']([^"']+)["']/g)].map(match => match[1]);
  const gameTargets = [...html.matchAll(/data-open-game=["']([^"']+)["']/g)].map(match => match[1]);
  assert.ok(pageTargets.length > 0, "expected page navigation controls");
  assert.ok(gameTargets.length > 0, "expected game launch controls");
  assert.deepEqual([...new Set([...pageTargets, ...gameTargets].filter(target => !ids.has(target)))], []);
});

test("every local JS and CSS asset referenced by the homepage is served by the app", () => {
  const assets = [...html.matchAll(/(?:src|href)=["'](\/(?:js|games|css)\/[^"'?#]+)["']/g)]
    .map(match => match[1]);
  for (const asset of new Set(assets)) {
    assert.ok(fs.existsSync("." + asset), "missing asset: " + asset);
    assert.ok(server.includes("'" + asset + "'") || server.includes('"' + asset + '"'),
      "asset is not in the server allowlist: " + asset);
  }
});



test("business payment methods stay unavailable until real merchant integration is configured", () => {
  const sectionStart = html.indexOf('id="businessPaymentMethods"');
  const sectionEnd = html.indexOf('<!-- GAMES -->', sectionStart);
  assert.notEqual(sectionStart, -1, "expected the business payment methods section");
  assert.notEqual(sectionEnd, -1, "expected the games section after payment methods");
  const section = html.slice(sectionStart, sectionEnd);

  for (const [id, name] of [
    ["bkashPaymentMethod", "bKash"],
    ["nagadPaymentMethod", "Nagad"],
    ["rocketPaymentMethod", "Rocket"]
  ]) {
    const cardStart = section.indexOf('id="' + id + '"');
    assert.notEqual(cardStart, -1, "missing payment method card: " + name);
    const cardEnd = section.indexOf('</div>', cardStart);
    assert.notEqual(cardEnd, -1, "payment method card is not closed: " + name);
    const card = section.slice(cardStart, cardEnd);
    assert.match(card, /Merchant integration pending|মার্চেন্ট সংযোগ অপেক্ষমাণ/);
    const actions = [...card.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
    assert.equal(actions.length, 3, name + " should retain the three reference actions");
    assert.ok(actions.every(match => /\bdisabled(?:\s|=|>)/i.test(match[1])),
      name + " actions must remain disabled until a real provider integration is configured");
  }

  assert.match(section, /Merchant API credentials and provider approval are not connected yet/);
  assert.match(section, /কোনো পেমেন্ট, ট্রান্সফার বা ক্যাশ-আউট করা যাবে না/);
});

test("all visible form controls have programmatic labels", () => {
  const labels = new Set(
    [...html.matchAll(/<label\b[^>]*\bfor=["']([^"']+)["'][^>]*>/gi)]
      .map(match => match[1])
  );
  const controls = [...html.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)];
  const unlabeled = controls.filter(match => {
    const attributes = match[2];
    if (/\btype=["']hidden/i.test(attributes)) return false;
    const id = (attributes.match(/\bid=["']([^"']+)["']/i) || [])[1];
    const hasAccessibleName = /\baria-label=["'][^"']+["']|\baria-labelledby=["'][^"']+["']/i.test(attributes);
    return !hasAccessibleName && (!id || !labels.has(id));
  }).map(match => match[0].slice(0, 180));

  assert.deepEqual(unlabeled, [], "every visible input, select, and textarea needs a label");
  assert.ok(controls.length > 0, "expected the homepage to contain form controls");
});



test("every page navigation control resolves to exactly one top-level main panel", () => {
  const mainStart = html.indexOf("<main");
  const mainEnd = html.indexOf("</main>", mainStart);
  assert.ok(mainStart >= 0 && mainEnd > mainStart, "homepage must contain a main region");
  const main = html.slice(mainStart, mainEnd);
  const panelIds = [];
  let sectionDepth = 0;
  for (const match of main.matchAll(/<\\/?section\\b[^>]*>/gi)) {
    const tag = match[0];
    if (/^<\\//.test(tag)) {
      sectionDepth = Math.max(0, sectionDepth - 1);
      continue;
    }
    if (sectionDepth === 0 && /\\bclass=["'][^"']*\\bpanel\\b[^"']*["']/.test(tag)) {
      const id = (tag.match(/\\bid=["']([^"']+)["']/) || [])[1];
      if (id) panelIds.push(id);
    }
    sectionDepth++;
  }

  const pageTargets = [...html.matchAll(/data-open-page=["']([^"']+)["']/g)].map(match => match[1]);
  assert.ok(pageTargets.length > 0, "expected page navigation controls");
  for (const target of new Set(pageTargets)) {
    assert.equal(panelIds.filter(id => id === target).length, 1,
      "page target must resolve to exactly one top-level panel: " + target);
  }
});

function pageSection(id) {
  const start = html.indexOf('id="' + id + '"');
  assert.notEqual(start, -1, "missing page section: " + id);
  const end = html.indexOf('</section>', start);
  assert.notEqual(end, -1, "page section is not closed: " + id);
  return html.slice(start, end + '</section>'.length);
}

test("About and Download pages describe only currently available platform features", () => {
  const about = pageSection("about");
  assert.match(about, /Game Library/);
  assert.match(about, /Learn by Playing/);
  assert.match(about, /Language Choices/);
  assert.match(about, /Account & Progress/);

  const download = pageSection("download");
  assert.match(download, /There is no official Android APK or iOS app download at this time/);
  assert.match(download, /Add to Home Screen/);
  assert.match(download, /https:\/\/takiya-win-app-2026\.onrender\.com\//);
  assert.doesNotMatch(download, /href=["'][^"']+\.apk(?:\?|#|["'])/i);
});

test("Contact and support pages do not promise unavailable human support", () => {
  const contact = pageSection("contact");
  assert.match(contact, /verified support email or contact channel has not been configured yet/i);
  assert.match(contact, /Frequently asked questions/);
  assert.match(contact, /<details>/);

  const widget = html.slice(html.indexOf('id="referenceSupportWidget"'), html.indexOf('id="privacy"'));
  assert.match(widget, /Live chat is not connected yet/);
  assert.match(widget, /textarea[^>]*disabled/i);
  assert.match(widget, /support-chat-send[^>]*disabled/i);
  assert.match(widget, /Human Assist[^<]*<\/button>/);
});

test("Privacy, Terms, Responsible Gaming and certification disclosures remain accurate", () => {
  const privacy = pageSection("privacy");
  assert.match(privacy, /not a complete privacy policy/i);
  assert.match(privacy, /data retention, deletion requests, service-provider details/i);
  assert.match(privacy, /Supabase authentication service/i);

  const terms = pageSection("terms");
  assert.match(terms, /not a complete legal agreement/i);
  assert.match(terms, /cannot be deposited or withdrawn/i);
  assert.match(terms, /does not send money/i);

  const responsible = pageSection("responsibleGaming");
  assert.match(responsible, /Take breaks/);
  assert.match(responsible, /No betting or wagering activities are offered/i);

  const certified = pageSection("certifiedBy");
  assert.match(certified, /No certification or approval is currently claimed/i);
});
