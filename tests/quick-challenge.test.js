const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('games/quick-challenge.js', 'utf8');

function element() {
  const listeners = {};
  const classes = new Set();
  const children = [];
  return {
    textContent: '',
    hidden: false,
    disabled: false,
    listeners,
    children,
    classList: { add(name) { classes.add(name); }, contains(name) { return classes.has(name); } },
    addEventListener(name, callback) { listeners[name] = callback; },
    click() { listeners.click?.(); },
    append(child) { children.push(child); },
    replaceChildren(...items) { children.splice(0, children.length, ...items); },
    querySelectorAll(selector) { return selector === 'button' ? children : []; }
  };
}

function harness({ loggedIn = false, save = async () => true } = {}) {
  const names = [
    'data-challenge-question', 'data-challenge-options', 'data-challenge-feedback',
    'data-challenge-progress', 'data-challenge-timer', 'data-challenge-score',
    'data-challenge-start', 'data-challenge-next', 'data-challenge-result'
  ];
  const nodes = Object.fromEntries(names.map(name => [name, element()]));
  const root = { querySelector(selector) { return nodes[selector.slice(1, -1)]; } };
  const documentListeners = {};
  let intervalCallback = null;
  const document = {
    getElementById(id) { return id === 'quickChallengeGame' ? root : null; },
    createElement(tag) { assert.equal(tag, 'button'); return element(); },
    addEventListener(name, callback) { documentListeners[name] = callback; }
  };
  const window = {
    takiyaLang: 'en',
    isTakiyaUserLoggedIn: () => loggedIn,
    saveTakiyaGameScore: save
  };
  const context = {
    document, window, Math,
    setInterval(callback) { intervalCallback = callback; return 1; },
    clearInterval() {}
  };
  vm.runInNewContext(source, context);
  return { nodes, documentListeners, window, tick() { intervalCallback?.(); } };
}

test('Quick Challenge runs ten questions and saves the score under quick_challenge', async () => {
  let saved;
  const app = harness({
    loggedIn: true,
    save: async (score, type) => { saved = { score, type }; return true; }
  });
  app.nodes['data-challenge-start'].click();
  assert.equal(app.nodes['data-challenge-timer'].textContent, '60');
  for (let i = 0; i < 10; i++) {
    const options = app.nodes['data-challenge-options'].children;
    assert.equal(options.length, 4);
    options[0].click();
    assert.equal(options[0].disabled, true);
    app.nodes['data-challenge-next'].click();
  }
  await new Promise(resolve => setImmediate(resolve));
  assert.match(app.nodes['data-challenge-feedback'].textContent, /Your final score:/);
  assert.deepEqual(saved && { ...saved }, { score: 0, type: 'quick_challenge' });
  assert.match(app.nodes['data-challenge-result'].textContent, /saved to your account/);
});

test('timeout reports actual completed question count and does not claim ten finished', () => {
  const app = harness();
  app.nodes['data-challenge-start'].click();
  app.tick();
  assert.equal(app.nodes['data-challenge-timer'].textContent, '59');
  for (let i = 0; i < 59; i++) app.tick();
  assert.match(app.nodes['data-challenge-progress'].textContent, /Time is up/);
  assert.match(app.nodes['data-challenge-progress'].textContent, /0\/10/);
  assert.doesNotMatch(app.nodes['data-challenge-progress'].textContent, /All 10 questions completed/);
});

test('score save failure is shown to the player without an unhandled rejection', async () => {
  const app = harness({ loggedIn: true, save: async () => { throw new Error('offline'); } });
  app.nodes['data-challenge-start'].click();
  for (let i = 0; i < 10; i++) {
    app.nodes['data-challenge-options'].children[0].click();
    app.nodes['data-challenge-next'].click();
  }
  await new Promise(resolve => setImmediate(resolve));
  assert.match(app.nodes['data-challenge-result'].textContent, /problem saving your score/);
});

test('logged-out players are told to sign in to save scores', () => {
  const app = harness();
  app.nodes['data-challenge-start'].click();
  for (let i = 0; i < 10; i++) {
    app.nodes['data-challenge-options'].children[0].click();
    app.nodes['data-challenge-next'].click();
  }
  assert.match(app.nodes['data-challenge-result'].textContent, /Log in to save your score/);
});


test('Quick Challenge selects a ten-question round with a Fisher–Yates shuffle', () => {
  assert.match(source, /for \(let i = shuffled\.length - 1; i > 0; i -= 1\)/);
  assert.match(source, /Math\.floor\(Math\.random\(\) \* \(i \+ 1\)\)/);
  assert.match(source, /round = shuffled\.slice\(0, 10\)/);
  assert.doesNotMatch(source, /sort\(\(\) => Math\.random\(\) - 0\.5\)/);
});

test('a previous round score-save response cannot overwrite a restarted round', async () => {
  let resolveSave;
  const app = harness({
    loggedIn: true,
    save: () => new Promise(resolve => { resolveSave = resolve; })
  });
  app.nodes['data-challenge-start'].click();
  for (let i = 0; i < 10; i++) {
    app.nodes['data-challenge-options'].children[0].click();
    app.nodes['data-challenge-next'].click();
  }
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof resolveSave, 'function', 'the completed round should start its score save');
  app.nodes['data-challenge-start'].click();
  assert.equal(app.nodes['data-challenge-result'].textContent, '');
  resolveSave(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.nodes['data-challenge-result'].textContent, '',
    'the old round must not write its result into the new round');
});

test('completed score-save status follows language changes', async () => {
  const app = harness({ loggedIn: true, save: async () => true });
  app.nodes['data-challenge-start'].click();
  for (let i = 0; i < 10; i++) {
    app.nodes['data-challenge-options'].children[0].click();
    app.nodes['data-challenge-next'].click();
  }
  await new Promise(resolve => setImmediate(resolve));
  assert.match(app.nodes['data-challenge-result'].textContent, /saved to your account/);
  app.window.takiyaLang = 'bn';
  app.documentListeners['takiya-language-changed']();
  assert.match(app.nodes['data-challenge-result'].textContent, /আপনার স্কোর অ্যাকাউন্টে সংরক্ষিত হয়েছে/);
});
