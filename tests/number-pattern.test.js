const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('games/number-pattern.js', 'utf8');

function node() {
  const listeners = {};
  const classes = new Set();
  return {
    value: '',
    textContent: '',
    disabled: false,
    listeners,
    classList: {
      add(name) { classes.add(name); },
      contains(name) { return classes.has(name); }
    },
    addEventListener(name, callback) { listeners[name] = callback; },
    click() { listeners.click?.(); },
    keydown(event) { listeners.keydown?.(event); }
  };
}

function harness({ loggedIn = false, save = async () => true } = {}) {
  const nodes = {
    patternSequence: node(),
    patternAnswer: node(),
    checkPatternBtn: node(),
    newPatternBtn: node(),
    patternFeedback: node(),
    patternScore: node()
  };
  const documentListeners = {};
  const document = {
    getElementById(id) { return nodes[id] || null; },
    addEventListener(name, callback) { documentListeners[name] = callback; }
  };
  const window = {
    takiyaLang: 'en',
    isTakiyaUserLoggedIn: () => loggedIn,
    saveTakiyaGameScore: save
  };
  const deterministicMath = Object.create(Math);
  deterministicMath.random = () => 0;
  vm.runInNewContext(source, { document, window, Math: deterministicMath, console });
  return { nodes, documentListeners, window };
}

test('Number Pattern generates a valid sequence and accepts the missing middle value', async () => {
  let saved;
  const app = harness({
    loggedIn: true,
    save: async (score, type) => { saved = { score, type }; return true; }
  });
  assert.equal(app.nodes.patternSequence.textContent, '2   •   4   •   ?   •   8   •   10');
  app.nodes.patternAnswer.value = '6';
  app.nodes.checkPatternBtn.click();
  assert.equal(app.nodes.patternScore.textContent, '1');
  assert.match(app.nodes.patternFeedback.textContent, /Saving score/);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(saved && { ...saved }, { score: 1, type: 'number_pattern' });
  assert.match(app.nodes.patternFeedback.textContent, /Score saved to your account/);
});

test('Number Pattern rejects wrong and empty answers and prevents duplicate scoring', () => {
  const app = harness();
  app.nodes.checkPatternBtn.click();
  assert.match(app.nodes.patternFeedback.textContent, /Enter a number first/);
  app.nodes.patternAnswer.value = '7';
  app.nodes.checkPatternBtn.click();
  assert.match(app.nodes.patternFeedback.textContent, /Not quite/);
  assert.equal(app.nodes.patternScore.textContent, '');
  app.nodes.patternAnswer.value = '6';
  app.nodes.checkPatternBtn.click();
  assert.equal(app.nodes.patternScore.textContent, '1');
  app.nodes.checkPatternBtn.click();
  assert.equal(app.nodes.patternScore.textContent, '1');
  assert.match(app.nodes.patternFeedback.textContent, /Log in to save your score/);
});

test('Number Pattern supports Enter and refreshes feedback language', () => {
  const app = harness();
  let prevented = false;
  app.nodes.patternAnswer.value = '6';
  app.nodes.patternAnswer.keydown({ key: 'Enter', isComposing: false, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.match(app.nodes.patternFeedback.textContent, /Log in to save your score/);
  app.window.takiyaLang = 'bn';
  app.documentListeners['takiya-language-changed']();
  assert.match(app.nodes.patternFeedback.textContent, /স্কোর সংরক্ষণ করতে লগইন করুন/);
});

test('a previous Number Pattern save response cannot overwrite the next puzzle feedback', async () => {
  let resolveSave;
  const app = harness({ loggedIn: true, save: () => new Promise(resolve => { resolveSave = resolve; }) });
  app.nodes.patternAnswer.value = '6';
  app.nodes.checkPatternBtn.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof resolveSave, 'function');
  app.nodes.newPatternBtn.click();
  assert.equal(app.nodes.patternFeedback.textContent, '');
  resolveSave(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.nodes.patternFeedback.textContent, '',
    'the previous puzzle save must not replace the new puzzle state');
});
