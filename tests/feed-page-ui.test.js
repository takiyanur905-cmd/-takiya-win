"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const sports = fs.readFileSync("js/live-sports.js", "utf8");
const tournaments = fs.readFileSync("js/tournament-page.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");

test("live sports page has accessible status, event list, and a working refresh control", () => {
  assert.match(html, /id="liveSportsStatus"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(html, /id="liveSportsEvents"[^>]*aria-live="polite"/);
  assert.match(html, /id="refreshLiveSports"/);
  assert.match(sports, /refresh\.addEventListener\('click', load\)/);
  assert.match(sports, /refresh\.disabled = true/);
  assert.match(sports, /refresh\.disabled = false/);
});

test("live sports UI only renders connected provider events and handles all connection states", () => {
  assert.match(sports, /payload\.status === 'connected' && Array\.isArray\(payload\.events\)/);
  for (const state of ["unconfigured", "unavailable", "failed", "empty", "loading"]) {
    assert.match(sports, new RegExp(state));
  }
  assert.match(sports, /cache: 'no-store'/);
  assert.match(sports, /card\.append\(competition, teams, meta\)/);
  assert.doesNotMatch(sports, /innerHTML/);
});

test("live sports clears stale successful events when a later feed request fails", () => {
  assert.match(sports, /function showMessage\(key\) \{\s*currentEvents = \[\];/);
  assert.match(sports, /if \(currentEvents\.length\) \{\s*render\(currentEvents\)/);
});

test("live sports cards safely render provider fields as text and localize dates", () => {
  for (const expression of [
    /competition\.textContent = event\.competition/,
    /teams\.textContent = event\.home \+ ' vs ' \+ event\.away/,
    /meta\.textContent = \[event\.status, event\.score, date\]/,
    /toLocaleString\(language\(\) === 'bn' \? 'bn-BD' : 'en-GB'\)/
  ]) assert.match(sports, expression);
  assert.match(sports, /takiya-language-changed/);
});

test("tournament page exposes all status filters and accessible empty/loading states", () => {
  for (const state of ["all", "ongoing", "upcoming", "completed"]) {
    assert.match(html, new RegExp('data-tournament-filter="' + state + '"'));
  }
  assert.match(html, /id="tournamentFeedStatus"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(html, /id="tournamentEvents"[^>]*aria-live="polite"/);
  assert.match(html, /data-tournament-empty role="status" aria-live="polite"/);
  assert.match(html, /id="refreshTournaments"/);
});

test("tournament page filters only normalized statuses and keeps active filter accessible", () => {
  assert.match(tournaments, /events\.filter\(event => active === 'all' \|\| event\.status === active\)/);
  assert.match(tournaments, /button\.setAttribute\('aria-pressed', String\(selected\)\)/);
  assert.match(tournaments, /button\.classList\.toggle\('is-active', selected\)/);
  assert.match(tournaments, /data-tournament-filter/);
});

test("tournament page renders untrusted provider text safely and only shows results when completed", () => {
  for (const expression of [
    /heading\.textContent = event\.title/,
    /game\.textContent = event\.game/,
    /description\.textContent = event\.description/,
    /result\.textContent = event\.result/
  ]) assert.match(tournaments, expression);
  assert.match(tournaments, /event\.result && event\.status === 'completed'/);
  assert.doesNotMatch(tournaments, /innerHTML/);
  assert.match(tournaments, /cache: 'no-store'/);
});

test("both feed pages refresh on navigation and re-localize their displayed data", () => {
  assert.match(sports, /event\.detail\.page === 'liveSports'/);
  assert.match(tournaments, /event\.detail\.page === 'tournament'/);
  assert.match(sports, /takiya-language-changed/);
  assert.match(tournaments, /takiya-language-changed/);
});

test("empty tournament states preserve their actual reason when language changes", () => {
  assert.match(tournaments, /const messageKey = Object\.keys\(messages\.en\)\.find\(key =>/);
  assert.match(tournaments, /if \(messageKey\)\s*status\.textContent = messages\[language\(\)\]\[messageKey\]/);
  assert.match(tournaments, /let emptyMessageKey = 'all'/);
  assert.match(tournaments, /emptyMessageKey = Object\.prototype\.hasOwnProperty\.call\(messages\.en, messageKey\) \? messageKey : 'all'/);
  assert.match(tournaments, /setEmpty\(emptyMessageKey\)/);
  assert.doesNotMatch(tournaments, /else if \(status\.textContent\) load\(\)/);
});
