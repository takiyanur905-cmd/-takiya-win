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



test("unknown VIP paths and query values fall back to the specialist panel", () => {
  for (const [pathname, search] of [["/vip/not-a-real-page", ""], ["/", "?vip=unknown"]]) {
    const listeners = {};
    const panels = ["levels", "weekly", "monthly"].map(name => ({ dataset: { vipPanel: name }, hidden: true }));
    const links = ["levels", "weekly", "monthly"].map(name => ({
      dataset: { vipPageLink: name }, attributes: {}, classes: new Set(),
      classList: { toggle(name, enabled) { if (enabled) this.owner.classes.add(name); else this.owner.classes.delete(name); } },
      setAttribute(name, value) { this.attributes[name] = value; },
      removeAttribute(name) { delete this.attributes[name]; }
    }));
    links.forEach(link => { link.classList.owner = link; });
    const title = { textContent: "", dataset: {} };
    const vip = {
      querySelectorAll(selector) { return selector === "[data-vip-panel]" ? panels : links; },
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
    assert.equal(panels.filter(panel => !panel.hidden).length, 1, pathname + search);
    assert.equal(panels[0].hidden, false, pathname + search);
    assert.equal(links[0].attributes["aria-current"], "page", pathname + search);
    assert.equal(title.textContent, "VIP Specialist", pathname + search);
  }
});

test("VIP specialist, weekly, and monthly tables contain all 30 ordered levels", () => {
  const html = fs.readFileSync("index.html", "utf8");
  for (const panelName of ["levels", "weekly", "monthly"]) {
    const panelStart = html.indexOf('data-vip-panel="' + panelName + '"');
    assert.ok(panelStart >= 0, "missing VIP panel: " + panelName);
    const tbodyStart = html.indexOf("<tbody>", panelStart);
    const tbodyEnd = html.indexOf("</tbody>", tbodyStart);
    assert.ok(tbodyStart > panelStart && tbodyEnd > tbodyStart, "missing table body: " + panelName);
    const tbody = html.slice(tbodyStart + 7, tbodyEnd);
    const rows = tbody.split("<tr>").slice(1).map(row => row.split("</tr>")[0]);
    assert.equal(rows.length, 30, panelName + " must contain 30 levels");
    rows.forEach((row, index) => {
      const cells = row.split("<td>").slice(1).map(cell => cell.split("</td>")[0]);
      assert.equal(cells[0]?.trim(), String(index + 1), panelName + " level order");
      assert.ok(cells.length >= 3, panelName + " row must include its reference values");
      assert.ok(cells.slice(1).every(value => value.replace(/<[^>]*>/g, "").trim().length > 0),
        panelName + " level " + (index + 1) + " has an empty value");
    });
  }
});

test("VIP specialist, weekly, and monthly tables match the supplied reference screenshots", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const levelsStart = html.indexOf('data-vip-panel="levels"');
  const weeklyStart = html.indexOf('data-vip-panel="weekly"');
  const monthlyStart = html.indexOf('data-vip-panel="monthly"');
  const levelsPanel = html.slice(levelsStart, weeklyStart);
  const weeklyPanel = html.slice(weeklyStart, monthlyStart);
  const monthlyPanel = html.slice(monthlyStart, html.indexOf("</section>", monthlyStart));
  assert.ok(levelsPanel.includes("All VIP Level 1–30 thresholds, upgrade rewards and rebate rates are transcribed from the supplied reference screenshots."));
  assert.match(weeklyPanel, /data-en="All Weekly Rewards levels 1–30 and their cumulative amounts and rewards are transcribed from the supplied reference screenshots\."/);
  assert.match(weeklyPanel, /All Weekly Rewards levels 1–30 and their cumulative amounts and rewards are transcribed from the supplied reference screenshots\./);
  const verifiedVipLevels = [
    '<tr><td>16</td><td>25,000,000</td><td>5,888</td><td>0.34%</td></tr>',
    '<tr><td>17</td><td>35,000,000</td><td>6,888</td><td>0.35%</td></tr>',
    '<tr><td>18</td><td>50,000,000</td><td>8,888</td><td>0.35%</td></tr>',
    '<tr><td>19</td><td>70,000,000</td><td>10,888</td><td>0.37%</td></tr>',
    '<tr><td>20</td><td>100,000,000</td><td>12,888</td><td>0.38%</td></tr>',
    '<tr><td>21</td><td>130,000,000</td><td>14,888</td><td>0.39%</td></tr>',
    '<tr><td>22</td><td>160,000,000</td><td>16,888</td><td>0.4%</td></tr>',
    '<tr><td>23</td><td>200,000,000</td><td>18,888</td><td>0.41%</td></tr>',
    '<tr><td>24</td><td>250,000,000</td><td>22,888</td><td>0.41%</td></tr>',
    '<tr><td>25</td><td>300,000,000</td><td>26,888</td><td>0.43%</td></tr>',
    '<tr><td>26</td><td>400,000,000</td><td>32,888</td><td>0.43%</td></tr>',
    '<tr><td>27</td><td>500,000,000</td><td>38,888</td><td>0.5%</td></tr>',
    '<tr><td>28</td><td>650,000,000</td><td>48,888</td><td>0.5%</td></tr>',
    '<tr><td>29</td><td>800,000,000</td><td>68,888</td><td>0.5%</td></tr>',
    '<tr><td>30</td><td>1,000,000,000</td><td>88,888</td><td>0.5%</td></tr>'
  ];
  const verifiedWeeklyRewards = [
    '<tr><td>16</td><td>12,880</td><td>1,288</td></tr>',
    '<tr><td>17</td><td>15,880</td><td>1,588</td></tr>',
    '<tr><td>18</td><td>18,880</td><td>1,888</td></tr>',
    '<tr><td>19</td><td>23,880</td><td>2,388</td></tr>',
    '<tr><td>20</td><td>28,880</td><td>2,888</td></tr>',
    '<tr><td>21</td><td>33,880</td><td>3,388</td></tr>',
    '<tr><td>22</td><td>38,880</td><td>3,888</td></tr>',
    '<tr><td>23</td><td>43,880</td><td>4,388</td></tr>',
    '<tr><td>24</td><td>48,880</td><td>4,888</td></tr>',
    '<tr><td>25</td><td>58,880</td><td>5,888</td></tr>',
    '<tr><td>26</td><td>68,880</td><td>6,888</td></tr>',
    '<tr><td>27</td><td>78,880</td><td>7,888</td></tr>',
    '<tr><td>28</td><td>98,880</td><td>9,888</td></tr>',
    '<tr><td>29</td><td>128,880</td><td>12,888</td></tr>',
    '<tr><td>30</td><td>188,880</td><td>18,888</td></tr>'
  ];
  const verifiedMonthlyRewards = [
    '<tr><td>16</td><td>28,880</td><td>2,888</td></tr>',
    '<tr><td>17</td><td>38,880</td><td>3,888</td></tr>',
    '<tr><td>18</td><td>48,880</td><td>4,888</td></tr>',
    '<tr><td>19</td><td>58,880</td><td>5,888</td></tr>',
    '<tr><td>20</td><td>68,880</td><td>6,888</td></tr>',
    '<tr><td>21</td><td>78,880</td><td>7,888</td></tr>',
    '<tr><td>22</td><td>88,880</td><td>8,888</td></tr>',
    '<tr><td>23</td><td>98,880</td><td>9,888</td></tr>',
    '<tr><td>24</td><td>108,880</td><td>10,888</td></tr>',
    '<tr><td>25</td><td>128,880</td><td>12,888</td></tr>',
    '<tr><td>26</td><td>148,880</td><td>14,888</td></tr>',
    '<tr><td>27</td><td>168,880</td><td>16,888</td></tr>',
    '<tr><td>28</td><td>208,880</td><td>20,888</td></tr>',
    '<tr><td>29</td><td>288,880</td><td>28,888</td></tr>',
    '<tr><td>30</td><td>488,880</td><td>48,888</td></tr>'
  ];
  for (const row of verifiedVipLevels) assert.ok(levelsPanel.includes(row), "VIP specialist reference row: " + row);
  for (const row of verifiedWeeklyRewards) assert.ok(weeklyPanel.includes(row), "weekly reward reference row: " + row);
  for (const row of verifiedMonthlyRewards) assert.ok(monthlyPanel.includes(row), "monthly reward reference row: " + row);
  assert.ok(monthlyPanel.includes("All Monthly Rewards levels 1–30 and their cumulative amounts and rewards are transcribed from the supplied reference screenshots."));
  assert.doesNotMatch(weeklyPanel, /provisional|pending source verification/i);
  assert.doesNotMatch(html, /Levels 16–30 are awaiting|awaiting the lower part of the reference table/i);
});

