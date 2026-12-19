"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const html = fs.readFileSync("index.html", "utf8");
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

test("promotion feed does not expose an unverified claim or payment action", () => {
  const feedStart = section.indexOf('class="promotion-feed"');
  const feedEnd = section.indexOf('<div class="promotion-library-link">');
  const feed = section.slice(feedStart, feedEnd);
  assert.doesNotMatch(feed, /claim|deposit|withdraw|cash bonus|wager/i);
  assert.doesNotMatch(feed, /<button\\b/i);
});