test("VIP reference journey preserves login, deposit/play, higher rank, and rewards sequence", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const journeyStart = html.indexOf('class="vip-journey-panel"');
  const rankStart = html.indexOf('id="rankNotifications"');
  const benefitsStart = html.indexOf('class="vip-benefits-heading"');
  const rewardsStart = html.indexOf('id="vipRewards"');
  assert.ok(journeyStart >= 0 && rankStart > journeyStart && benefitsStart > rankStart && rewardsStart > benefitsStart,
    "VIP journey, notifications, benefits, and rewards must appear in reference order");
  const journey = html.slice(journeyStart, rankStart);
  const login = journey.indexOf('data-en="Login"');
  const deposit = journey.indexOf('data-en="Deposit & Play"');
  const higher = journey.indexOf('data-en="Higher Rank"');
  const view = journey.indexOf('href="#vipRewards"');
  assert.ok(login >= 0 && deposit > login && higher > deposit && view > higher,
    "VIP journey must show Login → Deposit & Play → Higher Rank → View Rewards");
  assert.match(journey, /data-open-page="account"/);
  assert.match(journey, /data-open-page="wallet"/);
  assert.match(journey, /deposits and paid play are currently unavailable/i);
  assert.match(journey, /no deposits, bets, paid entry, or cash rewards are activated/i);
});

test("VIP page shows honest rank-up and rank-lowered empty states", () => {
  const rankHtml = fs.readFileSync("index.html", "utf8");
  const start = rankHtml.indexOf('id="rankNotifications"');
  const end = rankHtml.indexOf('<div class="vip-summary-grid">', start);
  assert.ok(start >= 0 && end > start, "rank notification panel should appear before VIP summary");
  const panel = rankHtml.slice(start, end);
  assert.match(panel, /Rank Up/);
  assert.match(panel, /Rank Lowered/);
  assert.match(panel, /No verified rank-up updates yet/);
  assert.match(panel, /No verified rank-lowered updates yet/);
  assert.match(panel, /does not change ranks or issue rewards/);
});


test("rank-up and rank-lowered notices both link to the reference VIP rewards panel", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const start = html.indexOf('id="rankNotifications"');
  const end = html.indexOf('<h3 class="vip-benefits-heading"', start);
  assert.ok(start >= 0 && end > start, "rank notification panel should exist");
  const panel = html.slice(start, end);
  const links = [...panel.matchAll(/<a\b[^>]*href="#vipRewards"[^>]*>View Rewards<\/a>/g)];
  assert.equal(links.length, 2, "both rank states should expose a View Rewards action");
  assert.equal((panel.match(/পুরস্কার দেখুন/g) || []).length, 2, "both actions should be localized in Bengali");
  assert.match(html, /id="vipRewards"/);
});
